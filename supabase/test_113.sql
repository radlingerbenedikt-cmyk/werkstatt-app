-- 113: Stempeln auf eine Arbeit; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0113-0000000000b1', 'a113@example.org'), ('00000000-0000-0000-0113-0000000000b2', 'b113@example.org'), ('00000000-0000-0000-0113-0000000000c9', 'chef113@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0113-%';
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0113-0000000000b1', 'a113@example.org', 'mitarbeiter', '{}'), ('00000000-0000-0000-0113-0000000000b2', 'b113@example.org', 'mitarbeiter', '{}');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0113-0000000000c9', 'chef113@example.org', 'chef');
insert into kunde (id, nachname) values ('00000000-0000-0000-0113-000000000001', 'Test 113');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0113-0000000000a1', '00000000-0000-0000-0113-000000000001'), ('00000000-0000-0000-0113-0000000000a2', '00000000-0000-0000-0113-000000000001');
insert into auftragsposition (id, auftrag_id, pos, bezeichnung, einzelpreis_netto) values ('00000000-0000-0000-0113-0000000000c1', '00000000-0000-0000-0113-0000000000a1', 1, 'Bremsen', 1), ('00000000-0000-0000-0113-0000000000c2', '00000000-0000-0000-0113-0000000000a1', 2, 'Ölwechsel', 1), ('00000000-0000-0000-0113-0000000000c3', '00000000-0000-0000-0113-0000000000a2', 1, 'Fremd', 1);
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0113-0000000000%s","email":"%s113@example.org","role":"authenticated"}', p, case p when 'b1' then 'a' else 'b' end), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('b1'); set local role authenticated;
do $$ declare a uuid := '00000000-0000-0000-0113-0000000000a1'; z auftrag_zeit; y auftrag_zeit; t timestamptz := now() - interval '3 hours'; begin
  z := zeit_start(a, t); if z.position_id is not null or z.arbeit is not null then raise exception 'TEST: Start ohne Arbeit'; end if;
  update auftrag_zeit set position_id = '00000000-0000-0000-0113-0000000000c1', arbeit = 'gefälscht' where id = z.id returning * into z;       -- nachher zuordnen
  if z.arbeit is distinct from 'Bremsen' or z.ende is not null then raise exception 'TEST: Zuordnung nachher: %', z; end if;
  y := zeit_start_arbeit(a, t + interval '1 hour', '00000000-0000-0000-0113-0000000000c2');                                                     -- Arbeit wechseln
  if y.id = z.id or y.arbeit <> 'Ölwechsel' or (select ende from auftrag_zeit where id = z.id) <> t + interval '1 hour' then raise exception 'TEST: Wechsel'; end if;
  if (zeit_start_arbeit(a, t + interval '1 hour', '00000000-0000-0000-0113-0000000000c2')).id <> y.id then raise exception 'TEST: Wiederholung doppelt'; end if;
  if (zeit_start_arbeit(a, now(), '00000000-0000-0000-0113-0000000000c2')).id <> y.id then raise exception 'TEST: gleiche Arbeit doppelt'; end if;
  if (select count(*) from auftrag_zeit where auftrag_id = a and ende is null) <> 1 then raise exception 'TEST: zwei Uhren'; end if;
  begin perform zeit_start_arbeit(a, now() + interval '1 minute', '00000000-0000-0000-0113-0000000000c3'); raise exception 'TEST: fremde Arbeit'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if (select ende from auftrag_zeit where id = y.id) is not null then raise exception 'TEST: abgelehnter Wechsel hat die Uhr angehalten'; end if;
end $$;
select pg_temp.als('b2');
do $$ begin
  begin update auftrag_zeit set position_id = null where auftrag_id = '00000000-0000-0000-0113-0000000000a1'; raise exception 'TEST: Stempel des Kollegen geändert'; exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from auftragsposition where id = '00000000-0000-0000-0113-0000000000c1';
do $$ begin
  if not exists (select 1 from auftrag_zeit where auftrag_id = '00000000-0000-0000-0113-0000000000a1' and arbeit = 'Bremsen' and position_id is null) then raise exception 'TEST: Name nach dem Löschen weg'; end if;
  if has_function_privilege('anon', 'public.zeit_start_arbeit(uuid, timestamptz, uuid)', 'execute') then raise exception 'TEST: anon'; end if;
end $$;
rollback;
