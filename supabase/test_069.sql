-- 069: frische Anmeldung, Geräte, Alarm, Grenzen; keine bleibenden Testdaten
begin;
do $$ declare t text; begin
  select string_agg(p.oid::regprocedure::text, ', ') into t from pg_proc p where p.pronamespace in ('public'::regnamespace, 'werkstatt_intern'::regnamespace) and p.prosecdef
     and not exists (select 1 from unnest(p.proconfig) x where x like 'search_path=%pg_temp%' or x in ('search_path=', 'search_path=""'));
  if t is not null then raise exception 'TEST: Funktionen ohne sicheren Suchpfad: %', t; end if;
  select string_agg(c.relname, ', ') into t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if t is not null then raise exception 'TEST: Tabellen ohne Zeilenschutz: %', t; end if;
end $$;
create table if not exists auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now(), user_agent text, ip inet);
alter table auth.sessions add column if not exists user_agent text;
drop trigger if exists werkstatt_neue_sitzung on auth.sessions;
create trigger werkstatt_neue_sitzung after insert on auth.sessions for each row execute function werkstatt_intern.trg_neue_sitzung();
delete from mitarbeiter_zugang;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000069a1', 'chef069@example.org'), ('00000000-0000-0000-0000-0000000069b2', 'helfer069@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000069a1', 'chef069@example.org', 'chef'), ('00000000-0000-0000-0000-0000000069b2', 'helfer069@example.org', 'mitarbeiter');
delete from sicherheitsereignis;
insert into auth.sessions (id, user_id, user_agent) values ('00000000-0000-0000-0069-0000000000a1', '00000000-0000-0000-0000-0000000069a1', 'Firefox/140.0 Windows'), ('00000000-0000-0000-0069-0000000000b2', '00000000-0000-0000-0000-0000000069b2', 'Chrome/150.1 Android');
do $$ begin if exists (select 1 from sicherheitsereignis) then raise exception 'TEST: Alarm beim ersten Gerät'; end if; end $$;
insert into auth.sessions (id, user_id, user_agent) values ('00000000-0000-0000-0069-0000000000b3', '00000000-0000-0000-0000-0000000069b2', 'Chrome/151.0 Android');
do $$ begin if exists (select 1 from sicherheitsereignis) then raise exception 'TEST: Alarm nach Browser-Update'; end if; end $$;
insert into auth.sessions (id, user_id, user_agent) values ('00000000-0000-0000-0069-0000000000b4', '00000000-0000-0000-0000-0000000069b2', 'curl/8');
do $$ begin
  if (select count(*) from sicherheitsereignis where art = 'geraet' and text like '%helfer069%') <> 1 or not exists (select 1 from meldung where art = 'sicherheit') then raise exception 'TEST: kein Alarm bei neuem Gerät'; end if;
  if exists (select 1 from meldung where art = 'sicherheit' and text like '%@%') then raise exception 'TEST: Meldung an alle nennt Konto'; end if;
end $$;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;

-- Mitarbeiter
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000069b2","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0069-0000000000b2"}', true);
set local role authenticated;
do $$ declare f text; j jsonb; i int; begin
  if (select count(*) from sicherheitsereignis) <> 0 then raise exception 'TEST: Mitarbeiter liest Sicherheitsprotokoll'; end if;
  foreach f in array array['kunden_url = ''https://boese.example''', 'bewertung_link = ''https://boese.example''', 'telefon = ''0900''', 'widerruf_online = not widerruf_online'] loop
    begin execute 'update firma set ' || f; raise exception 'TEST: Mitarbeiter ändert %', f; exception when insufficient_privilege then null; end;
  end loop;
  j := sitzungen_liste();
  if jsonb_array_length(j) <> 3 or j::text like '%chef069%' then raise exception 'TEST: Geräteliste %', j; end if;
  begin perform sitzung_beenden('00000000-0000-0000-0069-0000000000a1'); raise exception 'TEST: Mitarbeiter meldet Chef ab'; exception when insufficient_privilege then null; end;
  perform sitzung_beenden('00000000-0000-0000-0069-0000000000b3');
  begin insert into sicherheitsereignis (art, text) values ('x', 'x'); raise exception 'TEST: Protokoll fälschbar'; exception when insufficient_privilege then null; end;
  for i in 1..150 loop if not verbrauch_buchen('mail') then raise exception 'TEST: Grenze zu früh bei %', i; end if; end loop;
  if verbrauch_buchen('mail') or verbrauch_buchen('mail') then raise exception 'TEST: keine Grenze'; end if;
  begin perform sicherung_geschuetzt('mitarbeiter_zugang'); raise exception 'TEST: Mitarbeiter liest Zugänge'; exception when insufficient_privilege then null; end;
  if not verbrauch_buchen('ki') then raise exception 'TEST: Grenzen vermischt'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000069b2","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0069-0000000000b3"}', true);
do $$ begin if ist_mitarbeiter() then raise exception 'TEST: beendete Anmeldung gilt noch'; end if; end $$;
reset role;
do $$ begin if (select count(*) from sicherheitsereignis where art = 'grenze') <> 1 then raise exception 'TEST: Alarm zur Grenze'; end if; end $$;

-- Chef: alte Anmeldung darf arbeiten, aber nichts Heikles
select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000069a1","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0069-0000000000a1","amr":[{"method":"password","timestamp":%s}]}', extract(epoch from now() - interval '2 hours')::bigint), true);
set local role authenticated;
do $$ declare f text; h text; begin
  if not ist_chef() then raise exception 'TEST: Chef ausgesperrt'; end if;
  foreach f in array array['select zugang_rolle(''00000000-0000-0000-0000-0000000069b2'', true)', 'select zugang_setzen(''00000000-0000-0000-0000-0000000069b2'', false)', 'select count(*) from sicherung_tabellen()',
      'update firma set iban = ''DE02120300000000202051''', 'select kunde_anonymisieren(gen_random_uuid(), ''x'')', 'select sitzung_beenden(''00000000-0000-0000-0069-0000000000b2'')'] loop
    begin execute f; raise exception 'TEST: ohne frische Anmeldung erlaubt: %', f;
    exception when insufficient_privilege then get stacked diagnostics h = pg_exception_hint; if h is distinct from 'ANMELDUNG_ERNEUERN' then raise exception 'TEST: Hinweis fehlt bei %', f; end if; end;
  end loop;
  update firma set oeffnungszeiten = 'Mo 8–17';
end $$;
reset role;
select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000069a1","role":"authenticated","aal":"aal1","session_id":"00000000-0000-0000-0069-0000000000a1","amr":[{"method":"password","timestamp":%s},{"method":"totp","timestamp":%s}]}', extract(epoch from now() - interval '2 hours')::bigint, extract(epoch from now() - interval '1 minute')::bigint), true);
set local role authenticated;
do $$ declare t text; begin
  update firma set iban = 'DE02120300000000202051';
  perform zugang_rolle('00000000-0000-0000-0000-0000000069b2', true);
  perform sitzung_beenden('00000000-0000-0000-0069-0000000000b4');
  if (select count(*) from sicherung_tabellen()) < 10 then raise exception 'TEST: Sicherung'; end if;
  if (select count(*) from sicherung_tabellen() s(n) where n in ('kundenbonus', 'kundenbonus_buchung', 'mitarbeiter_zugang', 'sicherheit')) <> 4 then raise exception 'TEST: Tabellen fehlen in der Sicherung'; end if;
  -- Jede Tabelle der Sicherung muss lesbar sein: direkt oder über sicherung_geschuetzt
  for t in select sicherung_tabellen() loop
    if not has_table_privilege('public.' || quote_ident(t), 'select') then perform sicherung_geschuetzt(t);
    elsif not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and permissive = 'PERMISSIVE' and cmd in ('SELECT', 'ALL') and roles && array['authenticated', 'public']::name[]) then
      raise exception 'TEST: % fehlt still in der Sicherung', t; end if;
  end loop;
  if jsonb_array_length(sicherung_geschuetzt('mitarbeiter_zugang')) <> 2 then raise exception 'TEST: geschützte Tabelle'; end if;
  begin perform sicherung_geschuetzt('firma'); raise exception 'TEST: beliebige Tabelle lesbar'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if (select count(*) from sicherheitsereignis where art in ('bank', 'rolle') and benutzer <> '') <> 2 then raise exception 'TEST: Ereignisse fehlen'; end if;
end $$;
reset role;
rollback;
