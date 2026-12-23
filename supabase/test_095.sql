-- 095: App-Fehler melden; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0095-0000000000c1', 'chef95@example.org'), ('00000000-0000-0000-0095-0000000000b1', 'mit95@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0095-0000000000c1', 'chef95@example.org', 'chef'), ('00000000-0000-0000-0095-0000000000b1', 'mit95@example.org', 'mitarbeiter') on conflict (user_id) do nothing;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0095-0000000000b1","email":"mit95@example.org","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  for i in 1..3 loop perform fehler_melden('/kunden/00000000-0000-0000-0095-0000000000c1?s=Huber · index.js:1:234567',
    'Fehler bei „Max Huber“ max@huber.de RO-AB 1234 WVWZZZ1KZ6W000001 +49 8051 12345 Key (name)=(Huber) reading ''foo''', '2026-12-23', 'iPhone'); end loop;
  if exists (select 1 from fehler_liste()) then raise exception 'TEST: Mitarbeiter liest Fehlerliste'; end if;
  begin perform fehler_erledigt('x'); raise exception 'TEST: Mitarbeiter hakt ab'; exception when insufficient_privilege then null; end;
  begin perform 1 from werkstatt_intern.app_fehler; raise exception 'TEST: Tabelle direkt lesbar'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0095-0000000000c1","email":"chef95@example.org","role":"authenticated"}', true);
do $$ declare r record; begin
  select * into strict r from fehler_liste() where ort like '/kunden/%';
  if r.anzahl <> 3 then raise exception 'TEST: nicht gezählt: %', r.anzahl; end if;
  if r.ort <> '/kunden/:id · index.js:1:234567' then raise exception 'TEST: Ort: %', r.ort; end if;
  if r.meldung ~* 'huber|max|RO-AB|WVW|8051|1234' or r.meldung not like '%reading ''foo''%' then raise exception 'TEST: Personendaten: %', r.meldung; end if;
  perform fehler_erledigt(r.id);
  if exists (select 1 from fehler_liste() where id = r.id) then raise exception 'TEST: nicht abgehakt'; end if;
  for i in 1..320 loop perform fehler_melden('/x', 'Fehler ' || chr(64 + i % 26 + 1) || repeat('y', i)); end loop;
end $$;
reset role;
do $$ begin
  if (select count(*) from werkstatt_intern.app_fehler) > 300 then raise exception 'TEST: Tabelle läuft voll'; end if;
  update werkstatt_intern.app_fehler set zuletzt = now() - interval '91 days';
end $$;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin begin perform fehler_melden('/', 'x'); raise exception 'TEST: ohne Anmeldung möglich'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
