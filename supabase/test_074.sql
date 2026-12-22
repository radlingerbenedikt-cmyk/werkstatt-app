-- 074: Überschreibschutz und Protokoll; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000074a1', 'chef074@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000074a1', 'chef074@example.org', 'chef');
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0074-000000000001', 'privat', 'Test074');
insert into nachricht (kanal, kunde_id, von, autor, text) select 'kunde', '00000000-0000-0000-0074-000000000001', 'kunde', 'Test074', 'Nachricht ' || n from generate_series(1, 501) n;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000074a1","email":"chef074@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin
  begin
    update nachricht set gelesen_am = now() where kunde_id = '00000000-0000-0000-0074-000000000001';
    raise exception 'TEST: 501 Zeilen auf einmal überschrieben';
  exception when insufficient_privilege then if sqlerrm not like 'Schutz vor Massen%' then raise; end if; end;
  if exists (select 1 from nachricht where gelesen_am is not null and autor = 'Test074') then raise exception 'TEST: teilweise geändert'; end if;
  update nachricht set gelesen_am = now() where text in ('Nachricht 1', 'Nachricht 2');
  if (select count(*) from nachricht where gelesen_am is not null and autor = 'Test074') <> 2 then raise exception 'TEST: normales Ändern gestört'; end if;
  update termin_leistung set aktiv = not aktiv where id = (select id from termin_leistung limit 1);
end $$;
reset role;
do $$ declare t text; begin
  select string_agg(relname, ', ') into t from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'mitarbeiter_zugang'
    and not exists (select 1 from pg_trigger where tgrelid = c.oid and tgname = 'massenaenderung');
  if t is not null then raise exception 'TEST: ohne Bremse: %', t; end if;
  if not exists (select 1 from audit_log where tabelle = 'termin_leistung' and aktion = 'UPDATE' and benutzer = 'chef074@example.org') then raise exception 'TEST: Protokoll fehlt'; end if;
end $$;
rollback;
