-- 070: eigene Prüfung, Urheber, Meldungen, alte Links, Grenzen; keine bleibenden Testdaten
begin;
do $$ declare t text; begin
  -- Gilt auch für künftige Funktionen: erhöhte Rechte nur mit eigener Kontoprüfung (öffentliche stehen in test_050)
  select string_agg(p.proname, ', ') into t from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
     and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
     and p.prosrc !~ 'ist_mitarbeiter|nur_chef|ist_chef|datenschutz_chef|nur_freigeschaltet' and p.proname not in ('ist_mitarbeiter', 'anmeldung_frisch', 'termin_frei',
       'notfall_code_nutzen');   -- läuft vor dem zweiten Faktor und prüft Konto und Sitzung selbst (107, test_107)
  if t is not null then raise exception 'TEST: Funktionen ohne eigene Prüfung: %', t; end if;
  select string_agg(c.relname, ', ') into t from pg_class c join pg_attrdef d on d.adrelid = c.oid where c.relnamespace = 'public'::regnamespace and pg_get_expr(d.adbin, d.adrelid) like '%app_benutzer()%'
     and has_table_privilege('authenticated', c.oid, 'insert') and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'aa_urheber');
  if t is not null then raise exception 'TEST: Urheber fälschbar in %', t; end if;
end $$;
create table if not exists auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now(), user_agent text);
alter table auth.sessions add column if not exists user_agent text;
drop trigger if exists werkstatt_neue_sitzung on auth.sessions;
create trigger werkstatt_neue_sitzung after insert on auth.sessions for each row execute function werkstatt_intern.trg_neue_sitzung();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000070a1', 'chef070@example.org'), ('00000000-0000-0000-0000-0000000070b2', 'helfer070@example.org'), ('00000000-0000-0000-0000-0000000070c3', 'fremd070@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000070a1', 'chef070@example.org', 'chef'), ('00000000-0000-0000-0000-0000000070b2', 'helfer070@example.org', 'mitarbeiter');
insert into werkstatt_intern.geraet (user_id, merkmal, zuletzt) values ('00000000-0000-0000-0000-0000000070b2', 'x', now() - interval '100 days');
insert into auth.sessions (id, user_id, user_agent) values ('00000000-0000-0000-0070-0000000000b2', '00000000-0000-0000-0000-0000000070b2', 'x'), ('00000000-0000-0000-0070-0000000000a1', '00000000-0000-0000-0000-0000000070a1', 'y'), ('00000000-0000-0000-0070-0000000000c3', '00000000-0000-0000-0000-0000000070c3', 'z');
do $$ begin if (select count(*) from sicherheitsereignis where art = 'pause' and text like '%helfer070%') <> 1 then raise exception 'TEST: kein Alarm nach langer Pause'; end if; end $$;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0070-000000000001', 'privat', 'Test070');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0070-000000000002', '00000000-0000-0000-0070-000000000001');
insert into freigabe (auftrag_id, text, betrag_netto, token, gueltig_bis) values
  ('00000000-0000-0000-0070-000000000002', 'alt', 1, '00000000-0000-0000-0070-0000000000f1', now() - interval '181 days'),
  ('00000000-0000-0000-0070-000000000002', 'neu', 1, '00000000-0000-0000-0070-0000000000f2', now() - interval '170 days');
do $$ begin
  if freigabe_lesen('00000000-0000-0000-0070-0000000000f1') is not null then raise exception 'TEST: alter Link zeigt Daten'; end if;
  if freigabe_lesen('00000000-0000-0000-0070-0000000000f2') is null then raise exception 'TEST: Link zu früh weg'; end if;
  begin update firma set bewertung_link = 'javascript:alert(1)'; raise exception 'TEST: gefährlicher Link'; exception when check_violation then null; end;
  begin update firma set kunden_url = 'http://boese.example/'; raise exception 'TEST: unverschlüsselte Adresse'; exception when check_violation then null; end;
  update firma set kunden_url = 'http://localhost:5173/', bewertung_link = 'https://g.page/r/x';
end $$;

-- Angemeldet, aber nicht freigeschaltet; ohne Vorprüfung der API (die läuft hier nicht)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000070c3","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0070-0000000000c3"}', true);
set local role authenticated;
do $$ declare f text; g uuid := gen_random_uuid(); m text; begin
  foreach f in array array['naechste_nummer(''auftrag'')', 'rechnung_festschreiben($1)', 'uebergabe_erfassen($1, ''x'', true, true, true)', 'bonus_teilnahme($1, true)', 'bonus_buchen($1, 1, ''x'')', 'bonus_stand($1)',
      'technik_erfassen($1, ''x'', ''x'', ''x'')', 'wartung_erfassen($1, ''x'', ''x'', current_date, 1)', 'betriebsstoff_erfassen($1, ''x'', ''x'', ''x'', ''x'', 1, ''l'')', 'technikarchiv_erfassen($1, ''x'', ''x'', ''x'', ''x'', 1)',
      'office_erfassen(''x'', ''x'', ''x'', null, null, null, null)', 'office_status($1, ''x'')', 'planung_speichern(''x'', ''x'', ''{}'')', 'notfall_code_nutzen(''x'')', 'schutz_stand()', 'notfall_codes_neu()', 'inhaber_setzen($1)'] loop
    begin execute 'select ' || f using g; raise exception 'TEST: Fremdes Konto darf %', f;
    exception when insufficient_privilege then get stacked diagnostics m = message_text; if m <> 'Konto nicht freigeschaltet' then raise exception 'TEST: % → %', f, m; end if; end;
  end loop;
end $$;
reset role;

-- Mitarbeiter: darf arbeiten, aber keinen fremden Namen und kein altes Datum eintragen
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000070b2","email":"helfer070@example.org","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0070-0000000000b2"}', true);
set local role authenticated;
do $$ declare b bestellung; i int; begin
  if naechste_nummer('auftrag') is null then raise exception 'TEST: Mitarbeiter ausgesperrt'; end if;
  perform bonus_stand('00000000-0000-0000-0070-000000000001');
  insert into kunde_nachricht (kunde_id, typ, kanal, erstellt_von, erstellt_am) values ('00000000-0000-0000-0070-000000000001', 'aktion', 'email', 'chef070@example.org', '2020-01-01');
  if not exists (select 1 from kunde_nachricht where kunde_id = '00000000-0000-0000-0070-000000000001' and erstellt_von = 'helfer070@example.org' and erstellt_am > now() - interval '1 minute') then raise exception 'TEST: Urheber oder Zeit gefälscht'; end if;
  insert into freigabe (auftrag_id, text, betrag_netto, erstellt_von) values ('00000000-0000-0000-0070-000000000002', 'u', 1, 'chef070@example.org');
  update freigabe set erstellt_von = 'chef070@example.org' where text = 'u';
  if not exists (select 1 from freigabe where text = 'u' and erstellt_von = 'helfer070@example.org') then raise exception 'TEST: Urheber nachträglich geändert'; end if;
  begin delete from meldung; raise exception 'TEST: Alarm löschbar'; exception when insufficient_privilege then null; end;
  begin insert into meldung (art, titel) values ('x', 'x'); raise exception 'TEST: Meldung fälschbar'; exception when insufficient_privilege then null; end;
  begin insert into datensicherung (art, datei) values ('manuell', 'x'); raise exception 'TEST: Sicherung vorgetäuscht'; exception when insufficient_privilege then null; end;
  for i in 1..20 loop if not verbrauch_buchen('push') then raise exception 'TEST: Push-Grenze zu früh'; end if; end loop;
  if verbrauch_buchen('push') then raise exception 'TEST: keine Push-Grenze'; end if;
  if not verbrauch_buchen('postfach') or not verbrauch_buchen('mail') or not verbrauch_buchen('ki') then raise exception 'TEST: Grenzen vermischt'; end if;
end $$;
reset role;
rollback;
