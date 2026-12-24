-- 100: Etikettenvorlagen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0100-0000000000b1', 'max100@example.org'), ('00000000-0000-0000-0100-0000000000f1', 'fremd100@example.org') on conflict do nothing;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0100-0000000000b1', 'max100@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0100-0000000000f1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0100-0000000000b1","email":"max100@example.org","role":"authenticated"}', true); set local role authenticated;
do $$
begin
  insert into etikett_vorlage (id, name, text) values ('00000000-0000-0000-0100-000000000001', 'Test 100', '# {Kennzeichen}');
  begin insert into etikett_vorlage (name, text) values (' test 100 ', 'x'); raise exception 'TEST: Name doppelt'; exception when unique_violation then null; end;
  begin insert into etikett_vorlage (name, text) values ('Test 100 b', repeat('x', 401)); raise exception 'TEST: zu lang'; exception when check_violation then null; end;
  begin delete from etikett_vorlage where name = 'Test 100'; raise exception 'TEST: gelöscht'; exception when insufficient_privilege then null; end;
  update etikett_vorlage set aktiv = false where name = 'Test 100';
  insert into etikett_vorlage (name, text) values ('Test 100', 'neu');   -- ausgeblendet macht den Namen wieder frei
end $$;
reset role;
do $$ begin if (select count(*) from audit_log where tabelle = 'etikett_vorlage' and datensatz_id = '00000000-0000-0000-0100-000000000001') <> 2 then raise exception 'TEST: Protokoll unvollständig'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0100-0000000000f1","email":"fremd100@example.org","role":"authenticated"}', true); set local role authenticated;
do $$ begin
  if exists (select 1 from etikett_vorlage) then raise exception 'TEST: fremdes Konto liest'; end if;
  begin insert into etikett_vorlage (name, text) values ('fremd', 'x'); raise exception 'TEST: fremdes Konto schreibt'; exception when insufficient_privilege then null; end;
end $$;
reset role; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform 1 from etikett_vorlage; raise exception 'TEST: ohne Anmeldung lesbar'; exception when insufficient_privilege then null; end $$;
rollback;
