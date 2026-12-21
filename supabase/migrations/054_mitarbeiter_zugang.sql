-- =====================================================================
--  054: Zugang nur für freigeschaltete Mitarbeiter
--
--  Bisher durfte JEDES angemeldete Supabase-Konto alles. Geschützt war das
--  nur durch die abgeschaltete Selbstregistrierung. Ist sie versehentlich an
--  (oder wird ein Konto versehentlich angelegt), hätte dieses Konto vollen
--  Zugriff auf Kunden, Rechnungen und Bankdaten gehabt.
--
--  Jetzt gilt zusätzlich eine Liste freigeschalteter Konten (mitarbeiter_zugang):
--   1. Vor JEDER API-Anfrage prüft werkstatt_intern.zugang_pruefen() die Liste
--      (PostgREST „db_pre_request“). Das deckt Tabellen, Ansichten und alle
--      Funktionen ab – auch die mit Eigentümerrechten, die RLS umgehen.
--   2. Zweites Schloss: einschränkende RLS-Regel „nur_mitarbeiter“ auf allen
--      Tabellen (wirkt z. B. auch für Live-Updates/Realtime).
--   3. Dateispeicher (belege, sicherung) nur für freigeschaltete Konten.
--
--  Übergang: Alle bereits vorhandenen Konten werden automatisch freigeschaltet.
--  Bei einer Neuinstallation wird das ERSTE angelegte Konto automatisch
--  freigeschaltet. Jedes weitere schaltet ein Mitarbeiter in der App frei
--  (Einstellungen → Zugänge).
--
--  Notfall (alle ausgesperrt), im SQL-Editor:
--    insert into mitarbeiter_zugang (user_id, email) select id, email from auth.users where email = '<deine Adresse>';
--
--  In der Browser-Demo (ohne Supabase-Rollen/Auth) wird nur die Tabelle angelegt.
--  Mehrfach ausführbar.
-- =====================================================================

create table if not exists mitarbeiter_zugang (
  user_id           uuid primary key,
  email             text,
  freigeschaltet_am timestamptz not null default now(),
  freigeschaltet_von uuid
);
alter table mitarbeiter_zugang enable row level security;
-- Keine Policies: Zugriff nur über die Funktionen unten
revoke all on mitarbeiter_zugang from public;

create schema if not exists werkstatt_intern;

-- Ist das angemeldete Konto freigeschaltet?
create or replace function public.ist_mitarbeiter() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if to_regprocedure('auth.uid()') is null then return false; end if;
  execute 'select auth.uid()' into u;
  return u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u);
end $$;

-- Läuft vor jeder API-Anfrage (PostgREST db_pre_request)
create or replace function werkstatt_intern.zugang_pruefen() returns void
language plpgsql stable set search_path = public, pg_temp as $$
begin
  if current_user <> 'authenticated' then return; end if;              -- anon hat eigene Freigaben (050), service_role darf alles
  if coalesce(current_setting('request.path', true), '') like '%/rpc/zugang_ich' then return; end if;
  if not public.ist_mitarbeiter() then
    raise exception using errcode = '42501',
      message = 'Konto nicht freigeschaltet',
      hint = 'Ein Mitarbeiter kann das Konto unter Einstellungen → Zugänge freischalten.';
  end if;
end $$;

-- Eigener Status (auch für noch nicht freigeschaltete Konten erreichbar)
create or replace function public.zugang_ich() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return jsonb_build_object('freigeschaltet', public.ist_mitarbeiter());
end $$;

-- Alle Konten mit Status (nur für Mitarbeiter)
create or replace function public.zugang_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ich uuid; konten jsonb;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  execute $q$
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', u.id, 'email', u.email, 'angelegt', u.created_at, 'letzte_anmeldung', u.last_sign_in_at,
             'freigeschaltet', z.user_id is not null, 'freigeschaltet_am', z.freigeschaltet_am, 'ich', u.id = $1)
             order by (z.user_id is null) desc, u.created_at), '[]'::jsonb)
      from auth.users u left join mitarbeiter_zugang z on z.user_id = u.id
  $q$ into konten using ich;
  return jsonb_build_object(
    'konten', konten,
    'vorpruefung_aktiv', exists (select 1 from pg_roles where rolname = 'authenticator'
                                   and array_to_string(rolconfig, ',') like '%pgrst.db_pre_request=werkstatt_intern.zugang_pruefen%'));
end $$;

-- Konto freischalten oder sperren (nur für Mitarbeiter; sich selbst sperren geht nicht)
create or replace function public.zugang_setzen(p_user uuid, p_frei boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; mail text;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  execute 'select email from auth.users where id = $1' into mail using p_user;
  if mail is null and not exists (select 1 from mitarbeiter_zugang where user_id = p_user) then raise exception 'Konto nicht gefunden'; end if;
  if p_frei then
    insert into mitarbeiter_zugang (user_id, email, freigeschaltet_von) values (p_user, mail, ich)
    on conflict (user_id) do nothing;
  else
    if p_user = ich then raise exception 'Das eigene Konto kann nicht gesperrt werden.'; end if;
    delete from mitarbeiter_zugang where user_id = p_user;
  end if;
  return public.zugang_liste();
end $$;

revoke all on function public.ist_mitarbeiter(), public.zugang_ich(), public.zugang_liste(), public.zugang_setzen(uuid, boolean),
  werkstatt_intern.zugang_pruefen() from public;

-- Einschränkende Regel „nur_mitarbeiter“ auf alle Tabellen in public legen.
-- Spätere Migrationen mit neuen Tabellen rufen das am Ende erneut auf
-- (tests/datenbank.test.js prüft, dass keine Tabelle fehlt).
create or replace function werkstatt_intern.nur_mitarbeiter_absichern() returns int
language plpgsql set search_path = public, pg_temp as $$
declare t record; n int := 0;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return 0; end if;
  for t in select c.relname from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'mitarbeiter_zugang'
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    execute format('drop policy if exists nur_mitarbeiter on public.%I', t.relname);
    execute format('create policy nur_mitarbeiter on public.%I as restrictive for all to authenticated '
                   'using ((select public.ist_mitarbeiter())) with check ((select public.ist_mitarbeiter()))', t.relname);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function werkstatt_intern.nur_mitarbeiter_absichern() from public;

do $$
begin
  -- Ohne Supabase-Rollen (Browser-Demo) endet die Migration hier
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;

  grant usage on schema werkstatt_intern to anon, authenticated;
  grant execute on function werkstatt_intern.zugang_pruefen() to anon, authenticated;
  grant execute on function public.ist_mitarbeiter(), public.zugang_ich(), public.zugang_liste(), public.zugang_setzen(uuid, boolean) to authenticated;
  revoke all on mitarbeiter_zugang from anon, authenticated;

  -- Übergang: vorhandene Konten freischalten; erstes neues Konto automatisch freischalten
  if to_regclass('auth.users') is not null then
    insert into mitarbeiter_zugang (user_id, email) select id, email from auth.users
      where not exists (select 1 from mitarbeiter_zugang) on conflict (user_id) do nothing;   -- nur beim ersten Mal, sonst wären gesperrte Konten wieder frei

    create or replace function werkstatt_intern.erstes_konto_freischalten() returns trigger
    language plpgsql security definer set search_path = public, pg_temp as $f$
    begin
      if not exists (select 1 from public.mitarbeiter_zugang) then
        insert into public.mitarbeiter_zugang (user_id, email) values (new.id, new.email) on conflict do nothing;
      end if;
      return new;
    end $f$;
    revoke all on function werkstatt_intern.erstes_konto_freischalten() from public;
    drop trigger if exists werkstatt_erstes_konto on auth.users;
    create trigger werkstatt_erstes_konto after insert on auth.users
      for each row execute function werkstatt_intern.erstes_konto_freischalten();
  end if;

  -- Zweites Schloss: einschränkende RLS-Regel auf allen Tabellen
  perform werkstatt_intern.nur_mitarbeiter_absichern();

  -- Dateispeicher
  if to_regclass('storage.objects') is not null then
    drop policy if exists "belege_lesen" on storage.objects;
    create policy "belege_lesen" on storage.objects for select to authenticated
      using (bucket_id = 'belege' and (select public.ist_mitarbeiter()));
    drop policy if exists "belege_hochladen" on storage.objects;
    create policy "belege_hochladen" on storage.objects for insert to authenticated
      with check (bucket_id = 'belege' and (select public.ist_mitarbeiter())
        and split_part(name, '/', 1) in ('rechnungen', 'wareneingang')
        and name !~ '(^|/)\.\.?(/|$)' and length(name) <= 200);
    drop policy if exists sicherung_lesen on storage.objects;
    create policy sicherung_lesen on storage.objects for select to authenticated
      using (bucket_id = 'sicherung' and (select public.ist_mitarbeiter()));
  end if;

  -- Vorprüfung aktivieren (braucht Rechte auf die Rolle authenticator; in Supabase gegeben)
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    begin
      execute 'alter role authenticator set pgrst.db_pre_request = ''werkstatt_intern.zugang_pruefen''';
      perform pg_notify('pgrst', 'reload config');
    exception when insufficient_privilege then
      raise warning 'Vorprüfung konnte nicht aktiviert werden (fehlende Rechte). Die App zeigt einen Hinweis unter Einstellungen → Zugänge.';
    end;
  end if;
end $$;
