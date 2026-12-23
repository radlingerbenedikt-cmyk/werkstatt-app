-- 093: Push nur an freigeschaltete Konten; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0093-0000000000b1', 'a93@example.org'), ('00000000-0000-0000-0093-0000000000b2', 'b93@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0093-0000000000b1', 'a93@example.org', 'mitarbeiter'), ('00000000-0000-0000-0093-0000000000b2', 'b93@example.org', 'mitarbeiter') on conflict do nothing;
create function pg_temp.an() returns text language sql as $$ select coalesce(string_agg(right(endpoint, 1), '' order by endpoint), '') from push_empfaenger() where endpoint like 'https://fcm.googleapis.com/t93-%' $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0093-0000000000b1","email":"a93@example.org","role":"authenticated"}', true);
set local role authenticated;
-- Konto und Benutzer lassen sich nicht vortäuschen
insert into push_abo (endpoint, p256dh, auth, benutzer, konto) values ('https://fcm.googleapis.com/t93-1', 'x', 'y', 'b93@example.org', '00000000-0000-0000-0093-0000000000b2'), ('https://fcm.googleapis.com/t93-2', 'x', 'y', default, null);
do $$ begin
  if (select count(*) from push_abo where endpoint like '%t93-%' and konto = '00000000-0000-0000-0093-0000000000b1' and benutzer = 'a93@example.org') <> 2 then raise exception 'TEST: Konto vorgetäuscht'; end if;
  begin perform * from push_empfaenger(); raise exception 'TEST: Empfängerliste für Mitarbeiter lesbar'; exception when insufficient_privilege then null; end;
end $$;
-- Handy 2 wird von Konto B übernommen
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0093-0000000000b2","email":"b93@example.org","role":"authenticated"}', true);
update push_abo set aktiv = true where endpoint like '%t93-2';
reset role;

do $$ begin
  if pg_temp.an() <> '12' then raise exception 'TEST: Empfänger falsch: %', pg_temp.an(); end if;
  update sicherheit set notsperre = true where id = 1;
  if pg_temp.an() <> '' then raise exception 'TEST: Push während der Notsperre'; end if;
  update sicherheit set notsperre = false where id = 1;
  -- A gesperrt: nur noch Handy 2 (gehört jetzt B)
  delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0093-0000000000b1';
  if pg_temp.an() <> '2' or (select aktiv from push_abo where endpoint like '%t93-1') then raise exception 'TEST: gesperrtes Konto bekommt Push: %', pg_temp.an(); end if;
  -- wieder freigeschaltet: erst nach neuer Anmeldung des Geräts
  insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0093-0000000000b1', 'a93@example.org', 'mitarbeiter');
  if pg_temp.an() <> '2' then raise exception 'TEST: altes Gerät wieder aktiv'; end if;
  -- B auf allen Geräten abgemeldet
  update mitarbeiter_zugang set sitzung_ab = now() where user_id = '00000000-0000-0000-0093-0000000000b2';
  if pg_temp.an() <> '' then raise exception 'TEST: abgemeldetes Gerät bekommt Push'; end if;
  -- Konto ganz gelöscht
  update push_abo set aktiv = true where endpoint like '%t93-2';
  if pg_temp.an() <> '2' then raise exception 'TEST: Gerät nicht wieder aktiv'; end if;
  delete from auth.users where id = '00000000-0000-0000-0093-0000000000b2';
  if pg_temp.an() <> '' then raise exception 'TEST: gelöschtes Konto bekommt Push'; end if;
end $$;
rollback;
