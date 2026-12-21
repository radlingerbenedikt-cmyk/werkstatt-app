-- =====================================================================
--  065: Weitere Schutzebenen
--  1. Zwei-Faktor (Code vom Handy): Hat ein Konto die zweite Stufe eingerichtet,
--     reicht das Passwort allein nicht mehr – durchgesetzt in der Datenbank
--     (Vorprüfung, Zeilenregeln, Dateispeicher, Edge Functions über zugang_ich).
--     Ein Chef kann sie für alle zur Pflicht machen.
--  2. Rolle „Chef“: Nur Chefs schalten Konten frei/sperren sie und ändern
--     Bankverbindung, Steuernummern und Firmenname. Bisher durfte das jedes Konto.
--     Alle Konten, die beim ersten Einspielen freigeschaltet sind, werden Chef;
--     später freigeschaltete sind Mitarbeiter. Gibt es keinen Chef (Notfall-
--     Freischaltung), gelten alle Freigeschalteten als Chef – niemand sperrt sich aus.
--  3. Massenschutz: Ein einzelner Befehl kann nicht mehr ganze Tabellen löschen
--     oder überschreiben (Löschen max. 100, Stammdaten ändern max. 500 Zeilen).
--  Handy verloren: Supabase → Authentication → Users → Konto → MFA-Faktor entfernen.
--  Mehrfach ausführbar.
-- =====================================================================
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mitarbeiter_zugang' and column_name = 'rolle') then
    alter table mitarbeiter_zugang add column rolle text not null default 'chef';      -- vorhandene Konten behalten alle Rechte
    alter table mitarbeiter_zugang alter column rolle set default 'mitarbeiter';
    alter table mitarbeiter_zugang add constraint mitarbeiter_zugang_rolle_check check (rolle in ('chef', 'mitarbeiter'));
  end if;
end $$;

create table if not exists sicherheit (
  id smallint primary key default 1 check (id = 1),
  zwei_faktor_pflicht boolean not null default false
);
insert into sicherheit (id) values (1) on conflict do nothing;
alter table sicherheit enable row level security;
revoke all on sicherheit from public;   -- nur über die Funktionen unten
drop trigger if exists sicherheit_audit on sicherheit;
create trigger sicherheit_audit after update on sicherheit for each row execute function trg_audit();

-- Zustand der zweiten Stufe für ein Konto und die laufende Anmeldung:
-- ok | code (eingerichtet, Code fehlt) | einrichten (Pflicht, noch nicht eingerichtet) | unklar (Faktoren nicht lesbar)
create or replace function werkstatt_intern.zwei_faktor_stand(p_user uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare hat boolean; pflicht boolean;
begin
  if (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal') = 'aal2' then return 'ok'; end if;
  select zwei_faktor_pflicht into pflicht from sicherheit where id = 1;
  begin
    execute 'select exists (select 1 from auth.mfa_factors where user_id = $1 and status = ''verified'')' into hat using p_user;
  exception when undefined_table or invalid_schema_name or insufficient_privilege then
    return case when pflicht then 'einrichten' else 'unklar' end;
  end;
  return case when hat then 'code' when pflicht then 'einrichten' else 'ok' end;
end $$;
revoke all on function werkstatt_intern.zwei_faktor_stand(uuid) from public;

create or replace function public.ist_mitarbeiter() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if to_regprocedure('auth.uid()') is null then return false; end if;
  execute 'select auth.uid()' into u;
  return u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u)
     and werkstatt_intern.zwei_faktor_stand(u) in ('ok', 'unklar');
end $$;

create or replace function public.ist_chef() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if not public.ist_mitarbeiter() then return false; end if;
  execute 'select auth.uid()' into u;
  return exists (select 1 from mitarbeiter_zugang where user_id = u and rolle = 'chef')
      or not exists (select 1 from mitarbeiter_zugang where rolle = 'chef');
end $$;

create or replace function public.zugang_ich() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid; gelistet boolean;
begin
  if to_regprocedure('auth.uid()') is not null then execute 'select auth.uid()' into u; end if;
  gelistet := u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u);
  return jsonb_build_object('freigeschaltet', public.ist_mitarbeiter(), 'chef', public.ist_chef(),
    'zwei_faktor', case when gelistet then werkstatt_intern.zwei_faktor_stand(u) end);
end $$;

create or replace function public.zugang_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ich uuid; konten jsonb; chef boolean := public.ist_chef(); faktoren uuid[] := '{}';
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  begin execute 'select coalesce(array_agg(distinct user_id), ''{}'') from auth.mfa_factors where status = ''verified''' into faktoren;
  exception when undefined_table or invalid_schema_name or insufficient_privilege then faktoren := null; end;
  -- Mitarbeiter sehen nur das eigene Konto
  execute $q$
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', u.id, 'email', u.email, 'angelegt', u.created_at, 'letzte_anmeldung', u.last_sign_in_at,
             'freigeschaltet', z.user_id is not null, 'freigeschaltet_am', z.freigeschaltet_am, 'ich', u.id = $1,
             'rolle', z.rolle, 'zwei_faktor', u.id = any($3))
             order by (z.user_id is null) desc, u.created_at), '[]'::jsonb)
      from auth.users u left join mitarbeiter_zugang z on z.user_id = u.id where $2 or u.id = $1
  $q$ into konten using ich, chef, faktoren;
  return jsonb_build_object(
    'konten', konten, 'chef', chef,
    'zwei_faktor_pflicht', (select zwei_faktor_pflicht from sicherheit where id = 1),
    'zwei_faktor_pruefbar', faktoren is not null,
    'vorpruefung_aktiv', exists (select 1 from pg_roles where rolname = 'authenticator'
                                   and array_to_string(rolconfig, ',') like '%pgrst.db_pre_request=werkstatt_intern.zugang_pruefen%'));
end $$;

create or replace function werkstatt_intern.nur_chef() returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if not public.ist_chef() then raise exception using errcode = '42501', message = 'Das darf nur ein Chef-Konto.'; end if;
  execute 'select auth.uid()' into ich;
  -- Bisher kein Chef eingetragen: Wer jetzt verwaltet, wird es – sonst wären auch neue Konten Chef
  if not exists (select 1 from mitarbeiter_zugang where rolle = 'chef') then update mitarbeiter_zugang set rolle = 'chef' where user_id = ich; end if;
  return ich;
end $$;
revoke all on function werkstatt_intern.nur_chef() from public;

create or replace function public.zugang_setzen(p_user uuid, p_frei boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid := werkstatt_intern.nur_chef(); mail text;
begin
  execute 'select email from auth.users where id = $1' into mail using p_user;
  if mail is null and not exists (select 1 from mitarbeiter_zugang where user_id = p_user) then raise exception 'Konto nicht gefunden'; end if;
  if p_frei then
    insert into mitarbeiter_zugang (user_id, email, freigeschaltet_von) values (p_user, mail, ich) on conflict (user_id) do nothing;
  else
    if p_user = ich then raise exception 'Das eigene Konto kann nicht gesperrt werden.'; end if;
    delete from mitarbeiter_zugang where user_id = p_user;
  end if;
  return public.zugang_liste();
end $$;

create or replace function public.zugang_rolle(p_user uuid, p_chef boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid := werkstatt_intern.nur_chef();
begin
  if p_user = ich then raise exception 'Die eigene Rolle kann nur ein anderer Chef ändern.'; end if;
  update mitarbeiter_zugang set rolle = case when p_chef then 'chef' else 'mitarbeiter' end where user_id = p_user;
  if not found then raise exception 'Konto ist nicht freigeschaltet.'; end if;
  return public.zugang_liste();
end $$;

create or replace function public.zugang_pflicht(p_an boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_chef();
  -- Wer die Pflicht einschaltet, muss selbst mit Code angemeldet sein, sonst sperrt er sich aus
  if p_an and (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal') is distinct from 'aal2' then
    raise exception 'Bitte zuerst für das eigene Konto die Zwei-Faktor-Anmeldung einrichten.';
  end if;
  update sicherheit set zwei_faktor_pflicht = coalesce(p_an, false) where id = 1;
  return public.zugang_liste();
end $$;

-- Bankverbindung, Steuer- und Firmenangaben nur durch Chefs (Rechnungsbetrug durch geänderte IBAN)
create or replace function trg_firma_schutz() returns trigger
language plpgsql set search_path = public as $$
declare f text; a jsonb; n jsonb;
begin
  if current_user <> 'authenticated' or public.ist_chef() then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'UPDATE' then raise exception using errcode = '42501', message = 'Firmendaten darf nur ein Chef-Konto anlegen oder löschen.'; end if;
  a := to_jsonb(old); n := to_jsonb(new);
  foreach f in array array['name', 'inhaber', 'geschaeftsfuehrer', 'strasse', 'plz', 'ort', 'email', 'iban', 'bic', 'bank', 'steuernummer', 'ust_id', 'handelsregister', 'kleinunternehmer'] loop
    if a -> f is distinct from n -> f then
      raise exception using errcode = '42501', message = 'Firmenname, Anschrift, Bankverbindung und Steuerangaben darf nur ein Chef-Konto ändern.';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists firma_schutz on firma;
create trigger firma_schutz before insert or update or delete on firma for each row execute function trg_firma_schutz();

-- Massenschutz: gilt für direkte Zugriffe angemeldeter Benutzer
create or replace function trg_massenschutz() returns trigger
language plpgsql set search_path = public as $$
declare n bigint; grenze int := tg_argv[0]::int;
begin
  if current_user <> 'authenticated' then return null; end if;
  select count(*) into n from (select 1 from alt limit grenze + 1) x;
  if n > grenze then
    raise exception using errcode = '42501', message = format('Schutz vor Massenänderung: höchstens %s Datensätze auf einmal (%s).', grenze, tg_table_name);
  end if;
  return null;
end $$;

-- Wird von jeder Migration mit neuen Tabellen aufgerufen: Zeilenregel und Löschschutz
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
    execute format('drop trigger if exists massenloeschung on public.%I', t.relname);
    execute format('create trigger massenloeschung after delete on public.%I referencing old table as alt for each statement execute function trg_massenschutz(100)', t.relname);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function werkstatt_intern.nur_mitarbeiter_absichern() from public;

revoke all on function trg_firma_schutz(), trg_massenschutz(), public.ist_chef(), public.zugang_rolle(uuid, boolean), public.zugang_pflicht(boolean) from public;

do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on sicherheit from anon, authenticated;
  revoke all on function trg_firma_schutz(), trg_massenschutz(), public.ist_chef(), public.zugang_rolle(uuid, boolean), public.zugang_pflicht(boolean) from anon;
  grant execute on function trg_firma_schutz(), trg_massenschutz() to authenticated, service_role;
  grant execute on function public.ist_chef(), public.zugang_rolle(uuid, boolean), public.zugang_pflicht(boolean) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  foreach t in array array['kunde', 'fahrzeug', 'lieferant', 'artikel', 'auftrag'] loop
    execute format('drop trigger if exists massenaenderung on public.%I', t);
    execute format('create trigger massenaenderung after update on public.%I referencing old table as alt for each statement execute function trg_massenschutz(500)', t);
  end loop;

  if to_regclass('auth.users') is not null then
    create or replace function werkstatt_intern.erstes_konto_freischalten() returns trigger
    language plpgsql security definer set search_path = public, pg_temp as $f$
    begin
      if not exists (select 1 from public.mitarbeiter_zugang) then
        insert into public.mitarbeiter_zugang (user_id, email, rolle) values (new.id, new.email, 'chef') on conflict do nothing;
      end if;
      return new;
    end $f$;
    revoke all on function werkstatt_intern.erstes_konto_freischalten() from public;
  end if;

  -- Vorprüfung (054) sicherstellen
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    begin
      execute 'alter role authenticator set pgrst.db_pre_request = ''werkstatt_intern.zugang_pruefen''';
      perform pg_notify('pgrst', 'reload config');
      perform pg_notify('pgrst', 'reload schema');
    exception when insufficient_privilege then
      raise warning 'Vorprüfung konnte nicht aktiviert werden (fehlende Rechte).';
    end;
  end if;
end $$;
