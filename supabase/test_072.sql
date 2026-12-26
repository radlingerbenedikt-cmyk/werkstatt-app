-- 072: Löschrechte, Kontoalarm, Tickets; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000072a1', 'chef072@example.org'), ('00000000-0000-0000-0000-0000000072c3', 'fremd072@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000072a1', 'chef072@example.org', 'chef');
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0072-000000000001', 'privat', 'Eins'), ('00000000-0000-0000-0072-000000000002', 'privat', 'Zwei');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0072-0000000000a1', '00000000-0000-0000-0072-000000000001');
delete from sicherheitsereignis; delete from meldung;

-- Genau diese Tabellen haben in der App einen Löschknopf. Neue Tabellen müssen hier bewusst dazu.
do $$ declare l text; begin
  select string_agg(relname, ',' order by relname) into l from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and has_table_privilege('authenticated', oid, 'DELETE');
  if l <> 'auftrag_foto,auftrag_zeit,auftragsposition,bestellposition,betriebsruhe,dokument,inventur_position,paket,paket_position,rechnung,rechnungsposition,wareneingang,wareneingang_position,werkstatt_mitarbeiter' then raise exception 'TEST: Löschrechte auf %', l; end if;
  if has_table_privilege('authenticated', 'public.zahlung', 'UPDATE') then raise exception 'TEST: Zahlungen änderbar'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000072a1","email":"chef072@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ declare t ticket; p uuid; begin
  begin delete from kunde where id = '00000000-0000-0000-0072-000000000002'; raise exception 'TEST: Kunde löschbar'; exception when insufficient_privilege then null; end;
  begin delete from auftrag; raise exception 'TEST: Aufträge löschbar'; exception when insufficient_privilege then null; end;
  insert into paket (name) values ('T072') returning id into p;
  delete from paket where id = p;
  insert into paket (name) select 'M072 ' || i from generate_series(1, 101) i;
  begin delete from paket where name like 'M072%'; raise exception 'TEST: 101 auf einmal gelöscht'; exception when insufficient_privilege then if sqlerrm not like 'Schutz vor Massen%' then raise; end if; end;
  insert into ticket (titel, auftrag_id, kunde_id) values ('T', '00000000-0000-0000-0072-0000000000a1', '00000000-0000-0000-0072-000000000002') returning * into t;
  if t.kunde_id <> '00000000-0000-0000-0072-000000000001' then raise exception 'TEST: Ticket beim falschen Kunden'; end if;
end $$;
reset role;

-- Kontoalarm
alter table auth.users add column if not exists encrypted_password text;
update auth.users set last_sign_in_at = now();
do $$ begin if exists (select 1 from sicherheitsereignis) then raise exception 'TEST: Alarm bei normaler Anmeldung'; end if; end $$;
update auth.users set encrypted_password = 'neu';
update auth.users set email = 'neu072@example.org' where id = '00000000-0000-0000-0000-0000000072a1';
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-0000000072a1', 'unverified');
update auth.mfa_factors set status = 'verified' where user_id = '00000000-0000-0000-0000-0000000072a1';
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-0000000072a1';
do $$ declare l text; begin
  select string_agg(text, '; ' order by id) into l from sicherheitsereignis;
  if l is distinct from 'Passwort geändert: chef072@example.org; E-Mail eines Kontos geändert: chef072@example.org → neu072@example.org; Zweiter Faktor eingerichtet: neu072@example.org; Zweiter Faktor entfernt: neu072@example.org' then raise exception 'TEST: Alarm %', l; end if;
  if (select count(*) from meldung where art = 'sicherheit') <> 4 or exists (select 1 from meldung where text like '%@%') then raise exception 'TEST: Meldungen'; end if;
  if (select email from mitarbeiter_zugang) <> 'neu072@example.org' then raise exception 'TEST: E-Mail nicht übernommen'; end if;
end $$;
-- Ein Fehler im Alarm darf den Passwortwechsel nicht verhindern
alter table sicherheitsereignis rename to sicherheitsereignis_weg;
update auth.users set encrypted_password = 'neu2';
do $$ begin if exists (select 1 from auth.users where encrypted_password is distinct from 'neu2') then raise exception 'TEST: Passwortwechsel blockiert'; end if; end $$;
rollback;
