-- 101: Fahrzeugschein; keine bleibenden Testdaten
begin;
insert into kunde (id, nachname) values ('00000000-0000-0000-0101-000000000001', 'Test101');
insert into fahrzeug (id, kunde_id, kennzeichen) values ('00000000-0000-0000-0101-000000000002', '00000000-0000-0000-0101-000000000001', 'RO-T 101');
insert into auth.users (id, email) values ('00000000-0000-0000-0101-0000000000b1', 'max101@example.org'), ('00000000-0000-0000-0101-0000000000f1', 'fremd101@example.org') on conflict do nothing;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0101-0000000000b1', 'max101@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0101-0000000000f1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0101-0000000000b1","email":"max101@example.org","role":"authenticated"}', true); set local role authenticated;
do $$
begin
  insert into fahrzeugschein (id, daten) values ('00000000-0000-0000-0101-000000000002', '{"P.1": "1395", "16": "GEHEIM101"}');
  begin update fahrzeugschein set daten = '[]'; raise exception 'TEST: kein Objekt'; exception when check_violation then null; end;
  begin update fahrzeugschein set daten = jsonb_build_object('22', repeat('x', 8001)); raise exception 'TEST: zu lang'; exception when check_violation then null; end;
  begin delete from fahrzeugschein; raise exception 'TEST: gelöscht'; exception when insufficient_privilege then null; end;
  update fahrzeugschein set daten = daten || '{"F.1": "1780"}';
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0101-0000000000f1","email":"fremd101@example.org","role":"authenticated"}', true); set local role authenticated;
do $$ begin
  if exists (select 1 from fahrzeugschein) then raise exception 'TEST: fremdes Konto liest'; end if;
  begin insert into fahrzeugschein (id) values ('00000000-0000-0000-0101-000000000002'); raise exception 'TEST: fremdes Konto schreibt'; exception when insufficient_privilege then null; end;
end $$;
reset role; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform 1 from fahrzeugschein; raise exception 'TEST: ohne Anmeldung lesbar'; exception when insufficient_privilege then null; end $$;
reset role;
-- Anonymisieren nimmt den Schein mit, auch aus dem Protokoll
do $$ begin
  if (select count(*) from audit_log where tabelle = 'fahrzeugschein' and datensatz_id = '00000000-0000-0000-0101-000000000002') <> 2 then raise exception 'TEST: Protokoll unvollständig'; end if;
  perform werkstatt_intern.trigger_schalten(false);   -- wie kunde_anonymisieren
  perform werkstatt_intern.kunde_leeren('00000000-0000-0000-0101-000000000001');
  perform werkstatt_intern.trigger_schalten(true);
  if exists (select 1 from fahrzeugschein where id = '00000000-0000-0000-0101-000000000002') then raise exception 'TEST: Schein noch da'; end if;
  if exists (select 1 from audit_log where tabelle = 'fahrzeugschein' and (coalesce(alt, '{}')::text || coalesce(neu, '{}')::text) like '%GEHEIM101%') then raise exception 'TEST: steht noch im Protokoll'; end if;
end $$;
-- Die Ergänzungen aus 071, 077 und 085 sind noch da
do $$
declare w text; l text := (select prosrc from pg_proc where oid = 'werkstatt_intern.kunde_leeren(uuid)'::regprocedure); a text := (select prosrc from pg_proc where oid = 'public.kunde_auskunft(uuid)'::regprocedure);
begin
  foreach w in array array['kunde_zusatz_leeren', 'kunde_rest_leeren', 'delete from fahrzeugschein'] loop if strpos(l, w) = 0 then raise exception 'TEST: kunde_leeren ohne %', w; end if; end loop;
  foreach w in array array['tickets', 'durchsichten', 'widerrufe', 'fahrzeugscheine'] loop if strpos(a, '''' || w || '''') = 0 then raise exception 'TEST: Auskunft ohne %', w; end if; end loop;
end $$;
rollback;
