-- 067: Datenschutz, Sitzungen, Protokoll nur für Chefs; keine bleibenden Testdaten
begin;
create table if not exists auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now());
delete from mitarbeiter_zugang;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000067a1', 'chef067@example.org'), ('00000000-0000-0000-0000-0000000067b2', 'helfer067@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000067a1', 'chef067@example.org', 'chef'), ('00000000-0000-0000-0000-0000000067b2', 'helfer067@example.org', 'mitarbeiter');
insert into auth.sessions (id, user_id, created_at) values ('00000000-0000-0000-0000-00000000005a', '00000000-0000-0000-0000-0000000067a1', now() - interval '1 hour'), ('00000000-0000-0000-0000-00000000005b', '00000000-0000-0000-0000-0000000067b2', now() - interval '1 hour');
insert into firma (id, name, strasse, plz, ort, steuernummer) values (1, 'Test', 'Weg 1', '83022', 'Rosenheim', '1') on conflict (id) do nothing;

insert into kunde (id, typ, vorname, nachname, strasse, email, mobil, notiz, portal_token) values
 ('00000000-0000-0000-0067-000000000001', 'privat', 'Petra', 'Zylinderkopf', 'Geheimweg 7', 'petra@example.org', '0170 1234567', 'mag Kaffee', gen_random_uuid()),
 ('00000000-0000-0000-0067-000000000002', 'privat', 'Otto', 'Bleibtda', 'Weg 1', 'otto@example.org', '0171 7654321', 'x', null);
update kunde set notiz = 'mag Tee' where id = '00000000-0000-0000-0067-000000000001';
insert into fahrzeug (id, kunde_id, kennzeichen, fin) values ('00000000-0000-0000-0067-0000000000f1', '00000000-0000-0000-0067-000000000001', 'TS-ZK 67', 'WVWZZZ1KZ6W067067');
insert into auftrag (id, kunde_id, fahrzeug_id, interne_notiz, unterschrift, unterschrift_name, unterschrieben_am, kundenwunsch, annahme_am)
 values ('00000000-0000-0000-0067-0000000000a1', '00000000-0000-0000-0067-000000000001', '00000000-0000-0000-0067-0000000000f1', 'Zylinderkopf schwierig', 'data:image/png;base64,AAAA', 'Petra Zylinderkopf', now(), 'Klappern', now() - interval '10 years');
insert into auftrag_foto (auftrag_id, art, bild) values ('00000000-0000-0000-0067-0000000000a1', 'annahme', 'data:image/jpeg;base64,FOTO067');
insert into freigabe (auftrag_id, text, betrag_netto, foto_id) select auftrag_id, 'Bremse', 10, id from auftrag_foto where bild = 'data:image/jpeg;base64,FOTO067';
insert into nachricht (kanal, kunde_id, von, autor, text) values ('kunde', '00000000-0000-0000-0067-000000000001', 'kunde', 'Petra Zylinderkopf', 'Hallo'), ('kunde', '00000000-0000-0000-0067-000000000002', 'kunde', 'Otto', 'Bleibt');
insert into kunde_nachricht (kunde_id, typ, kanal, empfaenger) values ('00000000-0000-0000-0067-000000000001', 'hu', 'email', 'petra@example.org');
insert into termin_anfrage (start, dauer_min, leistung, name, email, telefon) values (now(), 30, 'Öl', 'Petra', 'PETRA@example.org ', null), (now(), 30, 'Öl', 'Petra', null, '0170/1234567'), (now(), 30, 'Öl', 'Otto', 'otto@example.org', null), (now() - interval '2 years', 30, 'Öl', 'Uralt', 'uralt@example.org', null);
insert into einwilligung (kunde_id, zweck, quelle) values ('00000000-0000-0000-0067-000000000001', 'werbung_email', 'Formular Petra'), ('00000000-0000-0000-0067-000000000002', 'werbung_email', 'mündlich');
insert into datenschutz_vorgang (art, kunde_id, betreff, notiz, eingang_am) values ('loeschung', '00000000-0000-0000-0067-000000000001', 'Petra Zylinderkopf will Löschung', 'Anruf', '2026-01-31 12:00+01');
insert into datenschutz_vorgang (art, betreff, eingang_am) values ('panne', 'Handy verloren', '2026-01-31 12:00+01');
do $$ begin
  if (select frist from datenschutz_vorgang where betreff like 'Petra%') <> '2026-02-28 12:00+01' or (select frist from datenschutz_vorgang where art = 'panne') <> '2026-02-03 12:00+01' then raise exception 'TEST: Fristen falsch'; end if;
end $$;
-- festgeschriebene Rechnung bleibt unberührt
insert into rechnung (id, kunde_id, fahrzeug_id, auftrag_id, leistungsdatum) values ('00000000-0000-0000-0067-0000000000e1', '00000000-0000-0000-0067-000000000001', '00000000-0000-0000-0067-0000000000f1', '00000000-0000-0000-0067-0000000000a1', current_date);
insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0067-0000000000e1', 1, 'Arbeit', 1, 100, 19);

-- 1) Mitarbeiter: kein Protokoll, keine Sicherung, kein Löschen, keine Auskunft
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000067b2","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0000-00000000005b"}', true);
set local role authenticated;
do $$ declare f text; begin
  if not ist_mitarbeiter() then raise exception 'TEST: Mitarbeiter ausgesperrt'; end if;
  if (select count(*) from kunde where id = '00000000-0000-0000-0067-000000000001') <> 1 then raise exception 'TEST: Kunde unsichtbar'; end if;
  if (select count(*) from audit_log) <> 0 then raise exception 'TEST: Mitarbeiter liest Protokoll'; end if;
  foreach f in array array['select count(*) from sicherung_tabellen()', 'select kunde_auskunft(''00000000-0000-0000-0067-000000000001'')', 'select kunde_loeschvorschau(''00000000-0000-0000-0067-000000000001'')',
    'select kunde_anonymisieren(''00000000-0000-0000-0067-000000000001'', ''x'')', 'select loeschfristen_stand()', 'select loeschfrist_setzen(''chat'', 6)', 'select loeschfrist_ausfuehren(''chat'')',
    'select zugang_abmelden(''00000000-0000-0000-0000-0000000067a1'')', 'update loeschfrist set monate = 1', 'delete from datenschutz_vorgang', 'delete from einwilligung', 'update datenschutz_vorgang set kunde_id = null',
    'select werkstatt_intern.kunde_leeren(''00000000-0000-0000-0067-000000000001'')', 'select werkstatt_intern.trigger_schalten(false)', 'select werkstatt_intern.protokoll_leeren(''kunde'', ''{}'', ''{}'')'] loop
    begin execute f; raise exception 'TEST: Mitarbeiter darf: %', f; exception when insufficient_privilege then null; end;
  end loop;
  insert into datenschutz_vorgang (art, betreff) values ('auskunft', 'Anfrage per Telefon');   -- aufnehmen darf jeder
end $$;
reset role;

-- 2) Chef: Hindernisse, Auskunft
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000067a1","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0000-00000000005a"}', true);
set local role authenticated;
do $$ declare j jsonb; begin
  if (select count(*) from audit_log) = 0 or (select count(*) from sicherung_tabellen()) < 20 then raise exception 'TEST: Chef ohne Protokoll/Sicherung'; end if;
  j := kunde_auskunft('00000000-0000-0000-0067-000000000001');
  if j #>> '{stammdaten,email}' <> 'petra@example.org' or jsonb_array_length(j -> 'auftraege') <> 1 or jsonb_array_length(j -> 'chat') <> 1 or jsonb_array_length(j -> 'einwilligungen') <> 1
     or j::text like '%Bleibt%' or j::text like '%otto@%' or j::text like '%portal_token%' or j::text like '%"token"%' then raise exception 'TEST: Auskunft falsch: %', j; end if;
  j := kunde_loeschvorschau('00000000-0000-0000-0067-000000000001');
  if jsonb_array_length(j -> 'hindernisse') <> 2 then raise exception 'TEST: Hindernisse: %', j; end if;
  begin perform kunde_anonymisieren('00000000-0000-0000-0067-000000000001', 'Wunsch'); raise exception 'TEST: trotz offenem Auftrag gelöscht';
  exception when raise_exception then if sqlerrm not like 'Noch nicht möglich%' then raise; end if; end;
end $$;
select rechnung_festschreiben('00000000-0000-0000-0067-0000000000e1');
reset role;
do $$ begin
  if (select tgenabled from pg_trigger where tgname = 'audit_log_nur_anfuegen') = 'D' then raise exception 'TEST: Schutz nach Abbruch aus'; end if;
  update auftrag set status = 'abgerechnet' where id = '00000000-0000-0000-0067-0000000000a1';
  if (select count(*) from werkstatt_intern.kunde_hindernisse('00000000-0000-0000-0067-000000000001') h where array_to_string(h, '') like '%Nicht bezahlte%') <> 1 then raise exception 'TEST: offene Rechnung nicht erkannt'; end if;
  insert into zahlung (rechnung_id, betrag, datum, art) select id, summe_brutto, current_date, 'ueberweisung' from rechnung where id = '00000000-0000-0000-0067-0000000000e1';
end $$;
create temp table vorher067 on commit drop as select to_jsonb(r) as r from rechnung r where id = '00000000-0000-0000-0067-0000000000e1';

-- 3) Anonymisieren: nirgends außerhalb der Rechnungsunterlagen mehr auffindbar
set local role authenticated;
do $$ begin
  begin perform kunde_anonymisieren('00000000-0000-0000-0067-000000000001', ' '); raise exception 'TEST: ohne Grund'; exception when raise_exception then if sqlerrm not like 'Bitte einen Grund%' then raise; end if; end;
  perform kunde_anonymisieren('00000000-0000-0000-0067-000000000001', 'Wunsch des Kunden');
  begin perform kunde_anonymisieren('00000000-0000-0000-0067-000000000001', 'nochmal'); raise exception 'TEST: doppelt'; exception when raise_exception then if sqlerrm not like '%schon anonymisiert%' then raise; end if; end;
end $$;
reset role;
do $$ declare t record; n int; begin
  for t in select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' loop
    -- Rechnung (Aufbewahrungspflicht) und der unterschriebene Auftrag samt Protokoll (Beweisfrist) dürfen den Namen noch enthalten
    execute format('select count(*) from %I x where to_jsonb(x)::text ~ ''petra@|Geheimweg|1234567|mag Tee|mag Kaffee|TS-ZK 67|W067067|schwierig'' %s', t.table_name,
      case t.table_name when 'rechnung' then 'and false' when 'audit_log' then 'and to_jsonb(x) ->> ''tabelle'' <> ''rechnung''' else '' end) into n;
    if n > 0 then raise exception 'TEST: Daten noch in % (%)', t.table_name, n; end if;
    execute format('select count(*) from %I x where to_jsonb(x)::text ~ ''Zylinderkopf'' and (to_jsonb(x) ->> ''unterschrift_name'') is null and coalesce(to_jsonb(x) ->> ''tabelle'', '''') not in (''rechnung'', ''auftrag'')', t.table_name) into n;
    if n > 0 and t.table_name <> 'rechnung' then raise exception 'TEST: Name noch in % (%)', t.table_name, n; end if;
  end loop;
  if (select to_jsonb(r) from rechnung r where id = '00000000-0000-0000-0067-0000000000e1') is distinct from (select r from vorher067) then raise exception 'TEST: Rechnung verändert'; end if;
  if exists (select 1 from pruefe_hashkette()) then raise exception 'TEST: Hash-Kette gebrochen'; end if;
  if (select count(*) from nachricht where text = 'Bleibt') <> 1 or (select email from kunde where id = '00000000-0000-0000-0067-000000000002') <> 'otto@example.org'
     or (select count(*) from termin_anfrage where name in ('Otto', 'Uralt')) <> 2 or (select count(*) from termin_anfrage where name = 'Petra') <> 0 then raise exception 'TEST: falsche Daten gelöscht'; end if;
  if exists (select 1 from pg_trigger where tgenabled = 'D') then raise exception 'TEST: Schutztrigger noch aus'; end if;
  begin update audit_log set neu = null; raise exception 'TEST: Protokoll änderbar'; exception when raise_exception then if sqlerrm not like 'GoBD%' then raise; end if; end;
  if not exists (select 1 from datenschutz_vorgang where art = 'loeschung' and ergebnis = 'Wunsch des Kunden' and status = 'erledigt') then raise exception 'TEST: Nachweis fehlt'; end if;
end $$;

-- 4) Löschfristen: Auftragsbeweise (Auftrag von vor zehn Jahren), Terminanfragen, abschaltbar, Mindestfrist
set local role authenticated;
do $$ declare j jsonb; begin
  begin perform loeschfrist_setzen('dokumente', 12); raise exception 'TEST: unter Mindestfrist'; exception when raise_exception then if sqlerrm not like 'Bitte 72%' then raise; end if; end;
  if loeschfrist_ausfuehren('terminanfragen') < 1 then raise exception 'TEST: Terminanfragen Zahl'; end if;
  if exists (select 1 from termin_anfrage where name = 'Uralt') or not exists (select 1 from termin_anfrage where name = 'Otto') then raise exception 'TEST: Terminanfragen'; end if;
  if loeschfrist_ausfuehren('auftragsbeweise') <> 1 then raise exception 'TEST: Auftragsbeweise: %', loeschfristen_stand(); end if;
  if exists (select 1 from auftrag_foto where bild = 'data:image/jpeg;base64,FOTO067') or (select unterschrift_name from auftrag where id = '00000000-0000-0000-0067-0000000000a1') is not null
     or exists (select 1 from audit_log where (coalesce(alt, '{}')::text || coalesce(neu, '{}')::text) ~ 'FOTO067') then raise exception 'TEST: Foto oder Unterschrift noch da'; end if;
  perform loeschfrist_setzen('chat', null);
  if loeschfrist_ausfuehren('chat') <> 0 then raise exception 'TEST: abgeschaltete Frist löscht'; end if;
  if loeschfrist_ausfuehren('kunden') <> 0 then raise exception 'TEST: Kunden Zahl'; end if;
  if (select nachname from kunde where id = '00000000-0000-0000-0067-000000000002') <> 'Bleibtda' then raise exception 'TEST: aktiver Kunde gelöscht'; end if;
  -- Widerspruch beendet die Werbe-Einwilligung
  update kunde set erinnerung_ok = false where id = '00000000-0000-0000-0067-000000000002';
  if exists (select 1 from einwilligung where widerrufen_am is null) then raise exception 'TEST: Einwilligung trotz Widerspruch'; end if;
  begin update einwilligung set widerrufen_am = null; raise exception 'TEST: Widerruf zurückgenommen'; exception when raise_exception then if sqlerrm not like 'Eine Einwilligung%' then raise; end if; end;
end $$;
reset role;
-- alter Kunde ohne Kontakt wird anonymisiert
insert into kunde (id, typ, nachname, erstellt_am) values ('00000000-0000-0000-0067-000000000003', 'privat', 'Langeweg', now() - interval '9 years');
set local role authenticated;
do $$ begin
  if loeschfrist_ausfuehren('kunden') <> 1 then raise exception 'TEST: alter Kunde Zahl'; end if;
  if exists (select 1 from kunde where nachname = 'Langeweg') then raise exception 'TEST: alter Kunde nicht anonymisiert'; end if;
end $$;

-- 5) Sitzungen: Zwangsabmeldung und gelöschte Anmeldung wirken sofort
do $$ begin perform zugang_abmelden('00000000-0000-0000-0000-0000000067b2'); end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000067b2","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0000-00000000005b"}', true);
set local role authenticated;
do $$ begin
  if ist_mitarbeiter() or zugang_ich() ->> 'sitzung' <> 'beendet' or (select count(*) from kunde) <> 0 then raise exception 'TEST: alte Anmeldung gilt noch'; end if;
end $$;
reset role;
insert into auth.sessions (id, user_id, created_at) values ('00000000-0000-0000-0000-00000000005c', '00000000-0000-0000-0000-0000000067b2', now() + interval '1 second');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000067b2","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0000-00000000005c"}', true);
set local role authenticated;
do $$ begin if not ist_mitarbeiter() then raise exception 'TEST: neue Anmeldung gesperrt'; end if; end $$;
reset role;
delete from auth.sessions where id = '00000000-0000-0000-0000-00000000005c';
set local role authenticated;
do $$ begin if ist_mitarbeiter() then raise exception 'TEST: abgemeldete Sitzung gilt noch'; end if; end $$;
reset role;

-- 6) Öffentlich nur der Datenschutzhinweis
set local role anon;
do $$ begin
  if datenschutz_angaben() ->> 'name' is null or datenschutz_angaben() ? 'iban' then raise exception 'TEST: Hinweis'; end if;
  begin perform kunde_auskunft('00000000-0000-0000-0067-000000000002'); raise exception 'TEST: anon Auskunft'; exception when insufficient_privilege then null; end;
  begin perform loeschfristen_stand(); raise exception 'TEST: anon Fristen'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
