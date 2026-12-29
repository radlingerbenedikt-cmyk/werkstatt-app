-- 075: Kundenlinks laufen ab; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000075a1', 'helfer075@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000075a1', 'helfer075@example.org', 'mitarbeiter');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname, portal_token) values
  ('00000000-0000-0000-0075-000000000001', 'privat', 'Gueltig075', '00000000-0000-0000-0075-0000000000a1'),
  ('00000000-0000-0000-0075-000000000002', 'privat', 'Abgelaufen075', '00000000-0000-0000-0075-0000000000a2'),
  ('00000000-0000-0000-0075-000000000003', 'privat', 'Ohne075', null);
do $$ begin
  if (select portal_bis from kunde where nachname = 'Gueltig075') is distinct from now() + interval '12 months' then raise exception 'TEST: neuer Link ohne 12 Monate'; end if;
  if (select portal_bis from kunde where nachname = 'Ohne075') is not null then raise exception 'TEST: Ablauf ohne Link'; end if;
end $$;
-- Ablauf vorspulen: am Auslöser vorbei
-- Seit 118 öffnet nur eine Sitzung das Portal: hier steht der Link selbst als Kennung einer Sitzung
insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, id, h, now() + interval '1 day' from (select id, werkstatt_intern.portal_pruefwert(portal_token) h from kunde where portal_token is not null) x on conflict do nothing;
alter table kunde disable trigger portal_ablauf;
update kunde set portal_bis = now() - interval '1 minute' where nachname = 'Abgelaufen075';
update kunde set portal_bis = now() + interval '2 months' where nachname = 'Gueltig075';
alter table kunde enable trigger portal_ablauf;

-- 1) Öffentlich: gültig geht, abgelaufen nicht
set local role anon;
do $$ begin
  if portal_lesen('00000000-0000-0000-0075-0000000000a1') is null then raise exception 'TEST: gültiger Link gesperrt'; end if;
  if portal_lesen('00000000-0000-0000-0075-0000000000a2') is not null then raise exception 'TEST: abgelaufener Link offen'; end if;
  if not portal_schreiben('00000000-0000-0000-0075-0000000000a1', 'Hallo') then raise exception 'TEST: Schreiben gestört'; end if;
  begin perform portal_schreiben('00000000-0000-0000-0075-0000000000a2', 'Hallo'); raise exception 'TEST: Schreiben über abgelaufenen Link';
  exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  perform portal_erinnerungen('00000000-0000-0000-0075-0000000000a2', false);
end $$;
reset role;
do $$ declare t text; begin
  if not (select erinnerung_ok from kunde where nachname = 'Abgelaufen075') then raise exception 'TEST: Änderung über abgelaufenen Link'; end if;
  select string_agg(proname, ', ') into t from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'p_token'
    and prosrc ~ 'portal_token' and prosrc !~ 'portal_token = p_token and (k\.)?portal_bis > now\(\)';
  if t is not null then raise exception 'TEST: ohne Ablaufprüfung: %', t; end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'portal_bis > now\(\)') < 13 then raise exception 'TEST: zu wenige Funktionen'; end if;
  if exists (select 1 from pg_class where relname in ('v_erinnerungen', 'v_bewertung_offen') and coalesce(array_to_string(reloptions, ','), '') not like '%security_invoker=true%') then raise exception 'TEST: Ansicht ohne Rechteprüfung'; end if;
end $$;

-- 2) Mitarbeiter: verlängern höchstens 12 Monate, Abgelaufenes nicht wiederbeleben
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000075a1","email":"helfer075@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin
  update kunde set portal_bis = now() + interval '50 years' where nachname = 'Gueltig075';
  if (select portal_bis from kunde where nachname = 'Gueltig075') > now() + interval '12 months' then raise exception 'TEST: länger als 12 Monate'; end if;
  begin update kunde set portal_bis = now() + interval '1 month' where nachname = 'Abgelaufen075'; raise exception 'TEST: wiederbelebt';
  exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  perform count(*) from v_erinnerungen where portal_bis is null;
end $$;
reset role;

-- 3) Neuer Auftrag: gültiger Link wird verlängert, abgelaufener entfernt
alter table kunde disable trigger portal_ablauf;
update kunde set portal_bis = now() + interval '2 months' where nachname = 'Gueltig075';
alter table kunde enable trigger portal_ablauf;
set local role authenticated;
insert into auftrag (kunde_id) values ('00000000-0000-0000-0075-000000000001'), ('00000000-0000-0000-0075-000000000002'), ('00000000-0000-0000-0075-000000000003');
do $$ begin
  if (select portal_bis from kunde where nachname = 'Gueltig075') is distinct from now() + interval '12 months' then raise exception 'TEST: Auftrag verlängert nicht'; end if;
  if (select portal_token from kunde where nachname = 'Abgelaufen075') is not null then raise exception 'TEST: abgelaufener Link bleibt'; end if;
  if exists (select 1 from kunde where nachname = 'Ohne075' and (portal_token is not null or portal_bis is not null)) then raise exception 'TEST: Link aus dem Nichts'; end if;
  update kunde set portal_token = '00000000-0000-0000-0075-0000000000b2' where nachname = 'Abgelaufen075';
  if (select portal_bis from kunde where nachname = 'Abgelaufen075') is distinct from now() + interval '12 months' then raise exception 'TEST: neuer Link nach Ablauf'; end if;
  update kunde set portal_token = null where nachname = 'Abgelaufen075';
  if (select portal_bis from kunde where nachname = 'Abgelaufen075') is not null then raise exception 'TEST: Widerruf lässt Ablauf stehen'; end if;
end $$;
reset role;
rollback;
