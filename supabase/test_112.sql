-- 112: Ordnung je Konto; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0112-0000000000b1', 'a112@example.org'), ('00000000-0000-0000-0112-0000000000b2', 'b112@example.org'), ('00000000-0000-0000-0112-0000000000f1', 'f112@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0112-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0112-0000000000b1', 'a112@example.org', 'mitarbeiter'), ('00000000-0000-0000-0112-0000000000b2', 'b112@example.org', 'mitarbeiter');
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0112-0000000000%s","email":"%s112@example.org","role":"authenticated"}', p, case p when 'b1' then 'a' when 'b2' then 'b' else 'f' end), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('b1'); set local role authenticated;
do $$ begin
  perform uebersicht_speichern('{"z": 1}'); perform ordnung_speichern('{"z": 2, "seiten": {}}');
  if ordnung_lesen() ->> 'z' <> '2' or uebersicht_lesen() ->> 'z' <> '1' then raise exception 'TEST: Übersicht und Ordnung stören sich'; end if;
  perform uebersicht_speichern('{"z": 3}'); if ordnung_lesen() ->> 'z' <> '2' then raise exception 'TEST: Ordnung verloren'; end if;
  begin perform ordnung_speichern('[]'); raise exception 'TEST: Liste angenommen'; exception when check_violation then null; end;
end $$;
select pg_temp.als('b2');
do $$ begin
  if ordnung_lesen() is not null then raise exception 'TEST: fremde Ordnung'; end if;
  perform ordnung_speichern('{"z": 9}'); if (uebersicht_lesen() -> 'z') is not null then raise exception 'TEST: leere Übersicht erwartet'; end if;
end $$;
select pg_temp.als('f1');
do $$ begin
  begin perform ordnung_speichern('{"z": 1}'); raise exception 'TEST: gesperrtes Konto'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin if has_function_privilege('anon', 'public.ordnung_lesen()', 'execute') then raise exception 'TEST: anon'; end if; end $$;
rollback;
