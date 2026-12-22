-- 089: jede API-Rolle kommt durch die Vorprüfung von PostgREST; keine bleibenden Testdaten
begin;
do $$ declare r text; f text;
begin
  select split_part(c, '=', 2) into f from pg_roles, unnest(rolconfig) c where rolname = 'authenticator' and c like 'pgrst.db_pre_request=%';
  if f is null then raise exception 'TEST: keine Vorprüfung eingerichtet'; end if;
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not has_schema_privilege(r, split_part(f, '.', 1), 'usage') or not has_function_privilege(r, f || '()', 'execute') then raise exception 'TEST: % darf % nicht aufrufen', r, f; end if;
  end loop;
  -- mehr interne Funktionen bekommt der Server-Zugang nicht
  if (select count(*) from pg_proc p where p.pronamespace = 'werkstatt_intern'::regnamespace and has_function_privilege('service_role', p.oid, 'execute')) <> 1 then raise exception 'TEST: zu viele interne Rechte'; end if;
end $$;

-- Was die Edge Functions mit dem Service-Schlüssel tun, jeweils nach der Vorprüfung
set local role service_role;
set local request.path = '/rpc/sicherung_nacht';
do $$ declare b uuid;
begin
  perform werkstatt_intern.zugang_pruefen();
  if (public.sicherung_nacht('holen', '{"extern":false}') ->> 'id') is null then raise exception 'TEST: Sicherung beginnt nicht'; end if;
  insert into posteingang (dateiname, inhalt_base64, sha256, groesse) values ('089.pdf', 'JVBERi0=', repeat('0', 61) || '089', 5) returning id into b;
  update posteingang set status = status where id = b;
  perform beleg_einlesen(b, '{"art":"lieferschein","nummer":"LS089","positionen":[{"artikelnr":"X089","bezeichnung":"Filter","menge":1,"ek_netto":5}]}');
  if not exists (select 1 from posteingang where id = b) then raise exception 'TEST: Posteingang'; end if;
  perform id from push_abo where aktiv;
  update push_abo set aktiv = false where id = gen_random_uuid();
  perform bestaetigung_holen('widerruf', gen_random_uuid());
end $$;
reset role;
rollback;
