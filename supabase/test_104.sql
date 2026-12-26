-- 104: Anzeigenamen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0104-0000000000c1', 'Chef104@example.org'), ('00000000-0000-0000-0104-0000000000b1', 'mit104@example.org'), ('00000000-0000-0000-0104-0000000000f1', 'fremd104@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0104-0000000000c1', 'Chef104@example.org', 'chef') on conflict (user_id) do update set rolle = 'chef';
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0104-0000000000b1', 'mit104@example.org') on conflict do nothing;
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0104-0000000000%s","role":"authenticated","email":"%s"}', p, case p when 'c1' then 'Chef104@example.org' when 'b1' then 'mit104@example.org' else 'fremd104@example.org' end), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('b1');
set local role authenticated;
do $$ declare j jsonb; n text; begin
  j := name_setzen('  Sepp   Huber ');
  if j #>> '{namen,mit104@example.org}' is distinct from 'Sepp Huber' or j ->> 'ich' <> 'mit104@example.org' then raise exception 'TEST: Name nicht gespeichert: %', j; end if;
  begin perform name_setzen('Boss', '00000000-0000-0000-0104-0000000000c1'); raise exception 'TEST: fremden Namen geändert'; exception when insufficient_privilege then null; end;
  foreach n in array array['x', 'chef@example.org', '<b>Chef</b>', repeat('x', 61)] loop
    begin perform name_setzen(n); raise exception 'TEST: ungültiger Name angenommen: %', n; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  end loop;
  begin perform count(*) from mitarbeiter_name; raise exception 'TEST: Tabelle direkt lesbar'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.als('c1');
do $$ begin
  begin perform name_setzen('sepp huber'); raise exception 'TEST: Name doppelt'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if name_setzen('Chefin') #>> '{namen,chef104@example.org}' <> 'Chefin' then raise exception 'TEST: Großschreibung der E-Mail'; end if;
  if name_setzen('Sepp', '00000000-0000-0000-0104-0000000000b1') #>> '{namen,mit104@example.org}' <> 'Sepp' then raise exception 'TEST: Chef ändert Namen nicht'; end if;
  if name_setzen('', '00000000-0000-0000-0104-0000000000b1') -> 'namen' ? 'mit104@example.org' then raise exception 'TEST: Name bleibt nach Leeren'; end if;
end $$;
select pg_temp.als('f1');
do $$ begin
  begin perform name_setzen('Fremd'); raise exception 'TEST: gesperrtes Konto setzt Namen'; exception when insufficient_privilege then null; end;
  begin perform team_liste(); raise exception 'TEST: gesperrtes Konto liest Team'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin if has_function_privilege('anon', 'public.name_setzen(text,uuid)', 'execute') then raise exception 'TEST: anon darf Namen setzen'; end if; end $$;
rollback;
