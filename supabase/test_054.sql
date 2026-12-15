-- Migration 054: Zugang nur für freigeschaltete Mitarbeiter
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'chef@example.org'),
  ('00000000-0000-0000-0000-0000000000b2', 'fremd@example.org');
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0000-0000000000a1', 'chef@example.org') on conflict do nothing;
insert into kunde (typ, nachname) values ('privat', 'Geheim 054');

-- Abdeckung: jede Tabelle hat die einschränkende Regel, die Vorprüfung ist eingerichtet
do $$
declare fehlt text;
begin
  select string_agg(c.relname, ', ') into fehlt from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'mitarbeiter_zugang'
     and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'nur_mitarbeiter' and not p.polpermissive);
  if fehlt is not null then
    raise exception 'TEST: Tabellen ohne Regel nur_mitarbeiter (neue Migration muss werkstatt_intern.nur_mitarbeiter_absichern() aufrufen): %', fehlt;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator'
                  and array_to_string(rolconfig, ',') like '%pgrst.db_pre_request=werkstatt_intern.zugang_pruefen%') then
    raise exception 'TEST: Vorprüfung nicht eingerichtet';
  end if;
  if has_table_privilege('authenticated', 'public.mitarbeiter_zugang', 'SELECT')
     or has_table_privilege('anon', 'public.mitarbeiter_zugang', 'SELECT') then
    raise exception 'TEST: Liste direkt lesbar';
  end if;
end $$;

-- 1) Fremdes, nicht freigeschaltetes Konto
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  begin perform werkstatt_intern.zugang_pruefen(); raise exception 'TEST: Vorprüfung lässt fremdes Konto durch';
  exception when insufficient_privilege then if sqlerrm <> 'Konto nicht freigeschaltet' then raise; end if; end;
  if (select count(*) from kunde) <> 0 then raise exception 'TEST: fremdes Konto sieht Kunden'; end if;
  begin insert into kunde (typ, nachname) values ('privat', 'Eindringling'); raise exception 'TEST: fremdes Konto legt Kunden an';
  exception when insufficient_privilege then null; end;
  if (public.zugang_ich()->>'freigeschaltet')::boolean then raise exception 'TEST: zugang_ich meldet freigeschaltet'; end if;
  begin perform public.zugang_setzen('00000000-0000-0000-0000-0000000000b2', true); raise exception 'TEST: Selbstfreischaltung möglich';
  exception when insufficient_privilege then null; end;
  begin perform public.zugang_liste(); raise exception 'TEST: fremdes Konto sieht Kontenliste';
  exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('belege', 'rechnungen/x.pdf'); raise exception 'TEST: fremdes Konto lädt Beleg hoch';
  exception when insufficient_privilege then null; end;
end $$;
-- Eigener Status ist für das fremde Konto per API erreichbar
select set_config('request.path', '/rpc/zugang_ich', true);
do $$ begin perform werkstatt_intern.zugang_pruefen(); end $$;
select set_config('request.path', '/rpc/zugang_ich_nicht', true);
do $$ begin
  begin perform werkstatt_intern.zugang_pruefen(); raise exception 'TEST: ähnlicher Pfad durchgelassen';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.path', '', true);
reset role;

-- 2) anon wird von der Vorprüfung nicht blockiert (öffentliche Seiten)
set local role anon;
do $$ begin perform werkstatt_intern.zugang_pruefen(); end $$;
reset role;

-- 3) Freigeschaltetes Konto
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare l jsonb;
begin
  perform werkstatt_intern.zugang_pruefen();
  if (select count(*) from kunde where nachname = 'Geheim 054') <> 1 then raise exception 'TEST: Mitarbeiter sieht Kunden nicht'; end if;
  l := public.zugang_liste();
  if not (l->>'vorpruefung_aktiv')::boolean then raise exception 'TEST: Vorprüfung nicht gemeldet'; end if;
  if jsonb_array_length(l->'konten') <> 2 then raise exception 'TEST: Kontenliste unvollständig: %', l; end if;
  if (l->'konten'->0->>'email') <> 'fremd@example.org' then raise exception 'TEST: Wartende nicht zuerst'; end if;
  begin perform public.zugang_setzen('00000000-0000-0000-0000-0000000000a1', false); raise exception 'TEST: eigenes Konto gesperrt';
  exception when raise_exception then if sqlerrm not like 'Das eigene Konto%' then raise; end if; end;
  perform public.zugang_setzen('00000000-0000-0000-0000-0000000000b2', true);
end $$;
reset role;

-- 4) Nach Freischaltung darf das zweite Konto arbeiten, nach Sperre nicht mehr
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  perform werkstatt_intern.zugang_pruefen();
  if (select count(*) from kunde where nachname = 'Geheim 054') <> 1 then raise exception 'TEST: freigeschaltetes Konto sieht nichts'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select public.zugang_setzen('00000000-0000-0000-0000-0000000000b2', false);
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from kunde) <> 0 then raise exception 'TEST: gesperrtes Konto sieht weiter Kunden'; end if;
end $$;
reset role;

-- 5) Neuinstallation: erstes Konto automatisch, weitere nicht
delete from mitarbeiter_zugang;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'erster@example.org');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d4', 'zweiter@example.org');
do $$ begin
  if not exists (select 1 from mitarbeiter_zugang where user_id = '00000000-0000-0000-0000-0000000000c3') then raise exception 'TEST: erstes Konto nicht freigeschaltet'; end if;
  if exists (select 1 from mitarbeiter_zugang where user_id = '00000000-0000-0000-0000-0000000000d4') then raise exception 'TEST: zweites Konto automatisch freigeschaltet'; end if;
end $$;
rollback;
