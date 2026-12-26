-- 108: Werkstatt einrichten; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0108-0000000000c1', 'chef108@example.org'), ('00000000-0000-0000-0108-0000000000b1', 'mit108@example.org'), ('00000000-0000-0000-0108-0000000000f1', 'fremd108@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0108-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0108-0000000000c1', 'chef108@example.org', 'chef'), ('00000000-0000-0000-0108-0000000000b1', 'mit108@example.org', 'mitarbeiter');
update mitarbeiter_zugang set rechte = '{}' where email = 'mit108@example.org';
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0108-0000000000%s","role":"authenticated"}', p), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('c1'); set local role authenticated;
do $$ declare b uuid; x text; begin
  insert into hebebuehne (name, art, typ, hinweis) values ('Platz108', 'platz', 'Achsvermessung', 'bis 3,5 t') returning id into b;
  insert into werkstatt_mitarbeiter (name, funktion, platz_id) values ('Sepp108', 'Karosserie', b);
  insert into werkstatt_mitarbeiter (name, email) values ('Resi108', 'mit108@example.org');
  if not team_liste() -> 'leute' @> jsonb_build_array(jsonb_build_object('name', 'Sepp108', 'funktion', 'Karosserie', 'platz', b)) then raise exception 'TEST: fehlt in der Teamliste %', team_liste(); end if;
  foreach x in array array[$q$insert into werkstatt_mitarbeiter (name) values (' sepp108 ')$q$, $q$insert into werkstatt_mitarbeiter (name) values ('x')$q$, $q$insert into werkstatt_mitarbeiter (name) values ('a@b.de')$q$,
      $q$insert into werkstatt_mitarbeiter (name, email) values ('Zwei108', 'mit108@example.org')$q$, $q$update hebebuehne set typ = repeat('x', 41) where name = 'Platz108'$q$] loop
    begin execute x; raise exception 'TEST: angenommen: %', x; exception when check_violation or unique_violation then null; end;
  end loop;
  begin delete from hebebuehne where id = b; raise exception 'TEST: Platz gelöscht statt ausgeblendet'; exception when insufficient_privilege then null; end;
  update werkstatt_mitarbeiter set aktiv = false where name = 'Sepp108';
  if (team_liste() -> 'leute')::text like '%Sepp108%' then raise exception 'TEST: Ausgeblendeter noch in der Liste'; end if;
end $$;
select pg_temp.als('b1');
do $$ begin
  if not exists (select 1 from werkstatt_mitarbeiter) then raise exception 'TEST: Mitarbeiter sieht die Liste nicht'; end if;
  begin insert into werkstatt_mitarbeiter (name) values ('Ohne108'); raise exception 'TEST: ohne Recht angelegt'; exception when insufficient_privilege then null; end;
  begin update werkstatt_mitarbeiter set name = 'Boss108'; raise exception 'TEST: ohne Recht geändert'; exception when insufficient_privilege then null; end;
  begin delete from werkstatt_mitarbeiter; raise exception 'TEST: ohne Recht gelöscht'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.als('f1');
do $$ begin if exists (select 1 from werkstatt_mitarbeiter) then raise exception 'TEST: gesperrtes Konto liest mit'; end if; end $$;
reset role;
do $$ begin
  if has_table_privilege('anon', 'werkstatt_mitarbeiter', 'select') then raise exception 'TEST: anon'; end if;
  if (select count(*) from audit_log where tabelle = 'werkstatt_mitarbeiter') < 3 then raise exception 'TEST: Protokoll fehlt'; end if;
end $$;
rollback;
