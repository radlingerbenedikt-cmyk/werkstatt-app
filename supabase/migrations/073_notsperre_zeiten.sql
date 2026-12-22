-- =====================================================================
--  073: Notsperre und Zugangszeiten
--   1. Notsperre: Ein Chef sperrt mit einem Klick alle Mitarbeiterkonten und Kundenlinks
--      und beendet alle anderen Anmeldungen. Gesetzliche Seiten (Impressum, Datenschutz,
--      Widerruf) bleiben erreichbar.
--   2. Zugangszeiten: Mitarbeiterkonten arbeiten nur zu festgelegten Zeiten. Chefs immer.
--  Notausgang im SQL-Editor: update sicherheit set notsperre = false, zeit_von = null, zeit_bis = null;
--  Benötigt 072. Mehrfach ausführbar.
-- =====================================================================
alter table sicherheit add column if not exists notsperre boolean not null default false;
alter table sicherheit add column if not exists zeit_von time;
alter table sicherheit add column if not exists zeit_bis time;
alter table sicherheit add column if not exists zeit_tage int[] not null default '{1,2,3,4,5}';
alter table sicherheit drop constraint if exists sicherheit_zeit_check;
alter table sicherheit add constraint sicherheit_zeit_check check (
  (zeit_von is null) = (zeit_bis is null) and (zeit_von is null or zeit_von < zeit_bis)
  and cardinality(zeit_tage) between 1 and 7 and zeit_tage <@ array[1, 2, 3, 4, 5, 6, 7]);

create or replace function werkstatt_intern.notsperre_aktiv() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$ select coalesce((select notsperre from sicherheit where id = 1), false) $$;

-- Wochentag 1 = Montag … 7 = Sonntag, deutsche Zeit
create or replace function werkstatt_intern.zeit_erlaubt(p_wann timestamptz) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select s.zeit_von is null or (extract(isodow from o.t)::int = any(s.zeit_tage) and o.t::time >= s.zeit_von and o.t::time < s.zeit_bis)
                     from sicherheit s, (select p_wann at time zone 'Europe/Berlin' as t) o where s.id = 1), true)
$$;

-- Warum darf dieses Konto gerade nicht? null = darf. Chefs sind ausgenommen, ohne Chef-Konto gilt nichts davon (sonst käme niemand mehr hinein)
create or replace function werkstatt_intern.sperre(p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when exists (select 1 from mitarbeiter_zugang where user_id = p_user and rolle = 'chef')
                or not exists (select 1 from mitarbeiter_zugang where rolle = 'chef') then null
              when werkstatt_intern.notsperre_aktiv() then 'notsperre'
              when not werkstatt_intern.zeit_erlaubt(now()) then 'zeit' end
$$;

create or replace function public.ist_mitarbeiter() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if to_regprocedure('auth.uid()') is null then return false; end if;
  execute 'select auth.uid()' into u;
  return u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u)
     and werkstatt_intern.sitzung_gueltig(u) and werkstatt_intern.zwei_faktor_stand(u) in ('ok', 'unklar')
     and werkstatt_intern.sperre(u) is null;
end $$;

create or replace function public.zugang_ich() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid; gelistet boolean; chef boolean := public.ist_chef();
begin
  if to_regprocedure('auth.uid()') is not null then execute 'select auth.uid()' into u; end if;
  gelistet := u is not null and exists (select 1 from mitarbeiter_zugang where user_id = u);
  return jsonb_build_object('freigeschaltet', public.ist_mitarbeiter(), 'chef', chef,
    'sitzung', case when gelistet and not werkstatt_intern.sitzung_gueltig(u) then 'beendet' else 'ok' end,
    'zwei_faktor', case when gelistet then werkstatt_intern.zwei_faktor_stand(u) end,
    'sperre', case when gelistet then werkstatt_intern.sperre(u) end,
    'notsperre', chef and werkstatt_intern.notsperre_aktiv());
end $$;

-- Vorprüfung jeder Anfrage: in der Notsperre auch für Kundenlinks und Terminbuchung
create or replace function werkstatt_intern.zugang_pruefen() returns void
language plpgsql stable set search_path = public, pg_temp as $$
declare pfad text := coalesce(current_setting('request.path', true), '');
begin
  if current_user = 'anon' then
    if werkstatt_intern.notsperre_aktiv() and pfad !~ '/rpc/(impressum_angaben|datenschutz_angaben|widerruf_erklaeren|freigabe_vertrag_lesen)$' then
      raise exception 'Diese Seite ist vorübergehend geschlossen. Bitte rufen Sie uns an.';
    end if;
    return;
  end if;
  if current_user <> 'authenticated' then return; end if;              -- service_role darf alles
  if pfad like '%/rpc/zugang_ich' then return; end if;
  if not public.ist_mitarbeiter() then
    raise exception using errcode = '42501',
      message = 'Konto nicht freigeschaltet',
      hint = 'Ein Mitarbeiter kann das Konto unter Einstellungen → Zugänge freischalten.';
  end if;
end $$;

create or replace function public.zugang_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ich uuid; konten jsonb; chef boolean := public.ist_chef(); faktoren uuid[] := '{}'; s sicherheit;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  select * into s from sicherheit where id = 1;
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
    'zwei_faktor_pflicht', s.zwei_faktor_pflicht,
    'zwei_faktor_pruefbar', faktoren is not null,
    'notsperre', s.notsperre, 'zeit_von', to_char(s.zeit_von, 'HH24:MI'), 'zeit_bis', to_char(s.zeit_bis, 'HH24:MI'), 'zeit_tage', s.zeit_tage,
    'vorpruefung_aktiv', exists (select 1 from pg_roles where rolname = 'authenticator'
                                   and array_to_string(rolconfig, ',') like '%pgrst.db_pre_request=werkstatt_intern.zugang_pruefen%'));
end $$;

create or replace function public.zugang_notsperre(p_an boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid := werkstatt_intern.nur_chef(); sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
begin
  update sicherheit set notsperre = coalesce(p_an, false) where id = 1 and notsperre is distinct from coalesce(p_an, false);
  if not found then return public.zugang_liste(); end if;
  perform werkstatt_intern.ereignis('notsperre', case when p_an then 'Notsperre eingeschaltet' else 'Notsperre aufgehoben' end, true);
  if p_an then
    -- Auch andere Chefs und meine übrigen Geräte: Welches Konto betroffen ist, weiß man im Notfall noch nicht
    update mitarbeiter_zugang set sitzung_ab = now() where user_id <> ich;
    if sid is not null then
      begin
        execute 'insert into werkstatt_intern.sitzung_gesperrt (session_id) select id from auth.sessions where user_id = $1 and id <> $2::uuid on conflict do nothing' using ich, sid;
      exception when undefined_table or undefined_column or invalid_schema_name or insufficient_privilege then null; end;
    end if;
  end if;
  return public.zugang_liste();
end $$;

create or replace function public.zugang_zeiten(p_von time, p_bis time, p_tage int[]) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_chef();
  if (p_von is null) <> (p_bis is null) or p_von >= p_bis then raise exception 'Bitte Beginn und Ende angeben, das Ende muss später sein.'; end if;
  if p_von is not null and coalesce(cardinality(p_tage), 0) = 0 then raise exception 'Bitte mindestens einen Tag wählen.'; end if;
  update sicherheit set zeit_von = p_von, zeit_bis = p_bis, zeit_tage = coalesce(nullif(p_tage, '{}'), zeit_tage) where id = 1;
  perform werkstatt_intern.ereignis('zeiten', 'Zugangszeiten ' || case when p_von is null then 'aufgehoben' else 'gesetzt' end, p_von is null);
  return public.zugang_liste();
end $$;

-- ---------- Rechte ----------
revoke all on function public.zugang_notsperre(boolean), public.zugang_zeiten(time, time, int[]) from public;
revoke all on function werkstatt_intern.notsperre_aktiv(), werkstatt_intern.zeit_erlaubt(timestamptz), werkstatt_intern.sperre(uuid) from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function public.zugang_notsperre(boolean), public.zugang_zeiten(time, time, int[]) from anon, service_role;
  grant execute on function public.zugang_notsperre(boolean), public.zugang_zeiten(time, time, int[]) to authenticated;
  grant execute on function werkstatt_intern.notsperre_aktiv() to anon, authenticated;     -- für die Vorprüfung
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); perform pg_notify('pgrst', 'reload config'); end if;
end $$;
