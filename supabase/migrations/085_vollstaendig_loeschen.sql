-- =====================================================================
--  085: Kundendaten vollständig löschen
--   1. Beim Löschen eines Kunden blieben Reste: Widerruf mit Name und E-Mail, E-Mail-Verlauf, Teamnachrichten zum Auftrag,
--      Kennzeichen und Fahrgestellnummer in der HU-Liste, Notizen zu Reifen, Leihvertrag, Zeiten und Bestellungen.
--   2. Neue Löschfrist „schriftverkehr“: E-Mail-Verlauf, Leihverträge und Widerrufe hatten keine.
--   3. Kundenwunsch und Name an Freigaben verfallen auch bei Aufträgen ohne Foto und Unterschrift.
--  Rechnungen bleiben wie gesetzlich vorgeschrieben. Schon gelöschte Kunden werden nachgeholt. Benötigt 084. Mehrfach ausführbar.
-- =====================================================================
insert into loeschfrist (art, monate, minimum) values ('schriftverkehr', 96, 72) on conflict (art) do nothing;

create or replace function werkstatt_intern.trigger_schalten(p_an boolean) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare t text;
begin
  foreach t in array array['audit_log', 'auftrag', 'auftrag_foto', 'auftrag_zeit', 'bestellung', 'datenschutz_vorgang', 'dokument', 'einwilligung', 'fahrzeug', 'freigabe', 'fahrzeuguebergabe',
                           'hu_pruefung', 'kunde', 'kunde_nachricht', 'kundenbonus', 'kundenbonus_buchung', 'leihvertrag', 'nachricht', 'portal_foto_freigabe', 'rechnung_versand', 'reifeneinlagerung',
                           'unfall', 'widerruf'] loop
    execute format('alter table %I %s trigger user', t, case when p_an then 'enable' else 'disable' end);
  end loop;
end $$;

-- Läuft vor dem Leeren der Stammdaten: E-Mail und Kennzeichen werden zum Finden gebraucht
create or replace function werkstatt_intern.kunde_rest_leeren(p_kunde uuid) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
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
  update widerruf set name = 'gelöscht', email = null where kunde_id = p_kunde or (kunde_id is null and lower(btrim(email)) = m);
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

do $$
declare f record; anker text;
begin
  select oid, prosrc into f from pg_proc where oid = 'werkstatt_intern.kunde_leeren(uuid)'::regprocedure;
  if f.prosrc not like '%kunde_rest_leeren%' then
    anker := 'delete from termin_anfrage where portal_kunde_id = p_kunde';
    if position(anker in f.prosrc) = 0 then raise exception '085: kunde_leeren konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, 'perform werkstatt_intern.kunde_rest_leeren(p_kunde);' || E'\n  ' || anker);
  end if;

  select oid, prosrc into f from pg_proc where oid = 'werkstatt_intern.faellig(text)'::regprocedure;
  if f.prosrc not like '%schriftverkehr%' then
    anker := 'elsif p_art = ''kunden'' then return query';
    if position(anker in f.prosrc) = 0 or position('and (a.unterschrift is not null or' in f.prosrc) = 0 then raise exception '085: faellig konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(replace(pg_get_functiondef(f.oid), anker, $x$elsif p_art = 'schriftverkehr' then return query
      select 'v:' || v.id from rechnung_versand v where v.empfaenger <> 'gelöscht' and werkstatt_intern.jahresende(v.gesendet_am) < grenze
      union all select 'l:' || l.id from leihvertrag l where l.status in ('zurueck', 'storniert') and werkstatt_intern.jahresende(greatest(l.rueckgabe_am, l.bis)) < grenze
        and (l.fahrer_name is not null or l.unterschrift is not null or l.unterschrift_name is not null or l.rueckgabe_unterschrift is not null or l.rueckgabe_unterschrift_name is not null or l.notiz is not null or l.stand ? 'kunde')
      union all select 'w:' || w.id from widerruf w where w.status = 'erledigt' and w.name <> 'gelöscht' and werkstatt_intern.jahresende(w.erledigt_am) < grenze;
  $x$ || anker), 'and (a.unterschrift is not null or', $x$and (exists (select 1 from freigabe y where y.auftrag_id = a.id and y.entschieden_von is not null)
        or exists (select 1 from kunde k where k.id = a.kunde_id and k.anonymisiert_am is not null and (a.kundenwunsch is not null or a.wertsachen is not null))
        or a.unterschrift is not null or$x$);
  end if;

  select oid, prosrc into f from pg_proc where oid = 'public.loeschfrist_ausfuehren(text)'::regprocedure;
  if f.prosrc not like '%schriftverkehr%' then
    anker := 'elsif p_art = ''kunden'' then';
    if position(anker in f.prosrc) = 0 then raise exception '085: loeschfrist_ausfuehren konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, $x$elsif p_art = 'schriftverkehr' then
    update rechnung_versand set empfaenger = 'gelöscht', cc = null, betreff = 'gelöscht', text = 'gelöscht', anhaenge = '{}', fehler = null where 'v:' || id = any(ids);
    update leihvertrag set fahrer_name = null, unterschrift = null, unterschrift_name = null, rueckgabe_unterschrift = null, rueckgabe_unterschrift_name = null, notiz = null, stand = stand - 'kunde' where 'l:' || id = any(ids);
    perform werkstatt_intern.protokoll_leeren('leihvertrag', (select array_agg(substr(i, 3)) from unnest(ids) i where i like 'l:%'),
      array['fahrer_name', 'unterschrift', 'unterschrift_name', 'rueckgabe_unterschrift', 'rueckgabe_unterschrift_name', 'notiz', 'stand']);
    update widerruf set name = 'gelöscht', email = null where 'w:' || id = any(ids);
  $x$ || anker);
  end if;

  -- Auskunft: Widerrufe fehlten
  select oid, prosrc into f from pg_proc where oid = 'public.kunde_auskunft(uuid)'::regprocedure;
  if f.prosrc not like '%''widerrufe''%' then
    anker := '''bonus'', (select';
    if position(anker in f.prosrc) = 0 then raise exception '085: kunde_auskunft konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, $x$'widerrufe', (select coalesce(jsonb_agg(to_jsonb(w) - array['id', 'kunde_id', 'freigabe_id'] order by w.eingang_am), '[]') from widerruf w where w.kunde_id = p_kunde),
    $x$ || anker);
  end if;

  -- Schon gelöschte Kunden nachholen
  if exists (select 1 from kunde where anonymisiert_am is not null) then
    perform werkstatt_intern.trigger_schalten(false);
    perform werkstatt_intern.kunde_rest_leeren(id) from kunde where anonymisiert_am is not null;
    perform werkstatt_intern.trigger_schalten(true);
  end if;
end $$;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
