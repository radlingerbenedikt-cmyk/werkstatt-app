-- 073: Notsperre und Zugangszeiten; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000073a1', 'chef073@example.org'), ('00000000-0000-0000-0000-0000000073b2', 'helfer073@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000073a1', 'chef073@example.org', 'chef'), ('00000000-0000-0000-0000-0000000073b2', 'helfer073@example.org', 'mitarbeiter');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (typ, nachname) values ('privat', 'Test073');
update sicherheit set notsperre = false, zeit_von = null, zeit_bis = null, zwei_faktor_pflicht = false;
create temp table wer (chef text, helfer text);
insert into wer values ('{"sub":"00000000-0000-0000-0000-0000000073a1","email":"chef073@example.org","role":"authenticated","aal":"aal1"}', '{"sub":"00000000-0000-0000-0000-0000000073b2","email":"helfer073@example.org","role":"authenticated","aal":"aal1"}');
grant select on wer to authenticated;

-- 1) Mitarbeiter arbeitet normal, darf aber nichts davon einstellen
select set_config('request.jwt.claims', helfer, true) from wer;
set local role authenticated;
do $$ begin
  if (select count(*) from kunde where nachname = 'Test073') <> 1 then raise exception 'TEST: normaler Zugang gestört'; end if;
  begin perform zugang_notsperre(true); raise exception 'TEST: Mitarbeiter schaltet Notsperre'; exception when insufficient_privilege then null; end;
  begin perform zugang_notsperre(false); raise exception 'TEST: Mitarbeiter schaltet Notsperre'; exception when insufficient_privilege then null; end;
  begin perform zugang_zeiten(null, null, null); raise exception 'TEST: Mitarbeiter ändert Zeiten'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2) Zugangszeiten: deutsche Zeit, Ende gehört nicht mehr dazu
update sicherheit set zeit_von = '07:00', zeit_bis = '18:00', zeit_tage = '{1,2,3,4,5}';
do $$ declare f record; begin
  for f in select * from (values ('2026-12-22 07:00+01', true), ('2026-12-22 06:59+01', false), ('2026-12-22 17:59+01', true), ('2026-12-22 18:00+01', false), ('2026-12-26 10:00+01', false), ('2026-07-01 05:30+00', true), ('2026-07-01 04:30+00', false)) x(t, soll) loop
    if werkstatt_intern.zeit_erlaubt(f.t::timestamptz) is distinct from f.soll then raise exception 'TEST: Zeit %', f.t; end if;
  end loop;
end $$;
-- Fenster, in dem jetzt sicher nicht gearbeitet wird: nur der morgige Wochentag
update sicherheit set zeit_tage = array[extract(isodow from (now() at time zone 'Europe/Berlin') + interval '1 day')::int];
set local role authenticated;
do $$ begin
  if zugang_ich() ->> 'sperre' is distinct from 'zeit' or (zugang_ich() ->> 'freigeschaltet')::boolean then raise exception 'TEST: außerhalb der Zeit %', zugang_ich(); end if;
  if exists (select 1 from kunde) then raise exception 'TEST: Daten außerhalb der Zeit lesbar'; end if;
  begin perform werkstatt_intern.zugang_pruefen(); raise exception 'TEST: Vorprüfung außerhalb der Zeit'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', chef, true) from wer;
do $$ begin
  if (select count(*) from kunde where nachname = 'Test073') <> 1 then raise exception 'TEST: Chef ausgesperrt'; end if;
  begin perform zugang_zeiten('18:00', '07:00', '{1}'); raise exception 'TEST: Ende vor Beginn'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform zugang_zeiten('07:00', '18:00', '{}'); raise exception 'TEST: kein Tag'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if zugang_zeiten('07:00', '18:00', '{1,6}') ->> 'zeit_bis' <> '18:00' then raise exception 'TEST: Zeiten speichern'; end if;
  if zugang_zeiten(null, null, null) ->> 'zeit_von' is not null then raise exception 'TEST: Zeiten aufheben'; end if;
end $$;

-- 3) Notsperre
do $$ begin
  if not (zugang_notsperre(true) ->> 'notsperre')::boolean then raise exception 'TEST: Notsperre an'; end if;
  if not (zugang_ich() ->> 'notsperre')::boolean then raise exception 'TEST: Chef sieht Notsperre nicht'; end if;
  if not ist_chef() then raise exception 'TEST: Chef in der Notsperre ausgesperrt'; end if;
end $$;
reset role;
do $$ begin if (select sitzung_ab from mitarbeiter_zugang where rolle = 'mitarbeiter') is null then raise exception 'TEST: Anmeldungen nicht beendet'; end if; end $$;
update mitarbeiter_zugang set sitzung_ab = null;   -- auch eine neue Anmeldung hilft nicht
select set_config('request.jwt.claims', helfer, true) from wer;
set local role authenticated;
do $$ begin
  if zugang_ich() ->> 'sperre' is distinct from 'notsperre' or (zugang_ich() ->> 'notsperre')::boolean then raise exception 'TEST: Mitarbeiter in der Notsperre %', zugang_ich(); end if;
  if exists (select 1 from kunde) then raise exception 'TEST: Daten in der Notsperre lesbar'; end if;
end $$;
reset role;
-- Kundenlinks zu, gesetzliche Seiten offen
set local role anon;
do $$ declare p text; begin
  foreach p in array array['/rpc/portal_lesen', '/rpc/termin_buchen', '/kunde', '/rpc/x_impressum_angaben_y', ''] loop
    perform set_config('request.path', p, true);
    begin perform werkstatt_intern.zugang_pruefen(); raise exception 'TEST: offen in der Notsperre: %', p; exception when raise_exception then if sqlerrm not like 'Diese Seite ist%' then raise; end if; end;
  end loop;
  foreach p in array array['/rpc/impressum_angaben', '/rpc/datenschutz_angaben', '/rpc/widerruf_erklaeren'] loop
    perform set_config('request.path', p, true); perform werkstatt_intern.zugang_pruefen();
  end loop;
end $$;
reset role;
select set_config('request.path', '', true);
select set_config('request.jwt.claims', chef, true) from wer;
set local role authenticated;
do $$ begin perform zugang_notsperre(false); end $$;
reset role;
set local role anon;
do $$ begin perform set_config('request.path', '/rpc/portal_lesen', true); perform werkstatt_intern.zugang_pruefen(); end $$;
reset role;
select set_config('request.path', '', true);
do $$ begin
  if (select count(*) from sicherheitsereignis where art = 'notsperre' and wichtig) < 2 then raise exception 'TEST: Protokoll'; end if;
end $$;
-- Ohne Chef-Konto sperrt nichts, sonst käme niemand mehr hinein
update mitarbeiter_zugang set rolle = 'mitarbeiter'; update sicherheit set notsperre = true;
set local role authenticated;
do $$ begin if not ist_mitarbeiter() then raise exception 'TEST: alle ausgesperrt'; end if; end $$;
reset role;
rollback;
