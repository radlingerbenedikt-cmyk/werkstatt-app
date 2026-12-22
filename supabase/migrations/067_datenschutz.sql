-- =====================================================================
--  067: Datenschutz (DSGVO) und weitere Schutzebenen
--  1. Auskunft je Kunde (Art. 15/20), Anonymisieren (Art. 17), Löschfristen (Art. 5),
--     Einwilligungen (Art. 7), Verzeichnis der Anfragen und Datenpannen (Art. 12, 33).
--     Festgeschriebene Rechnungen bleiben unverändert (Aufbewahrungspflicht, § 147 AO).
--  2. Sitzungen: Nach dem Abmelden ist eine Anmeldung sofort wertlos, nicht erst nach
--     Ablauf des Zugangsschlüssels. Chefs können Konten auf allen Geräten abmelden.
--  3. Änderungsprotokoll und Datensicherung lesen nur noch Chefs.
--  Mehrfach ausführbar.
-- =====================================================================

-- ---------- Tabellen ----------
alter table kunde add column if not exists anonymisiert_am timestamptz;
alter table firma add column if not exists datenschutz_url text;
alter table firma add column if not exists datenschutz_kontakt text;
alter table firma add column if not exists datenschutz_aufsicht text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'firma_datenschutz_url_check') then
    alter table firma add constraint firma_datenschutz_url_check check (datenschutz_url is null or datenschutz_url ~ '^https://[^\s]+$');
  end if;
end $$;

create table if not exists datenschutz_vorgang (
  id            uuid primary key default gen_random_uuid(),
  art           text not null check (art in ('auskunft', 'loeschung', 'berichtigung', 'widerspruch', 'einschraenkung', 'panne', 'aufraeumen')),
  kunde_id      uuid references kunde(id),
  betreff       text not null check (length(btrim(betreff)) between 1 and 200),
  notiz         text check (length(notiz) <= 4000),
  eingang_am    timestamptz not null default now(),
  frist         timestamptz,
  status        text not null default 'offen' check (status in ('offen', 'erledigt')),
  erledigt_am   timestamptz,
  ergebnis      text check (length(ergebnis) <= 4000),
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index if not exists datenschutz_vorgang_offen_idx on datenschutz_vorgang (frist) where status = 'offen';

create table if not exists einwilligung (
  id            uuid primary key default gen_random_uuid(),
  kunde_id      uuid not null references kunde(id),
  zweck         text not null check (zweck in ('werbung_email', 'werbung_telefon')),
  quelle        text not null check (length(btrim(quelle)) between 1 and 300),
  erteilt_am    timestamptz not null default now(),
  widerrufen_am timestamptz,
  erstellt_von  text not null default app_benutzer()
);
create unique index if not exists einwilligung_gueltig_uidx on einwilligung (kunde_id, zweck) where widerrufen_am is null;

create table if not exists loeschfrist (
  art     text primary key,
  monate  int check (monate is null or monate between 1 and 240),
  minimum int not null default 1,
  check (monate is null or monate >= minimum)
);
insert into loeschfrist (art, monate, minimum) values
  ('terminanfragen', 6, 1), ('meldungen', 6, 1), ('fahrerdaten', 12, 6), ('chat', 36, 6), ('nachrichten', 36, 12),
  ('auftragsbeweise', 36, 24), ('dokumente', 72, 72), ('kunden', 36, 12)
on conflict (art) do nothing;

-- Frist setzen: Anfragen ein Monat (Art. 12 Abs. 3), Datenpannen 72 Stunden (Art. 33). Erledigtes bleibt stehen.
create or replace function trg_datenschutz_vorgang() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'erledigt' then raise exception 'Der Vorgang ist abgeschlossen und bleibt als Nachweis unverändert.'; end if;
    if (new.art, new.kunde_id, new.erstellt_am, new.erstellt_von) is distinct from (old.art, old.kunde_id, old.erstellt_am, old.erstellt_von) then
      raise exception 'Art, Kunde und Ersteller eines Vorgangs können nicht geändert werden.';
    end if;
  end if;
  new.frist := case when new.art = 'aufraeumen' then null when new.art = 'panne' then new.eingang_am + interval '72 hours'
                    else ((new.eingang_am at time zone 'Europe/Berlin') + interval '1 month') at time zone 'Europe/Berlin' end;
  if new.status = 'erledigt' then
    if nullif(btrim(coalesce(new.ergebnis, '')), '') is null then raise exception 'Bitte eintragen, wie der Vorgang erledigt wurde.'; end if;
    new.erledigt_am := coalesce(new.erledigt_am, now());
  end if;
  return new;
end $$;
drop trigger if exists datenschutz_vorgang_regeln on datenschutz_vorgang;
create trigger datenschutz_vorgang_regeln before insert or update on datenschutz_vorgang for each row execute function trg_datenschutz_vorgang();

create or replace function trg_einwilligung() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.widerrufen_am is not null or (to_jsonb(new) - 'widerrufen_am') is distinct from (to_jsonb(old) - 'widerrufen_am') then
      raise exception 'Eine Einwilligung kann nur widerrufen werden.';
    end if;
  elsif exists (select 1 from kunde where id = new.kunde_id and anonymisiert_am is not null) then
    raise exception 'Der Kunde ist anonymisiert.';
  end if;
  return new;
end $$;
drop trigger if exists einwilligung_regeln on einwilligung;
create trigger einwilligung_regeln before insert or update on einwilligung for each row execute function trg_einwilligung();

-- Widerspruch (auch durch den Kunden im Portal) beendet zugleich die Werbe-Einwilligungen
create or replace function werkstatt_intern.trg_widerspruch() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.erinnerung_ok and not new.erinnerung_ok then
    update einwilligung set widerrufen_am = now() where kunde_id = new.id and widerrufen_am is null;
  end if;
  return null;
end $$;
drop trigger if exists kunde_widerspruch on kunde;
create trigger kunde_widerspruch after update of erinnerung_ok on kunde for each row execute function werkstatt_intern.trg_widerspruch();

do $$ declare t text; begin
  foreach t in array array['datenschutz_vorgang', 'einwilligung', 'loeschfrist'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

-- ---------- Hilfen ----------
-- Nur Chefs; in der Browser-Demo ohne Supabase-Rollen offen
create or replace function werkstatt_intern.datenschutz_chef() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_chef(); end if;
end $$;

-- Schutztrigger für die Dauer dieser einen Transaktion aus. Andere Verbindungen warten so lange,
-- niemand sonst kann in dieser Zeit etwas ändern. Bei einem Fehler wird alles zurückgenommen.
create or replace function werkstatt_intern.trigger_schalten(p_an boolean) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare t text;
begin
  foreach t in array array['audit_log', 'auftrag', 'auftrag_foto', 'datenschutz_vorgang', 'dokument', 'einwilligung', 'fahrzeug', 'freigabe', 'fahrzeuguebergabe',
                           'kunde', 'kunde_nachricht', 'kundenbonus', 'kundenbonus_buchung', 'leihvertrag', 'nachricht', 'portal_foto_freigabe', 'unfall'] loop
    execute format('alter table %I %s trigger user', t, case when p_an then 'enable' else 'disable' end);
  end loop;
end $$;

-- Das Änderungsprotokoll enthält alte und neue Werte: gelöschte Angaben auch dort entfernen
create or replace function werkstatt_intern.protokoll_leeren(p_tabelle text, p_ids text[], p_felder text[]) returns void
language sql volatile set search_path = public, pg_temp as $$
  update audit_log set alt = alt - p_felder, neu = neu - p_felder where tabelle = p_tabelle and datensatz_id = any(p_ids)
$$;

-- Jahresende nach einem Zeitpunkt (Fristen zählen ab Schluss des Kalenderjahres)
create or replace function werkstatt_intern.jahresende(p timestamptz) returns timestamptz
language sql stable as $$
  select (date_trunc('year', p at time zone 'Europe/Berlin') + interval '1 year') at time zone 'Europe/Berlin'
$$;

create or replace function werkstatt_intern.letzter_kontakt(p_kunde uuid) returns timestamptz
language sql stable set search_path = public, pg_temp as $$
  select greatest(k.erstellt_am,
    (select max(greatest(a.annahme_am, a.fertig_am, a.termin)) from auftrag a where a.kunde_id = k.id),
    (select max(r.festgeschrieben_am) from rechnung r where r.kunde_id = k.id),
    (select max(coalesce(l.rueckgabe_am, l.bis)) from leihvertrag l where l.kunde_id = k.id),
    (select max(coalesce(e.ausgelagert_am::timestamptz, e.eingelagert_am::timestamptz)) from reifeneinlagerung e where e.kunde_id = k.id),
    (select max(n.erstellt_am) from nachricht n where n.kunde_id = k.id and n.von = 'kunde'))
  from kunde k where k.id = p_kunde
$$;

-- Was spricht im Moment gegen das Anonymisieren?
create or replace function werkstatt_intern.kunde_hindernisse(p_kunde uuid) returns text[]
language sql stable set search_path = public, pg_temp as $$
  select array_remove(array[
    (select 'Offene Aufträge: ' || string_agg(auftragsnr, ', ' order by auftragsnr) from auftrag where kunde_id = p_kunde and status in ('angenommen', 'in_arbeit', 'fertig')),
    (select 'Rechnungsentwürfe: ' || nullif(count(*), 0) from rechnung where kunde_id = p_kunde and status = 'entwurf'),
    (select 'Nicht bezahlte Rechnungen: ' || string_agg(o.rechnungsnr, ', ' order by o.rechnungsnr) from v_offene_posten o join rechnung r on r.id = o.id where r.kunde_id = p_kunde),
    (select 'Laufende Leihwagen-Verträge: ' || string_agg(nummer, ', ' order by nummer) from leihvertrag where kunde_id = p_kunde and status in ('reserviert', 'ausgegeben')),
    (select 'Reifen im Lager: ' || string_agg(einlagerungsnr, ', ' order by einlagerungsnr) from reifeneinlagerung where kunde_id = p_kunde and status = 'eingelagert')], null)
$$;

-- ---------- Auskunft ----------
create or replace function kunde_auskunft(p_kunde uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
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
        || jsonb_build_object('kennzeichen', f.kennzeichen, 'fotos', (select count(*) from auftrag_foto x where x.auftrag_id = a.id),
             'positionen', (select coalesce(jsonb_agg(jsonb_build_object('bezeichnung', p.bezeichnung, 'menge', p.menge, 'einzelpreis_netto', p.einzelpreis_netto) order by p.pos), '[]') from auftragsposition p where p.auftrag_id = a.id)) order by a.annahme_am), '[]')
        from auftrag a left join fahrzeug f on f.id = a.fahrzeug_id where a.kunde_id = p_kunde),
    'freigaben', (select coalesce(jsonb_agg(to_jsonb(x) - array['id', 'token', 'auftrag_id', 'foto_id', 'position_id'] order by x.erstellt_am), '[]') from freigabe x where x.auftrag_id = any(auftraege)),
    'rechnungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'typ', r.typ, 'datum', r.rechnungsdatum, 'brutto', r.summe_brutto, 'anschrift', r.kunde_snapshot - array['id', 'portal_token', 'aufschlag_prozent'], 'fahrzeug', r.fahrzeug_snapshot - array['id', 'kunde_id']) order by r.rechnungsdatum), '[]')
        from rechnung r where r.kunde_id = p_kunde and r.status = 'festgeschrieben'),
    'zahlungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'datum', z.datum, 'betrag', z.betrag, 'art', z.art) order by z.datum), '[]') from zahlung z join rechnung r on r.id = z.rechnung_id where r.kunde_id = p_kunde),
    'mahnungen', (select coalesce(jsonb_agg(jsonb_build_object('rechnungsnr', r.rechnungsnr, 'stufe', m.stufe, 'datum', m.datum, 'offen', m.offen) order by m.datum), '[]') from mahnung m join rechnung r on r.id = m.rechnung_id where r.kunde_id = p_kunde),
    'versand', (select coalesce(jsonb_agg(jsonb_build_object('art', v.art, 'empfaenger', v.empfaenger, 'betreff', v.betreff, 'gesendet_am', v.gesendet_am) order by v.gesendet_am), '[]') from rechnung_versand v left join rechnung r on r.id = v.rechnung_id where r.kunde_id = p_kunde or v.auftrag_id = any(auftraege)),
    'erinnerungen', (select coalesce(jsonb_agg(jsonb_build_object('typ', n.typ, 'kanal', n.kanal, 'empfaenger', n.empfaenger, 'betreff', n.betreff, 'text', n.text, 'erstellt_am', n.erstellt_am) order by n.erstellt_am), '[]') from kunde_nachricht n where n.kunde_id = p_kunde),
    'chat', (select coalesce(jsonb_agg(jsonb_build_object('von', n.von, 'text', n.text, 'erstellt_am', n.erstellt_am, 'mit_foto', n.bild is not null) order by n.erstellt_am), '[]') from nachricht n where n.kunde_id = p_kunde),
    'terminanfragen', (select coalesce(jsonb_agg(to_jsonb(t) - array['id', 'leistung_id', 'aktionstag_id', 'auftrag_id', 'portal_kunde_id'] order by t.start), '[]') from termin_anfrage t where t.portal_kunde_id = p_kunde or t.auftrag_id = any(auftraege)),
    'reifen', (select coalesce(jsonb_agg(to_jsonb(e) - array['id', 'kunde_id', 'fahrzeug_id'] order by e.erstellt_am), '[]') from reifeneinlagerung e where e.kunde_id = p_kunde),
    'leihvertraege', (select coalesce(jsonb_agg(to_jsonb(l) - array['id', 'kunde_id', 'auftrag_id', 'leihwagen_id', 'auftragsposition_id', 'stand'] order by l.von), '[]') from leihvertrag l where l.kunde_id = p_kunde),
    -- Angaben über den Unfallgegner gehören einer anderen Person und fehlen hier
    'unfaelle', (select coalesce(jsonb_agg(to_jsonb(u) - array['id', 'auftrag_id', 'gegner_name', 'gegner_kennzeichen']), '[]') from unfall u where u.auftrag_id = any(auftraege)),
    'dokumente', (select coalesce(jsonb_agg(to_jsonb(d) - array['id', 'auftrag_id', 'vorlage_id'] order by d.erstellt_am), '[]') from dokument d where d.auftrag_id = any(auftraege)),
    'hu_pruefungen', (select coalesce(jsonb_agg(jsonb_build_object('pruefstelle', h.pruefstelle, 'pruefdatum', h.pruefdatum, 'kennzeichen', h.kennzeichen, 'pruefart', h.pruefart, 'bericht_nr', h.bericht_nr) order by h.pruefdatum), '[]') from hu_pruefung h where h.kunde_id = p_kunde or h.fahrzeug_id = any(wagen)),
    'bonus', (select coalesce(jsonb_agg(jsonb_build_object('punkte', b.punkte, 'grund', b.grund, 'erstellt_am', b.erstellt_am) order by b.erstellt_am), '[]') from kundenbonus_buchung b where b.kunde_id = p_kunde),
    'einwilligungen', (select coalesce(jsonb_agg(to_jsonb(e) - array['id', 'kunde_id'] order by e.erteilt_am), '[]') from einwilligung e where e.kunde_id = p_kunde));
  insert into datenschutz_vorgang (art, kunde_id, betreff, status, ergebnis)
  values ('auskunft', p_kunde, 'Auskunft erstellt: ' || k.kundennr, 'erledigt', 'Daten zusammengestellt. Herausgabe an den Kunden selbst vermerken.');
  return j;
end $$;

-- ---------- Anonymisieren ----------
create or replace function kunde_loeschvorschau(p_kunde uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a uuid[];
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') and not public.ist_chef() then
    raise exception using errcode = '42501', message = 'Das darf nur ein Chef-Konto.';
  end if;
  if not exists (select 1 from kunde where id = p_kunde) then raise exception 'Kunde nicht gefunden.'; end if;
  select coalesce(array_agg(id), '{}') into a from auftrag where kunde_id = p_kunde;
  return jsonb_build_object(
    'hindernisse', to_jsonb(werkstatt_intern.kunde_hindernisse(p_kunde)),
    'rechnungen', (select count(*) from rechnung where kunde_id = p_kunde and status = 'festgeschrieben'),
    'dokumente', (select count(*) from dokument where auftrag_id = any(a)),
    'unfaelle', (select count(*) from unfall where auftrag_id = any(a)),
    'leihvertraege', (select count(*) from leihvertrag where kunde_id = p_kunde),
    'fotos', (select count(*) from auftrag_foto where auftrag_id = any(a)),
    'fristen', (select jsonb_object_agg(art, monate) from loeschfrist));
end $$;

create or replace function werkstatt_intern.kunde_leeren(p_kunde uuid) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare k kunde; h text[]; a uuid[]; f uuid[];
begin
  select * into k from kunde where id = p_kunde for update;
  if not found then raise exception 'Kunde nicht gefunden.'; end if;
  if k.anonymisiert_am is not null then raise exception 'Der Kunde ist schon anonymisiert.'; end if;
  h := werkstatt_intern.kunde_hindernisse(p_kunde);
  if cardinality(h) > 0 then raise exception 'Noch nicht möglich. %', array_to_string(h, '; '); end if;
  select coalesce(array_agg(id), '{}') into a from auftrag where kunde_id = p_kunde;
  select coalesce(array_agg(id), '{}') into f from fahrzeug where kunde_id = p_kunde;

  delete from termin_anfrage where portal_kunde_id = p_kunde or auftrag_id = any(a)
     or (auftrag_id is null and ((nullif(btrim(email), '') is not null and lower(btrim(email)) = lower(btrim(k.email)))
          or regexp_replace(telefon, '[^0-9]', '', 'g') in (select x from unnest(array[regexp_replace(k.telefon, '[^0-9]', '', 'g'), regexp_replace(k.mobil, '[^0-9]', '', 'g')]) x where length(x) >= 6)));
  delete from nachricht where kunde_id = p_kunde;
  delete from kunde_nachricht where kunde_id = p_kunde;
  delete from kundenbonus_buchung where kunde_id = p_kunde;
  delete from kundenbonus where kunde_id = p_kunde;
  delete from einwilligung where kunde_id = p_kunde;
  delete from portal_foto_freigabe where kunde_id = p_kunde;
  delete from meldung where strpos(link, p_kunde::text) > 0 or (length(k.anzeigename) >= 4 and strpos(coalesce(titel, '') || ' ' || coalesce(text, ''), k.anzeigename) > 0);
  update auftrag set interne_notiz = null, kontakt_weg = null where id = any(a);
  update fahrzeug set kennzeichen = null, fin = null, notiz = null, aktiv = false where id = any(f);
  update kunde set anrede = null, vorname = null, nachname = 'Gelöscht ' || kundennr, firmenname = null, strasse = null, plz = null, ort = null,
         telefon = null, mobil = null, email = null, ust_id = null, leitweg_id = null, notiz = null, alt_nr = null, portal_token = null,
         erinnerung_ok = false, aktiv = false, anonymisiert_am = now() where id = p_kunde;

  perform werkstatt_intern.protokoll_leeren('kunde', array[p_kunde::text], array['anrede', 'vorname', 'nachname', 'firmenname', 'anzeigename', 'strasse', 'plz', 'ort',
    'telefon', 'mobil', 'email', 'ust_id', 'leitweg_id', 'notiz', 'alt_nr', 'portal_token']);
  perform werkstatt_intern.protokoll_leeren('fahrzeug', f::text[], array['kennzeichen', 'fin', 'notiz']);
  perform werkstatt_intern.protokoll_leeren('auftrag', a::text[], array['interne_notiz', 'kontakt_weg']);
  -- Freitext früherer Vorgänge kann den Namen enthalten; der Nachweis selbst bleibt
  update datenschutz_vorgang set betreff = 'Kunde ' || k.kundennr, notiz = null, ergebnis = case when status = 'erledigt' then 'erledigt' end where kunde_id = p_kunde;
  update audit_log set alt = alt - array['betreff', 'notiz', 'ergebnis'], neu = neu - array['betreff', 'notiz', 'ergebnis']
   where tabelle = 'datenschutz_vorgang' and coalesce(neu, alt) ->> 'kunde_id' = p_kunde::text;
  update audit_log set alt = alt - 'quelle', neu = neu - 'quelle' where tabelle = 'einwilligung' and coalesce(neu, alt) ->> 'kunde_id' = p_kunde::text;
  update audit_log set alt = alt - 'grund', neu = neu - 'grund' where tabelle = 'kundenbonus_buchung' and coalesce(neu, alt) ->> 'kunde_id' = p_kunde::text;
  insert into audit_log (tabelle, datensatz_id, aktion, neu) values ('kunde', p_kunde::text, 'UPDATE', jsonb_build_object('id', p_kunde, 'kundennr', k.kundennr, 'anonymisiert', true));
end $$;

create or replace function kunde_anonymisieren(p_kunde uuid, p_grund text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare nr text;
begin
  perform werkstatt_intern.datenschutz_chef();
  if nullif(btrim(coalesce(p_grund, '')), '') is null then raise exception 'Bitte einen Grund angeben.'; end if;
  perform werkstatt_intern.trigger_schalten(false);
  perform werkstatt_intern.kunde_leeren(p_kunde);
  perform werkstatt_intern.trigger_schalten(true);
  select kundennr into nr from kunde where id = p_kunde;
  insert into datenschutz_vorgang (art, kunde_id, betreff, status, ergebnis)
  values ('loeschung', p_kunde, 'Anonymisiert: ' || nr, 'erledigt', left(btrim(p_grund), 500));
end $$;

-- ---------- Löschfristen ----------
create or replace function werkstatt_intern.faellig(p_art text) returns setof text
language plpgsql stable set search_path = public, pg_temp as $$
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
      and (a.unterschrift is not null or a.unterschrift_name is not null or exists (select 1 from auftrag_foto x where x.auftrag_id = a.id));
  elsif p_art = 'dokumente' then return query select a.id::text from auftrag a where a.status in ('abgerechnet', 'storniert')
      and greatest(werkstatt_intern.jahresende(coalesce(a.fertig_am, a.annahme_am)), (select max(werkstatt_intern.jahresende(coalesce(d.unterschrieben_am, d.erstellt_am))) from dokument d where d.auftrag_id = a.id)) < grenze
      and (exists (select 1 from dokument d where d.auftrag_id = a.id) or exists (select 1 from unfall u where u.auftrag_id = a.id));
  elsif p_art = 'kunden' then return query select k.id::text from kunde k where k.anonymisiert_am is null and not k.ist_kooperationspartner
      and k.erstellt_am < grenze and werkstatt_intern.jahresende(werkstatt_intern.letzter_kontakt(k.id)) < grenze and cardinality(werkstatt_intern.kunde_hindernisse(k.id)) = 0;
  end if;
end $$;

create or replace function loeschfristen_stand() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') and not public.ist_chef() then
    raise exception using errcode = '42501', message = 'Das darf nur ein Chef-Konto.';
  end if;
  return (select jsonb_agg(jsonb_build_object('art', l.art, 'monate', l.monate, 'minimum', l.minimum, 'faellig', (select count(*) from werkstatt_intern.faellig(l.art))) order by l.art) from loeschfrist l);
end $$;

create or replace function loeschfrist_setzen(p_art text, p_monate int) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare mind int;
begin
  perform werkstatt_intern.datenschutz_chef();
  select minimum into mind from loeschfrist where art = p_art;
  if not found then raise exception 'Unbekannte Löschfrist: %', p_art; end if;
  if p_monate is not null and p_monate not between mind and 240 then raise exception 'Bitte % bis 240 Monate wählen.', mind; end if;
  update loeschfrist set monate = p_monate where art = p_art;
end $$;

create or replace function loeschfrist_ausfuehren(p_art text) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ids text[]; u uuid[]; n int; x uuid; fotos uuid[];
begin
  perform werkstatt_intern.datenschutz_chef();
  -- Schrittweise, damit ein Klick die Datenbank nicht lange blockiert
  select coalesce(array_agg(f), '{}') into ids from (select f from werkstatt_intern.faellig(p_art) f limit case when p_art = 'kunden' then 50 else 500 end) t;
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
  elsif p_art = 'kunden' then
    foreach x in array ids::uuid[] loop perform werkstatt_intern.kunde_leeren(x); end loop;
  end if;
  perform werkstatt_intern.trigger_schalten(true);
  insert into datenschutz_vorgang (art, betreff, status, ergebnis) values ('aufraeumen', 'Löschfrist: ' || p_art, 'erledigt', n || ' Datensätze gelöscht oder anonymisiert');
  return n;
end $$;

-- ---------- Datenschutzhinweis für Kunden (öffentlich, nur Kontaktdaten der Werkstatt) ----------
create or replace function datenschutz_angaben() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('name', f.name, 'inhaber', coalesce(f.inhaber, f.geschaeftsfuehrer), 'strasse', f.strasse, 'plz', f.plz, 'ort', f.ort, 'telefon', f.telefon, 'email', f.email,
    'url', f.datenschutz_url, 'kontakt', f.datenschutz_kontakt, 'aufsicht', f.datenschutz_aufsicht,
    'fristen', (select jsonb_object_agg(art, monate) from loeschfrist)) from firma f where f.id = 1
$$;

-- ---------- Sitzungen ----------
alter table mitarbeiter_zugang add column if not exists sitzung_ab timestamptz;

-- Gibt es die Anmeldung noch, und ist sie jünger als die letzte Zwangsabmeldung?
create or replace function werkstatt_intern.sitzung_gueltig(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'; ab timestamptz; seit timestamptz;
begin
  select sitzung_ab into ab from mitarbeiter_zugang where user_id = p_user;
  if nullif(sid, '') is null then return ab is null; end if;
  begin
    execute 'select created_at from auth.sessions where id = $1::uuid and user_id = $2' into seit using sid, p_user;
  exception when undefined_table or undefined_column or invalid_schema_name or insufficient_privilege then return ab is null; end;
  return seit is not null and (ab is null or seit >= ab);
end $$;

create or replace function public.ist_mitarbeiter() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if to_regprocedure('auth.uid()') is null then return false; end if;
  execute 'select auth.uid()' into u;
  return u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u)
     and werkstatt_intern.sitzung_gueltig(u) and werkstatt_intern.zwei_faktor_stand(u) in ('ok', 'unklar');
end $$;

create or replace function public.zugang_ich() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid; gelistet boolean;
begin
  if to_regprocedure('auth.uid()') is not null then execute 'select auth.uid()' into u; end if;
  gelistet := u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u);
  return jsonb_build_object('freigeschaltet', public.ist_mitarbeiter(), 'chef', public.ist_chef(),
    'sitzung', case when gelistet and not werkstatt_intern.sitzung_gueltig(u) then 'beendet' else 'ok' end,
    'zwei_faktor', case when gelistet then werkstatt_intern.zwei_faktor_stand(u) end);
end $$;

create or replace function public.zugang_abmelden(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid := werkstatt_intern.nur_chef();
begin
  if p_user = ich then raise exception 'Das eigene Konto bitte über „Alle meine Geräte abmelden“ abmelden.'; end if;
  update mitarbeiter_zugang set sitzung_ab = now() where user_id = p_user;
  if not found then raise exception 'Konto ist nicht freigeschaltet.'; end if;
  return public.zugang_liste();
end $$;

-- ---------- Sicherung nur durch Chefs (sonst wären alle Daten mit einem Klick kopiert) ----------
create or replace function sicherung_tabellen() returns setof text
language plpgsql stable set search_path = public as $$
begin
  if current_user = 'authenticated' and not public.ist_chef() then
    raise exception using errcode = '42501', message = 'Die Datensicherung darf nur ein Chef-Konto erstellen.';
  end if;
  return query select table_name::text from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1;
end $$;

-- ---------- Rechte ----------
revoke all on function trg_datenschutz_vorgang(), trg_einwilligung(), kunde_auskunft(uuid), kunde_loeschvorschau(uuid), kunde_anonymisieren(uuid, text), loeschfristen_stand(),
  loeschfrist_setzen(text, int), loeschfrist_ausfuehren(text), datenschutz_angaben(), public.zugang_abmelden(uuid), sicherung_tabellen() from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function trg_datenschutz_vorgang(), trg_einwilligung(), kunde_auskunft(uuid), kunde_loeschvorschau(uuid), kunde_anonymisieren(uuid, text), loeschfristen_stand(),
    loeschfrist_setzen(text, int), loeschfrist_ausfuehren(text), public.zugang_abmelden(uuid), sicherung_tabellen() from anon;
  grant execute on function trg_datenschutz_vorgang(), trg_einwilligung(), sicherung_tabellen() to authenticated, service_role;
  grant execute on function kunde_auskunft(uuid), kunde_loeschvorschau(uuid), kunde_anonymisieren(uuid, text), loeschfristen_stand(),
    loeschfrist_setzen(text, int), loeschfrist_ausfuehren(text), public.zugang_abmelden(uuid) to authenticated;
  grant execute on function datenschutz_angaben() to anon, authenticated, service_role;
  revoke execute on function kunde_auskunft(uuid), kunde_loeschvorschau(uuid), kunde_anonymisieren(uuid, text), loeschfristen_stand(),
    loeschfrist_setzen(text, int), loeschfrist_ausfuehren(text), public.zugang_abmelden(uuid) from service_role;

  foreach t in array array['datenschutz_vorgang', 'einwilligung', 'loeschfrist'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  grant select, insert on datenschutz_vorgang, einwilligung to authenticated;
  grant update (betreff, notiz, eingang_am, status, ergebnis) on datenschutz_vorgang to authenticated;
  grant update (widerrufen_am) on einwilligung to authenticated;
  grant select on loeschfrist to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();

  -- Das Protokoll enthält alte Werte aller Stammdaten
  drop policy if exists audit_log_nur_chef on audit_log;
  create policy audit_log_nur_chef on audit_log as restrictive for select to authenticated using ((select public.ist_chef()));
  if to_regclass('storage.objects') is not null then
    drop policy if exists sicherung_lesen on storage.objects;
    create policy sicherung_lesen on storage.objects for select to authenticated using (bucket_id = 'sicherung' and (select public.ist_chef()));
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
