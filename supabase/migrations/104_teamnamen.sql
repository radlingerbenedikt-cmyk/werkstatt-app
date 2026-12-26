-- =====================================================================
--  104: Name statt E-Mail
--    Angemeldet wird weiter mit E-Mail und Passwort. Angezeigt wird der Name, den jeder selbst wählt oder der Chef einträgt.
--    Protokolle und Nachweise behalten die E-Mail: Der Name ist nur Anzeige und kann niemandem etwas unterschieben.
--    Kein Name doppelt, kein „@“. Nur neue Tabelle und Funktionen, bestehende Daten ändern sich nicht. Mehrfach ausführbar.
-- =====================================================================
create table if not exists mitarbeiter_name (
  email         text primary key check (email = lower(email)),
  name          text not null check (name = btrim(name) and length(name) between 2 and 60 and name !~ '[@<>[:cntrl:]]'),
  geaendert_am  timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(geaendert_am)),                                  -- Regeln aus 078 und 079
  constraint eingaben_gueltig check (length(email) <= 320 and length(name) <= 60 and geaendert_am >= '1800-01-01' and geaendert_am < '2200-01-01')
);
create unique index if not exists mitarbeiter_name_uidx on mitarbeiter_name (lower(name));

create or replace function public.team_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return jsonb_build_object('ich', app_benutzer(),
    'team', (select coalesce(jsonb_agg(email order by email), '[]') from mitarbeiter_zugang where email is not null),
    'namen', (select coalesce(jsonb_object_agg(email, name), '{}') from mitarbeiter_name));
end $$;

/* p_user null: der eigene Name. Fremde Namen ändert nur ein Chef. Leer: wieder die E-Mail zeigen */
create or replace function public.name_setzen(p_name text, p_user uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; m text; n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  if p_user is not null and p_user is distinct from ich and not public.ist_chef() then raise exception using errcode = '42501', message = 'Den Namen anderer ändert nur ein Chef.'; end if;
  select lower(email) into m from mitarbeiter_zugang where user_id = coalesce(p_user, ich) and email is not null;
  if not found then raise exception 'Dieses Konto ist nicht freigeschaltet.'; end if;
  if n = '' then delete from mitarbeiter_name where email = m; return public.team_liste(); end if;
  if length(n) not between 2 and 60 or n ~ '[@<>[:cntrl:]]' then raise exception 'Der Name braucht 2 bis 60 Zeichen, ohne @ und spitze Klammern.'; end if;
  begin
    insert into mitarbeiter_name (email, name) values (m, n) on conflict (email) do update set name = excluded.name, geaendert_am = now();
  exception when unique_violation then raise exception 'Den Namen „%“ gibt es im Team schon. Bitte einen Zusatz wählen.', n;
  end;
  perform werkstatt_intern.ereignis('name', 'Anzeigename geändert: ' || m || ' heißt jetzt ' || n, false);
  return public.team_liste();
end $$;

-- Die Namen gehören in die Sicherung. Direkt lesbar ist die Tabelle nicht, nur über diese Funktion und nur für Chefs
create or replace function public.sicherung_geschuetzt(p_tabelle text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare j jsonb;
begin
  perform werkstatt_intern.nur_chef();
  if p_tabelle is null or p_tabelle not in ('kundenbonus', 'kundenbonus_buchung', 'mitarbeiter_zugang', 'sicherheit', 'uebersicht', 'mitarbeiter_name') then raise exception 'Tabelle nicht vorgesehen'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', p_tabelle) into j;
  return j;
end $$;

alter table mitarbeiter_name enable row level security;
revoke all on mitarbeiter_name from public;
revoke all on function public.name_setzen(text, uuid), public.team_liste() from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on mitarbeiter_name from anon, authenticated;
  grant all on mitarbeiter_name to service_role;
  revoke all on function public.name_setzen(text, uuid), public.team_liste() from anon, service_role;
  grant execute on function public.name_setzen(text, uuid), public.team_liste() to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
