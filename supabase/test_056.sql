-- 056: Freischalten/Sperren steht mit Täter im Änderungsprotokoll
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'chef@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'neu@example.org');
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0000-0000000000a1', 'chef@example.org') on conflict do nothing;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"chef@example.org","role":"authenticated"}', true);
set local role authenticated;
select public.zugang_setzen('00000000-0000-0000-0000-0000000000b2', true);
select public.zugang_setzen('00000000-0000-0000-0000-0000000000b2', false);
reset role;
do $$ begin
  if (select count(*) from audit_log where tabelle = 'mitarbeiter_zugang' and datensatz_id = '00000000-0000-0000-0000-0000000000b2'
        and aktion = 'INSERT' and benutzer = 'chef@example.org' and neu ->> 'email' = 'neu@example.org') <> 1 then
    raise exception 'TEST: Freischaltung nicht protokolliert';
  end if;
  if (select count(*) from audit_log where tabelle = 'mitarbeiter_zugang' and datensatz_id = '00000000-0000-0000-0000-0000000000b2'
        and aktion = 'DELETE' and benutzer = 'chef@example.org') <> 1 then
    raise exception 'TEST: Sperre nicht protokolliert';
  end if;
end $$;
-- Protokoll bleibt unveränderlich, auch für Mitarbeiter
set local role authenticated;
do $$ begin
  begin delete from audit_log where tabelle = 'mitarbeiter_zugang'; raise exception 'TEST: Protokoll löschbar';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
