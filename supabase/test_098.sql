-- 098: Stempeluhr; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0098-0000000000c1', 'chef98@example.org'), ('00000000-0000-0000-0098-0000000000b1', 'max98@example.org'), ('00000000-0000-0000-0098-0000000000b2', 'eva98@example.org'), ('00000000-0000-0000-0098-0000000000f1', 'fremd98@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0098-0000000000c1', 'chef98@example.org', 'chef'), ('00000000-0000-0000-0098-0000000000b1', 'max98@example.org', 'mitarbeiter'), ('00000000-0000-0000-0098-0000000000b2', 'eva98@example.org', 'mitarbeiter') on conflict (user_id) do nothing;
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0098-0000000000f1';
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0098-000000000001', 'privat', 'Test 098');
insert into auftrag (id, kunde_id, status) values ('00000000-0000-0000-0098-0000000000a1', '00000000-0000-0000-0098-000000000001', 'in_arbeit'), ('00000000-0000-0000-0098-0000000000a2', '00000000-0000-0000-0098-000000000001', 'in_arbeit');
create function pg_temp.als(p text) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"%s","email":"%s","role":"authenticated"}', (select id from auth.users where email = p), p), true) $$;
create function pg_temp.laufend() returns bigint language sql as $$ select count(*) from public.stempel_liste() where ende is null and auftrag_id::text like '00000000-0000-0000-0098-%' $$;
grant execute on function pg_temp.laufend() to authenticated;

-- Max und Eva am selben Auto: zwei Uhren
select pg_temp.als('max98@example.org'); set local role authenticated;
select zeit_start('00000000-0000-0000-0098-0000000000a1', now() - interval '2 hours'), zeit_start('00000000-0000-0000-0098-0000000000a1');
reset role; select pg_temp.als('eva98@example.org'); set local role authenticated;
select zeit_start('00000000-0000-0000-0098-0000000000a1', now() - interval '1 hour');
do $$ begin
  if pg_temp.laufend() <> 2 then raise exception 'TEST: zweiter Mechaniker hat keine eigene Uhr'; end if;
  if (select count(person) from stempel_liste() where auftrag_id::text like '%0098-%') <> 1 then raise exception 'TEST: Mitarbeiter sieht Namen von Kollegen'; end if;
  begin update auftrag_zeit set ende = now() where erfasst_von = 'max98@example.org' and ende is null; raise exception 'TEST: Kollege ausgestempelt'; exception when insufficient_privilege then null; end;
  insert into auftrag_zeit (auftrag_id, start, ende, erfasst_von) values ('00000000-0000-0000-0098-0000000000a2', now() - interval '9 hours', now() - interval '8 hours', 'max98@example.org');
  if not exists (select 1 from auftrag_zeit where auftrag_id = '00000000-0000-0000-0098-0000000000a2' and erfasst_von = 'eva98@example.org') then raise exception 'TEST: Stempel auf fremden Namen möglich'; end if;
end $$;
select zeit_stopp('00000000-0000-0000-0098-0000000000a1');
do $$ begin if pg_temp.laufend() <> 1 then raise exception 'TEST: Ausstempeln hält die Uhr des Kollegen an'; end if; end $$;
select zeit_start('00000000-0000-0000-0098-0000000000a1', now() - interval '10 minutes');

-- Chef sieht alle mit Namen und darf ausstempeln
reset role; select pg_temp.als('chef98@example.org'); set local role authenticated;
do $$ begin
  if (select count(distinct person) from stempel_liste() where ende is null and auftrag_id::text like '%0098-%') <> 2 then raise exception 'TEST: Chef sieht nicht alle'; end if;
  update auftrag_zeit set ende = now() where erfasst_von = 'eva98@example.org' and ende is null;
  if pg_temp.laufend() <> 1 then raise exception 'TEST: Chef kann nicht ausstempeln'; end if;
end $$;

-- Fertig melden (durch Eva) hält auch die Uhr von Max an
reset role; select pg_temp.als('eva98@example.org'); set local role authenticated;
update auftrag set status = 'fertig', fertig_am = now() where id = '00000000-0000-0000-0098-0000000000a1';
do $$ begin if pg_temp.laufend() <> 0 then raise exception 'TEST: Uhr läuft nach „Fertig“ weiter'; end if; end $$;

-- Ohne Freischaltung: nichts
reset role; select pg_temp.als('fremd98@example.org'); set local role authenticated;
do $$ begin if exists (select 1 from stempel_liste()) then raise exception 'TEST: fremdes Konto sieht Stempel'; end if; end $$;
reset role; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform stempel_liste(); raise exception 'TEST: ohne Anmeldung aufrufbar'; exception when insufficient_privilege then null; end $$;
rollback;
