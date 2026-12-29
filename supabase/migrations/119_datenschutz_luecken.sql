-- =====================================================================
--  119: Datenschutz: Auskunft, Löschung und Fristen ohne Lücken
--    1. Die Auskunft enthält jetzt auch Angebote, Fahrzeugtechnik, Zahlungseingänge der Bank, interne Nachrichten zum Auftrag,
--       Bestellnotizen, die Person bei der Übergabe, frühere Datenschutz-Vorgänge und den Stand des Kundenportals.
--    2. Löschen erreicht auch den Namen bei der Fahrzeugübergabe, Fotos am Leihvertrag und Freitext im Widerruf.
--    3. Neue Löschfristen: Arbeitszeiten und Abwesenheiten, Posteingang, erledigte Datenschutz-Vorgänge. Gelöscht wird weiter nur
--       auf Knopfdruck eines Chefs. Der Stand des Stundenkontos bleibt dabei erhalten.
--    4. Nummer und Notiz zu Nachweisen (Hochvolt, Klima) sehen nur noch der Mitarbeiter selbst und wer Einstellungen ändern darf.
--  Benötigt 118. Mehrfach ausführbar.
-- =====================================================================
insert into loeschfrist (art, monate, minimum) values ('arbeitszeiten', 36, 24), ('posteingang', 12, 3), ('datenschutz', 36, 36) on conflict (art) do nothing;

create or replace function werkstatt_intern.monatsanfang(p timestamptz) returns date
language sql stable set search_path = public, pg_temp as $$ select date_trunc('month', p at time zone 'Europe/Berlin')::date $$;

/* Stundenkonto neu beginnen lassen: Stand bis zum Vortag wird zum Startwert, der dann gültige Wochenplan bleibt */
create or replace function werkstatt_intern.stundenkonto_ab(p_mitarbeiter uuid, p_ab date) returns void
language plpgsql set search_path = public, pg_temp as $$
declare erster mitarbeiter_soll; gilt mitarbeiter_soll; minuten numeric;
begin
  select * into erster from mitarbeiter_soll where mitarbeiter_id = p_mitarbeiter order by ab limit 1;
  select * into gilt from mitarbeiter_soll where mitarbeiter_id = p_mitarbeiter and ab <= p_ab order by ab desc limit 1;
  if erster.ab is null or erster.ab >= p_ab then return; end if;
  select coalesce(sum(t.ist_min - t.soll_min), 0) into minuten from werkstatt_intern.arbeitstage(p_mitarbeiter, erster.ab, p_ab - 1) t;
  update audit_log set alt = alt - array['stunden', 'startsaldo'], neu = neu - array['stunden', 'startsaldo'] where tabelle = 'mitarbeiter_soll'
     and datensatz_id in (select id::text from mitarbeiter_soll where mitarbeiter_id = p_mitarbeiter and ab < p_ab);
  delete from mitarbeiter_soll where mitarbeiter_id = p_mitarbeiter and ab < p_ab and id <> gilt.id;
  update mitarbeiter_soll set ab = p_ab, startsaldo = round(erster.startsaldo + minuten / 60, 2) where id = gilt.id;
end $$;

create or replace function werkstatt_intern.trigger_schalten(p_an boolean) returns void
language plpgsql set search_path = public, pg_temp as $$
declare t text;
begin
  foreach t in array array['abwesenheit', 'arbeitszeit', 'audit_log', 'auftrag', 'auftrag_foto', 'auftrag_zeit', 'bestellung', 'datenschutz_vorgang', 'dokument', 'einwilligung', 'fahrzeug', 'freigabe', 'fahrzeuguebergabe',
                           'hu_pruefung', 'kunde', 'kunde_nachricht', 'kundenbonus', 'kundenbonus_buchung', 'leihvertrag', 'leihvertrag_foto', 'mitarbeiter_soll', 'nachricht', 'portal_foto_freigabe', 'posteingang',
                           'rechnung_versand', 'reifeneinlagerung', 'unfall', 'widerruf'] loop
    execute format('alter table %I %s trigger user', t, case when p_an then 'enable' else 'disable' end);
  end loop;
end $$;

create or replace function werkstatt_intern.faellig(p_art text)
 RETURNS SETOF text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $$
declare m int; grenze timestamptz;
begin
  select monate into m from loeschfrist where art = p_art;
  if not found then raise exception 'Unbekannte Löschfrist: %', p_art; end if;
  if m is null then return; end if;
  grenze := now() - make_interval(months => m);
  if p_art = 'terminanfragen' then return query select id::text from termin_anfrage where start < grenze;
  elsif p_art = 'meldungen' then return query select id::text from meldung where erstellt_am < grenze;
  elsif p_art = 'chat' then return query select id::text from nachricht where kanal = 'kunde' and erstellt_am < grenze;
  elsif p_art = 'nachrichten' then return query select id::text from kunde_nachricht where erstellt_am < grenze;
  elsif p_art = 'fahrerdaten' then return query select id::text from leihvertrag where status in ('zurueck', 'storniert') and coalesce(rueckgabe_am, bis) < grenze
      and (fahrer_geburtsdatum is not null or fuehrerschein_nr is not null);
  elsif p_art = 'auftragsbeweise' then return query select a.id::text from auftrag a where a.status in ('abgerechnet', 'storniert')
      and werkstatt_intern.jahresende(coalesce(a.fertig_am, a.annahme_am)) < grenze and not exists (select 1 from unfall u where u.auftrag_id = a.id)
      and (exists (select 1 from freigabe y where y.auftrag_id = a.id and y.entschieden_von is not null)
        or exists (select 1 from kunde k where k.id = a.kunde_id and k.anonymisiert_am is not null and (a.kundenwunsch is not null or a.wertsachen is not null))
        or a.unterschrift is not null or a.unterschrift_name is not null or exists (select 1 from auftrag_foto x where x.auftrag_id = a.id)
        or exists (select 1 from fahrzeuguebergabe x where x.auftrag_id = a.id and x.empfaenger <> 'gelöscht'));
  elsif p_art = 'dokumente' then return query select a.id::text from auftrag a where a.status in ('abgerechnet', 'storniert')
      and greatest(werkstatt_intern.jahresende(coalesce(a.fertig_am, a.annahme_am)), (select max(werkstatt_intern.jahresende(coalesce(d.unterschrieben_am, d.erstellt_am))) from dokument d where d.auftrag_id = a.id)) < grenze
      and (exists (select 1 from dokument d where d.auftrag_id = a.id) or exists (select 1 from unfall u where u.auftrag_id = a.id));
  elsif p_art = 'schriftverkehr' then return query
      select 'v:' || v.id from rechnung_versand v where v.empfaenger <> 'gelöscht' and werkstatt_intern.jahresende(v.gesendet_am) < grenze
      union all select 'l:' || l.id from leihvertrag l where l.status in ('zurueck', 'storniert') and werkstatt_intern.jahresende(greatest(l.rueckgabe_am, l.bis)) < grenze
        and (l.fahrer_name is not null or l.unterschrift is not null or l.unterschrift_name is not null or l.rueckgabe_unterschrift is not null or l.rueckgabe_unterschrift_name is not null or l.notiz is not null or l.stand ? 'kunde' or exists (select 1 from leihvertrag_foto x where x.leihvertrag_id = l.id))
      union all select 'w:' || w.id from widerruf w where w.status = 'erledigt' and w.name <> 'gelöscht' and werkstatt_intern.jahresende(w.erledigt_am) < grenze;
  elsif p_art = 'arbeitszeiten' then return query   -- ganze Monate, damit das Stundenkonto stimmt
      select 'z:' || z.id from arbeitszeit z where (z.kommen at time zone 'Europe/Berlin')::date < werkstatt_intern.monatsanfang(grenze)
      union all select 'a:' || a.id from abwesenheit a where a.bis < werkstatt_intern.monatsanfang(grenze);
  elsif p_art = 'posteingang' then return query select p.id::text from posteingang p where not exists (select 1 from office_vorgang o where o.posteingang_id = p.id)
      and ((p.status = 'ignoriert' and p.empfangen_am < grenze) or (p.status = 'importiert' and werkstatt_intern.jahresende(p.empfangen_am) < now() - interval '96 months'));
  elsif p_art = 'datenschutz' then return query select d.id::text from datenschutz_vorgang d where d.status = 'erledigt' and coalesce(d.erledigt_am, d.eingang_am) < grenze;
  elsif p_art = 'kunden' then return query select k.id::text from kunde k where k.anonymisiert_am is null and not k.ist_kooperationspartner
      and k.erstellt_am < grenze and werkstatt_intern.jahresende(werkstatt_intern.letzter_kontakt(k.id)) < grenze and cardinality(werkstatt_intern.kunde_hindernisse(k.id)) = 0;
  end if;
end $$;

create or replace function public.loeschfrist_ausfuehren(p_art text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
declare ids text[]; u uuid[]; n int; x uuid; fotos uuid[]; ab_neu date;
begin
  perform werkstatt_intern.datenschutz_chef();
  -- Schrittweise, damit ein Klick die Datenbank nicht lange blockiert
  select coalesce(array_agg(f), '{}') into ids from (select f from werkstatt_intern.faellig(p_art) f limit case p_art when 'kunden' then 50 when 'posteingang' then 100 when 'arbeitszeiten' then null else 500 end) t;
  n := cardinality(ids);
  if n = 0 then return 0; end if;
  perform werkstatt_intern.trigger_schalten(false);
  if p_art = 'terminanfragen' then delete from termin_anfrage where id::text = any(ids);
  elsif p_art = 'meldungen' then delete from meldung where id::text = any(ids);
  elsif p_art = 'chat' then delete from nachricht where id::text = any(ids);
  elsif p_art = 'nachrichten' then delete from kunde_nachricht where id::text = any(ids);
  elsif p_art = 'fahrerdaten' then
    update leihvertrag set fahrer_geburtsdatum = null, fuehrerschein_nr = null where id = any(ids::uuid[]);
    perform werkstatt_intern.protokoll_leeren('leihvertrag', ids, array['fahrer_geburtsdatum', 'fuehrerschein_nr']);
  elsif p_art = 'auftragsbeweise' then
    u := ids::uuid[];
    select coalesce(array_agg(id), '{}') into fotos from auftrag_foto where auftrag_id = any(u);
    delete from portal_foto_freigabe where foto_id = any(fotos);
    update freigabe set foto_id = null where foto_id = any(fotos);
    update freigabe set entschieden_von = null where auftrag_id = any(u);
    delete from auftrag_foto where id = any(fotos);
    update fahrzeuguebergabe set empfaenger = 'gelöscht' where auftrag_id = any(u);
    update audit_log set alt = alt - 'empfaenger', neu = neu - 'empfaenger' where tabelle = 'fahrzeuguebergabe' and coalesce(neu, alt) ->> 'auftrag_id' = any(ids);
    update auftrag set unterschrift = null, unterschrift_name = null where id = any(u);
    update auftrag a set kundenwunsch = null, wertsachen = null from kunde k where k.id = a.kunde_id and k.anonymisiert_am is not null and a.id = any(u);
    perform werkstatt_intern.protokoll_leeren('auftrag_foto', fotos::text[], array['bild', 'notiz']);
    perform werkstatt_intern.protokoll_leeren('auftrag', ids, array['unterschrift', 'unterschrift_name', 'kundenwunsch', 'wertsachen']);
    update audit_log set alt = alt - 'entschieden_von', neu = neu - 'entschieden_von' where tabelle = 'freigabe' and coalesce(neu, alt) ->> 'auftrag_id' = any(ids);
  elsif p_art = 'dokumente' then
    u := ids::uuid[];
    update audit_log set alt = jsonb_build_object('auftrag_id', alt ->> 'auftrag_id'), neu = jsonb_build_object('auftrag_id', neu ->> 'auftrag_id')
     where tabelle in ('dokument', 'unfall') and coalesce(neu, alt) ->> 'auftrag_id' = any(ids);
    delete from dokument where auftrag_id = any(u);
    delete from unfall where auftrag_id = any(u);
  elsif p_art = 'schriftverkehr' then
    update rechnung_versand set empfaenger = 'gelöscht', cc = null, betreff = 'gelöscht', text = 'gelöscht', anhaenge = '{}', fehler = null where 'v:' || id = any(ids);
    update leihvertrag set fahrer_name = null, unterschrift = null, unterschrift_name = null, rueckgabe_unterschrift = null, rueckgabe_unterschrift_name = null, notiz = null, stand = stand - 'kunde' where 'l:' || id = any(ids);
    perform werkstatt_intern.protokoll_leeren('leihvertrag', (select array_agg(substr(i, 3)) from unnest(ids) i where i like 'l:%'),
      array['fahrer_name', 'unterschrift', 'unterschrift_name', 'rueckgabe_unterschrift', 'rueckgabe_unterschrift_name', 'notiz', 'stand']);
    delete from leihvertrag_foto where 'l:' || leihvertrag_id = any(ids);
    update widerruf set name = 'gelöscht', email = null, vertrag = 'gelöscht', ergebnis = 'gelöscht' where 'w:' || id = any(ids);
  elsif p_art = 'arbeitszeiten' then
    -- Der Stand des Stundenkontos bleibt: Er wird zum neuen Startwert, das Konto beginnt am ersten Tag, der noch da ist
    select werkstatt_intern.monatsanfang(now() - make_interval(months => monate)) into ab_neu from loeschfrist where art = p_art;
    for x in select distinct m.mitarbeiter_id from mitarbeiter_soll m where m.ab < ab_neu loop perform werkstatt_intern.stundenkonto_ab(x, ab_neu); end loop;
    delete from arbeitszeit where 'z:' || id = any(ids);
    delete from abwesenheit where 'a:' || id = any(ids);
    delete from audit_log where (tabelle = 'arbeitszeit' and 'z:' || datensatz_id = any(ids)) or (tabelle = 'abwesenheit' and 'a:' || datensatz_id = any(ids));
  elsif p_art = 'posteingang' then
    delete from posteingang where id::text = any(ids);
    update audit_log set alt = jsonb_build_object('id', alt ->> 'id'), neu = jsonb_build_object('id', neu ->> 'id') where tabelle = 'posteingang' and datensatz_id = any(ids);
  elsif p_art = 'datenschutz' then
    delete from datenschutz_vorgang where id::text = any(ids);
    perform werkstatt_intern.protokoll_leeren('datenschutz_vorgang', ids, array['betreff', 'notiz', 'ergebnis', 'kunde_id']);
  elsif p_art = 'kunden' then
    foreach x in array ids::uuid[] loop perform werkstatt_intern.kunde_leeren(x); end loop;
  end if;
  perform werkstatt_intern.trigger_schalten(true);
  insert into datenschutz_vorgang (art, betreff, status, ergebnis) values ('aufraeumen', 'Löschfrist: ' || p_art, 'erledigt', n || ' Datensätze gelöscht oder anonymisiert');
  return n;
end $$;

create or replace function werkstatt_intern.kunde_rest_leeren(p_kunde uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $$
declare a uuid[]; f uuid[]; m text; ids text[];
begin
  select coalesce(array_agg(id), '{}') into a from auftrag where kunde_id = p_kunde;
  select coalesce(array_agg(id), '{}') into f from fahrzeug where kunde_id = p_kunde;
  -- Eine Adresse, die auch ein anderer Kunde benutzt (Familie, Firma), beweist nichts
  select lower(btrim(k.email)) into m from kunde k where k.id = p_kunde and nullif(btrim(k.email), '') is not null
     and not exists (select 1 from kunde x where x.id <> k.id and lower(btrim(x.email)) = lower(btrim(k.email)));

  delete from meldung where exists (select 1 from unnest(a) x where strpos(link, x::text) > 0)
     or exists (select 1 from fahrzeug w where w.id = any(f) and length(w.kennzeichen) >= 5 and strpos(coalesce(titel, '') || ' ' || coalesce(meldung.text, ''), w.kennzeichen) > 0);
  delete from nachricht where auftrag_id = any(a);
  update widerruf set name = 'gelöscht', email = null, vertrag = 'gelöscht', ergebnis = case when ergebnis is not null then 'erledigt' end where kunde_id = p_kunde or (kunde_id is null and lower(btrim(email)) = m);
  -- Mails zu Rechnungen bleiben bis zur Löschfrist „schriftverkehr“
  update rechnung_versand set empfaenger = 'gelöscht', cc = null, betreff = 'gelöscht', text = 'gelöscht', anhaenge = '{}', fehler = null
   where rechnung_id is null and (auftrag_id = any(a) or lower(btrim(empfaenger)) = m);

  select coalesce(array_agg(id::text), '{}') into ids from hu_pruefung where kunde_id = p_kunde or fahrzeug_id = any(f) or auftrag_id = any(a);
  update hu_pruefung set kennzeichen = null, fin = null, notiz = null where id::text = any(ids);
  perform werkstatt_intern.protokoll_leeren('hu_pruefung', ids, array['kennzeichen', 'fin', 'notiz']);
  select coalesce(array_agg(id::text), '{}') into ids from reifeneinlagerung where kunde_id = p_kunde;
  update reifeneinlagerung set zustand_notiz = null where id::text = any(ids);
  perform werkstatt_intern.protokoll_leeren('reifeneinlagerung', ids, array['zustand_notiz']);
  select coalesce(array_agg(id::text), '{}') into ids from leihvertrag where kunde_id = p_kunde;
  update leihvertrag set notiz = null where id::text = any(ids);
  perform werkstatt_intern.protokoll_leeren('leihvertrag', ids, array['notiz']);
  select coalesce(array_agg(id::text), '{}') into ids from auftrag_zeit where auftrag_id = any(a);
  update auftrag_zeit set notiz = null where id::text = any(ids) and notiz is not null;
  perform werkstatt_intern.protokoll_leeren('auftrag_zeit', ids, array['notiz']);
  select coalesce(array_agg(id::text), '{}') into ids from bestellung where auftrag_id = any(a);
  update bestellung set notiz = null where id::text = any(ids) and notiz is not null;
  perform werkstatt_intern.protokoll_leeren('bestellung', ids, array['notiz']);
end $$;

create or replace function public.kunde_auskunft(p_kunde uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
declare k kunde; j jsonb; auftraege uuid[]; wagen uuid[];
begin
  perform werkstatt_intern.datenschutz_chef();
  select * into k from kunde where id = p_kunde;
  if not found then raise exception 'Kunde nicht gefunden.'; end if;
  select coalesce(array_agg(id), '{}') into auftraege from auftrag where kunde_id = p_kunde;
  select coalesce(array_agg(id), '{}') into wagen from fahrzeug where kunde_id = p_kunde;
  j := jsonb_build_object(
    'erstellt_am', now(),
    'stammdaten', to_jsonb(k) - array['portal_token', 'id', 'aufschlag_prozent'],
    'fahrzeuge', (select coalesce(jsonb_agg(to_jsonb(f) - array['id', 'kunde_id'] order by f.erstellt_am), '[]') from fahrzeug f where f.kunde_id = p_kunde),
    'auftraege', (select coalesce(jsonb_agg((to_jsonb(a) - array['id', 'kunde_id', 'fahrzeug_id', 'buehne_id', 'aktionstag_id'])
        || jsonb_build_object('kennzeichen', f.kennzeichen, 'fotos', (select count(*) from auftrag_foto x where x.auftrag_id = a.id), 'foto_notizen', (select string_agg(x.notiz, ' | ' order by x.erstellt_am) from auftrag_foto x where x.auftrag_id = a.id),
             'uebergeben_an', (select x.empfaenger from fahrzeuguebergabe x where x.auftrag_id = a.id), 'arbeitsnotizen', (select string_agg(concat_ws(': ', x.arbeit, x.notiz), ' | ' order by x.start) from auftrag_zeit x where x.auftrag_id = a.id),
             'positionen', (select coalesce(jsonb_agg(jsonb_build_object('bezeichnung', p.bezeichnung, 'menge', p.menge, 'einheit', p.einheit, 'einzelpreis_netto', p.einzelpreis_netto) order by p.pos), '[]') from auftragsposition p where p.auftrag_id = a.id)) order by a.annahme_am), '[]')
        from auftrag a left join fahrzeug f on f.id = a.fahrzeug_id where a.kunde_id = p_kunde),
    'freigaben', (select coalesce(jsonb_agg(to_jsonb(x) - array['id', 'token', 'auftrag_id', 'foto_id', 'position_id'] order by x.erstellt_am), '[]') from freigabe x where x.auftrag_id = any(auftraege)),
    'rechnungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'typ', r.typ, 'datum', r.rechnungsdatum, 'brutto', r.summe_brutto, 'anschrift', r.kunde_snapshot - array['id', 'portal_token', 'aufschlag_prozent'], 'fahrzeug', r.fahrzeug_snapshot - array['id', 'kunde_id'],
             'positionen', (select coalesce(jsonb_agg(jsonb_build_object('bezeichnung', p.bezeichnung, 'menge', p.menge, 'einzelpreis_netto', p.einzelpreis_netto) order by p.pos), '[]') from rechnungsposition p where p.rechnung_id = r.id)) order by r.rechnungsdatum), '[]')
        from rechnung r where r.kunde_id = p_kunde and r.status = 'festgeschrieben'),
    'zahlungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'datum', z.datum, 'betrag', z.betrag, 'art', z.art) order by z.datum), '[]') from zahlung z join rechnung r on r.id = z.rechnung_id where r.kunde_id = p_kunde),
    'mahnungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'stufe', m.stufe, 'datum', m.datum, 'offen', m.offen) order by m.datum), '[]') from mahnung m join rechnung r on r.id = m.rechnung_id where r.kunde_id = p_kunde),
    'versand', (select coalesce(jsonb_agg(jsonb_build_object('art', v.art, 'empfaenger', v.empfaenger, 'kopie', v.cc, 'betreff', v.betreff, 'text', v.text, 'gesendet_am', v.gesendet_am) order by v.gesendet_am), '[]') from rechnung_versand v left join rechnung r on r.id = v.rechnung_id where r.kunde_id = p_kunde or v.auftrag_id = any(auftraege)),
    'erinnerungen', (select coalesce(jsonb_agg(jsonb_build_object('typ', n.typ, 'kanal', n.kanal, 'empfaenger', n.empfaenger, 'betreff', n.betreff, 'text', n.text, 'erstellt_am', n.erstellt_am) order by n.erstellt_am), '[]') from kunde_nachricht n where n.kunde_id = p_kunde),
    'chat', (select coalesce(jsonb_agg(jsonb_build_object('von', n.von, 'text', n.text, 'erstellt_am', n.erstellt_am, 'mit_foto', n.bild is not null) order by n.erstellt_am), '[]') from nachricht n where n.kunde_id = p_kunde),
    'terminanfragen', (select coalesce(jsonb_agg(to_jsonb(t) - array['id', 'leistung_id', 'aktionstag_id', 'auftrag_id', 'portal_kunde_id'] order by t.start), '[]') from termin_anfrage t where t.portal_kunde_id = p_kunde or t.auftrag_id = any(auftraege)),
    'reifen', (select coalesce(jsonb_agg(to_jsonb(e) - array['id', 'kunde_id', 'fahrzeug_id'] order by e.erstellt_am), '[]') from reifeneinlagerung e where e.kunde_id = p_kunde),
    'leihvertraege', (select coalesce(jsonb_agg((to_jsonb(l) - array['id', 'kunde_id', 'auftrag_id', 'leihwagen_id', 'auftragsposition_id', 'stand']) || jsonb_build_object('fotos', (select count(*) from leihvertrag_foto x where x.leihvertrag_id = l.id)) order by l.von), '[]') from leihvertrag l where l.kunde_id = p_kunde),
    -- Angaben über den Unfallgegner gehören einer anderen Person und fehlen hier
    'unfaelle', (select coalesce(jsonb_agg(to_jsonb(u) - array['id', 'auftrag_id', 'gegner_name', 'gegner_kennzeichen']), '[]') from unfall u where u.auftrag_id = any(auftraege)),
    'dokumente', (select coalesce(jsonb_agg(to_jsonb(d) - array['id', 'auftrag_id', 'vorlage_id'] order by d.erstellt_am), '[]') from dokument d where d.auftrag_id = any(auftraege)),
    'hu_pruefungen', (select coalesce(jsonb_agg(jsonb_build_object('pruefstelle', h.pruefstelle, 'pruefdatum', h.pruefdatum, 'kennzeichen', h.kennzeichen, 'fin', h.fin, 'notiz', h.notiz, 'pruefart', h.pruefart, 'bericht_nr', h.bericht_nr) order by h.pruefdatum), '[]') from hu_pruefung h where h.kunde_id = p_kunde or h.fahrzeug_id = any(wagen)),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object('nummer', 'T-' || t.nr, 'titel', t.titel, 'beschreibung', t.beschreibung, 'status', t.status, 'erstellt_am', t.erstellt_am,
        'kommentare', (select string_agg(e.text, ' | ' order by e.id) from ticket_eintrag e where e.ticket_id = t.id and e.art = 'kommentar')) order by t.nr), '[]') from ticket t where t.kunde_id = p_kunde),
    'durchsichten', (select coalesce(jsonb_agg(jsonb_build_object('auftrag', a.auftragsnr, 'am', c.erstellt_am, 'punkte', c.punkte, 'angebote', c.angebote) order by c.erstellt_am), '[]') from fahrzeugcheck c join auftrag a on a.id = c.auftrag_id where a.kunde_id = p_kunde),
    'widerrufe', (select coalesce(jsonb_agg(to_jsonb(w) - array['id', 'kunde_id', 'freigabe_id'] order by w.eingang_am), '[]') from widerruf w where w.kunde_id = p_kunde),
    'fahrzeugscheine', (select coalesce(jsonb_agg(jsonb_build_object('kennzeichen', w.kennzeichen, 'angaben', s.daten) order by w.erstellt_am), '[]') from fahrzeugschein s join fahrzeug w on w.id = s.id where w.kunde_id = p_kunde),
    'bonus', (select coalesce(jsonb_agg(jsonb_build_object('punkte', b.punkte, 'grund', b.grund, 'erstellt_am', b.erstellt_am) order by b.erstellt_am), '[]') from kundenbonus_buchung b where b.kunde_id = p_kunde),
    'angebote', (select coalesce(jsonb_agg(jsonb_build_object('nummer', o.nr, 'status', o.status, 'betrag', o.brutto, 'gueltig_bis', o.gueltig_bis, 'erstellt_am', o.erstellt_am, 'positionen', o.positionen) order by o.erstellt_am), '[]') from angebot o where o.auftrag_id = any(auftraege)),
    'bankumsaetze', (select coalesce(jsonb_agg(jsonb_build_object('datum', b.buchungsdatum, 'betrag', b.betrag, 'zahler', b.gegenpartei, 'iban', b.gegenpartei_iban, 'verwendungszweck', b.verwendungszweck) order by b.buchungsdatum), '[]') from bankumsatz b join rechnung r on r.id = b.rechnung_id where r.kunde_id = p_kunde),
    'interne_nachrichten', (select coalesce(jsonb_agg(jsonb_build_object('text', n.text, 'erstellt_am', n.erstellt_am) order by n.erstellt_am), '[]') from nachricht n where n.auftrag_id = any(auftraege) and n.kunde_id is distinct from p_kunde),
    'bestellungen', (select coalesce(jsonb_agg(jsonb_build_object('nummer', b.nr, 'notiz', b.notiz, 'erstellt_am', b.erstellt_am) order by b.erstellt_am), '[]') from bestellung b where b.auftrag_id = any(auftraege)),
    'technik', (select coalesce(jsonb_agg(jsonb_build_object('kennzeichen', w.kennzeichen, 'art', x.art, 'angabe', x.angabe, 'quelle', x.quelle) order by w.erstellt_am, x.art), '[]') from fahrzeug w join (
          select fahrzeug_id, merkmal as art, wert as angabe, quelle from fahrzeugtechnik
          union all select fahrzeug_id, concat_ws(' ', b.art, bereich), concat_ws(' ', menge, einheit, freigabe), quelle from betriebsstoff b
          union all select fahrzeug_id, 'Wartung', concat_ws(' ', arbeit, 'fällig', faellig_am, faellig_km || ' km'), quelle from wartungsintervall
          union all select fahrzeug_id, titel, inhalt, quelle from technikarchiv) x on x.fahrzeug_id = w.id where w.kunde_id = p_kunde),
    'datenschutz', (select coalesce(jsonb_agg(jsonb_build_object('art', d.art, 'betreff', d.betreff, 'notiz', d.notiz, 'eingang_am', d.eingang_am, 'status', d.status, 'ergebnis', d.ergebnis) order by d.eingang_am), '[]') from datenschutz_vorgang d where d.kunde_id = p_kunde),
    'portal', case when k.portal_token is null then '[]' else jsonb_build_array(jsonb_build_object('link_gueltig_bis', k.portal_bis,
        'angemeldete_geraete', (select count(*) from werkstatt_intern.portal_sitzung s where s.kunde_id = p_kunde and s.gueltig_bis > now()))) end,
    'einwilligungen', (select coalesce(jsonb_agg(to_jsonb(e) - array['id', 'kunde_id'] order by e.erteilt_am), '[]') from einwilligung e where e.kunde_id = p_kunde));
  insert into datenschutz_vorgang (art, kunde_id, betreff, status, ergebnis)
  values ('auskunft', p_kunde, 'Auskunft erstellt: ' || k.kundennr, 'erledigt', 'Daten zusammengestellt. Herausgabe an den Kunden selbst vermerken.');
  return j;
end $$;

/* Wer hat welchen Nachweis bis wann? Für alle im Betrieb, ohne Nummer und Notiz */
create or replace function public.nachweise_liste() returns table (id uuid, mitarbeiter_id uuid, art text, erworben date, gueltig_bis date, storniert boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_freigeschaltet(); end if;
  return query select n.id, n.mitarbeiter_id, n.art, n.erworben, n.gueltig_bis, n.storniert from mitarbeiter_nachweis n where not n.storniert;
end $$;

revoke all on function public.nachweise_liste(), public.kunde_auskunft(uuid), public.loeschfrist_ausfuehren(text) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  drop policy if exists nur_eigene on mitarbeiter_nachweis;
  create policy nur_eigene on mitarbeiter_nachweis as restrictive for all to authenticated
    using ((select public.darf('einstellungen')) or mitarbeiter_id = (select werkstatt_intern.mein_mitarbeiter()))
    with check ((select public.darf('einstellungen')) or mitarbeiter_id = (select werkstatt_intern.mein_mitarbeiter()));
  revoke all on function public.nachweise_liste() from anon, service_role;
  grant execute on function public.nachweise_liste() to authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
