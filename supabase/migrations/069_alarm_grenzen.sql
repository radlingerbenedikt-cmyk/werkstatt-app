-- =====================================================================
--  069: Alarm, Geräte, Bestätigung und Grenzen
--   1. Heikle Chef-Aktionen (Zugänge, Bankverbindung, Kundendaten löschen, Sicherung)
--      verlangen eine Anmeldung, die höchstens 30 Minuten alt ist. Ein offen stehender
--      Rechner reicht dafür nicht mehr.
--   2. Geräteliste: jede Anmeldung einzeln sehen und beenden; Alarm bei neuem Gerät
--   3. Sicherheitsprotokoll für Chefs, bei Wichtigem zusätzlich eine Meldung
--   4. Obergrenzen je Konto für E-Mail-Versand und KI-Auslesen
--   5. Angaben, die Kunden zu sehen bekommen, ändern nur Chefs
--   6. Funktionen mit erhöhten Rechten suchen Tabellen nie zuerst im Temp-Bereich
--   7. Datensicherung in der App: liest auch die vier Tabellen, die für die App sonst gesperrt
--      sind. Bisher fehlten sie auf Supabase ohne Hinweis in der Sicherung.
--  Benötigt 068. Nach erneutem Ausführen von 054, 065 oder 067 auch 069 wiederholen.
--  Mehrfach ausführbar.
-- =====================================================================

-- ---------- 1. Frische Anmeldung ----------
-- Zeitpunkt der letzten Passwort- oder Code-Eingabe steht im Token (amr). Fehlt die Angabe, kann nicht geprüft werden.
create or replace function public.anmeldung_frisch() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr'; t double precision;
begin
  if a is null or jsonb_typeof(a) <> 'array' then return true; end if;
  select max((e ->> 'timestamp')::double precision) into t from jsonb_array_elements(a) e
   where jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'timestamp') = 'number' and e ->> 'method' <> 'token_refresh';
  return t is null or to_timestamp(t) > now() - interval '30 minutes';
end $$;

create or replace function werkstatt_intern.nur_chef() returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if not public.ist_chef() then raise exception using errcode = '42501', message = 'Das darf nur ein Chef-Konto.'; end if;
  if not public.anmeldung_frisch() then raise exception using errcode = '42501', message = 'Bitte die Anmeldung bestätigen und nochmal versuchen.', hint = 'ANMELDUNG_ERNEUERN'; end if;
  execute 'select auth.uid()' into ich;
  -- Bisher kein Chef eingetragen: Wer jetzt verwaltet, wird es – sonst wären auch neue Konten Chef
  if not exists (select 1 from mitarbeiter_zugang where rolle = 'chef') then update mitarbeiter_zugang set rolle = 'chef' where user_id = ich; end if;
  return ich;
end $$;

create or replace function sicherung_tabellen() returns setof text
language plpgsql stable set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if not public.ist_chef() then raise exception using errcode = '42501', message = 'Die Datensicherung darf nur ein Chef-Konto erstellen.'; end if;
    if not public.anmeldung_frisch() then raise exception using errcode = '42501', message = 'Bitte die Anmeldung bestätigen und nochmal versuchen.', hint = 'ANMELDUNG_ERNEUERN'; end if;
  end if;
  -- pg_class statt information_schema: dort fehlen Tabellen, die der Aufrufer nicht lesen darf
  return query select c.relname::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') order by 1;
end $$;

-- ---------- 7. Gesperrte Tabellen für die Sicherung ----------
create or replace function public.sicherung_geschuetzt(p_tabelle text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare j jsonb;
begin
  perform werkstatt_intern.nur_chef();
  if p_tabelle is null or p_tabelle not in ('kundenbonus', 'kundenbonus_buchung', 'mitarbeiter_zugang', 'sicherheit') then raise exception 'Tabelle nicht vorgesehen'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', p_tabelle) into j;
  return j;
end $$;

-- ---------- 5. Firmendaten ----------
create or replace function trg_firma_schutz() returns trigger
language plpgsql set search_path = public as $$
declare f text; a jsonb; n jsonb;
begin
  if current_user <> 'authenticated' then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'UPDATE' then
    if public.ist_chef() then return case when tg_op = 'DELETE' then old else new end; end if;
    raise exception using errcode = '42501', message = 'Firmendaten darf nur ein Chef-Konto anlegen oder löschen.';
  end if;
  a := to_jsonb(old); n := to_jsonb(new);
  -- Diese Angaben stehen auf Rechnungen oder als Link in Nachrichten an Kunden
  foreach f in array array['name', 'inhaber', 'geschaeftsfuehrer', 'strasse', 'plz', 'ort', 'email', 'iban', 'bic', 'bank', 'steuernummer', 'ust_id', 'handelsregister', 'kleinunternehmer',
      'telefon', 'web', 'email_signatur', 'bewertung_link', 'kunden_url', 'datenschutz_url', 'datenschutz_kontakt', 'datenschutz_aufsicht', 'impressum_zusatz', 'schlichtung', 'schlichtung_stelle', 'widerruf_online'] loop
    if a -> f is distinct from n -> f then
      if not public.ist_chef() then
        raise exception using errcode = '42501', message = 'Firmenname, Kontaktdaten, Links, Bankverbindung und Steuerangaben darf nur ein Chef-Konto ändern.';
      end if;
      if f in ('iban', 'bic', 'bank', 'name', 'email', 'kunden_url') and not public.anmeldung_frisch() then
        raise exception using errcode = '42501', message = 'Bitte die Anmeldung bestätigen und nochmal versuchen.', hint = 'ANMELDUNG_ERNEUERN';
      end if;
    end if;
  end loop;
  return new;
end $$;

-- ---------- 3. Sicherheitsprotokoll ----------
create table if not exists sicherheitsereignis (
  id        bigint generated always as identity primary key,
  zeit      timestamptz not null default now(),
  art       text not null,
  text      text not null,
  wichtig   boolean not null default false,
  benutzer  text not null default app_benutzer()
);
create index if not exists sicherheitsereignis_zeit_idx on sicherheitsereignis (zeit desc);

create or replace function werkstatt_intern.ereignis(p_art text, p_text text, p_wichtig boolean) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  insert into sicherheitsereignis (art, text, wichtig) values (p_art, left(p_text, 300), p_wichtig);
  -- Meldungen sehen alle Mitarbeiter: ohne Namen, Einzelheiten nur im Protokoll
  if p_wichtig then insert into meldung (art, titel, text, link) values ('sicherheit', '🔒 Sicherheit', split_part(p_text, ':', 1), '#/einstellungen'); end if;
  delete from sicherheitsereignis where zeit < now() - interval '12 months';
end $$;

create or replace function werkstatt_intern.trg_ereignis() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'firma' then
    if (old.iban, old.bic, old.bank) is distinct from (new.iban, new.bic, new.bank) then perform werkstatt_intern.ereignis('bank', 'Bankverbindung der Firma geändert. Bitte prüfen, ob das gewollt war.', true); end if;
    if old.kunden_url is distinct from new.kunden_url then perform werkstatt_intern.ereignis('link', 'Adresse der App in Kundennachrichten geändert', true); end if;
  elsif tg_table_name = 'mitarbeiter_zugang' then
    if tg_op = 'INSERT' then perform werkstatt_intern.ereignis('zugang', 'Konto freigeschaltet: ' || coalesce(new.email, '?') || case when new.rolle = 'chef' then ' (Chef)' else '' end, true);
    elsif tg_op = 'DELETE' then perform werkstatt_intern.ereignis('zugang', 'Konto gesperrt: ' || coalesce(old.email, '?'), false);
    elsif old.rolle is distinct from new.rolle then perform werkstatt_intern.ereignis('rolle', case when new.rolle = 'chef' then 'Neuer Chef: ' else 'Chef-Rechte entzogen: ' end || coalesce(new.email, '?'), true);
    elsif old.sitzung_ab is distinct from new.sitzung_ab then perform werkstatt_intern.ereignis('abmeldung', 'Auf allen Geräten abgemeldet: ' || coalesce(new.email, '?'), false); end if;
  elsif tg_table_name = 'sicherheit' then
    if old.zwei_faktor_pflicht is distinct from new.zwei_faktor_pflicht then
      perform werkstatt_intern.ereignis('zwei_faktor', 'Zwei-Faktor-Pflicht ' || case when new.zwei_faktor_pflicht then 'eingeschaltet' else 'ausgeschaltet' end, not new.zwei_faktor_pflicht); end if;
  elsif tg_table_name = 'datensicherung' then
    if new.art = 'manuell' then perform werkstatt_intern.ereignis('sicherung', 'Komplette Datensicherung heruntergeladen', true); end if;
  end if;
  return null;
end $$;
drop trigger if exists firma_ereignis on firma;
create trigger firma_ereignis after update on firma for each row execute function werkstatt_intern.trg_ereignis();
drop trigger if exists zugang_ereignis on mitarbeiter_zugang;
create trigger zugang_ereignis after insert or update or delete on mitarbeiter_zugang for each row execute function werkstatt_intern.trg_ereignis();
drop trigger if exists sicherheit_ereignis on sicherheit;
create trigger sicherheit_ereignis after update on sicherheit for each row execute function werkstatt_intern.trg_ereignis();
drop trigger if exists datensicherung_ereignis on datensicherung;
create trigger datensicherung_ereignis after insert on datensicherung for each row execute function werkstatt_intern.trg_ereignis();

-- ---------- 2. Geräte ----------
create table if not exists werkstatt_intern.sitzung_gesperrt (session_id uuid primary key, am timestamptz not null default now());
create table if not exists werkstatt_intern.geraet (user_id uuid not null, merkmal text not null, zuletzt timestamptz not null default now(), primary key (user_id, merkmal));

create or replace function werkstatt_intern.sitzung_gueltig(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'; ab timestamptz; seit timestamptz;
begin
  select sitzung_ab into ab from mitarbeiter_zugang where user_id = p_user;
  if nullif(sid, '') is null then return ab is null; end if;
  if exists (select 1 from werkstatt_intern.sitzung_gesperrt where session_id = sid::uuid) then return false; end if;
  begin
    execute 'select created_at from auth.sessions where id = $1::uuid and user_id = $2' into seit using sid, p_user;
  exception when undefined_table or undefined_column or invalid_schema_name or insufficient_privilege then return ab is null; end;
  return seit is not null and (ab is null or seit >= ab);
end $$;

-- Browser-Kennung ohne Versionsnummern, sonst wäre nach jedem Update ein „neues Gerät“ da
create or replace function werkstatt_intern.geraet_merkmal(p_agent text) returns text
language sql immutable set search_path = public, pg_temp as $$ select left(regexp_replace(coalesce(p_agent, ''), '[0-9][0-9._]*', '', 'g'), 300) $$;

-- Darf eine Anmeldung nie verhindern: jeder Fehler wird geschluckt
create or replace function werkstatt_intern.trg_neue_sitzung() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare m text; mail text;
begin
  begin
    select email into mail from mitarbeiter_zugang where user_id = new.user_id;
    if not found then return null; end if;
    m := werkstatt_intern.geraet_merkmal(to_jsonb(new) ->> 'user_agent');
    if exists (select 1 from werkstatt_intern.geraet where user_id = new.user_id) and not exists (select 1 from werkstatt_intern.geraet where user_id = new.user_id and merkmal = m) then
      perform werkstatt_intern.ereignis('geraet', 'Anmeldung mit neuem Gerät oder Browser: ' || coalesce(mail, '?'), true);
    end if;
    insert into werkstatt_intern.geraet (user_id, merkmal) values (new.user_id, m) on conflict (user_id, merkmal) do update set zuletzt = now();
  exception when others then null; end;
  return null;
end $$;
do $$ begin
  if to_regclass('auth.sessions') is null then return; end if;
  execute 'insert into werkstatt_intern.geraet (user_id, merkmal) select distinct s.user_id, werkstatt_intern.geraet_merkmal(to_jsonb(s) ->> ''user_agent'') from auth.sessions s on conflict do nothing';
  execute 'drop trigger if exists werkstatt_neue_sitzung on auth.sessions';
  execute 'create trigger werkstatt_neue_sitzung after insert on auth.sessions for each row execute function werkstatt_intern.trg_neue_sitzung()';
exception when insufficient_privilege then
  raise warning 'Alarm bei neuem Gerät nicht möglich (fehlende Rechte auf auth.sessions).';
end $$;

create or replace function public.sitzungen_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ich uuid; j jsonb; sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  execute $q$ select coalesce(jsonb_agg(x order by x ->> 'zuletzt' desc), '[]'::jsonb) from (
      select jsonb_build_object('id', s.id, 'email', z.email, 'ich', s.user_id = $1, 'dieses', s.id::text = $2, 'seit', s.created_at,
               'zuletzt', coalesce(to_jsonb(s) ->> 'refreshed_at', to_jsonb(s) ->> 'updated_at', to_jsonb(s) ->> 'created_at'), 'geraet', to_jsonb(s) ->> 'user_agent') x
        from auth.sessions s join mitarbeiter_zugang z on z.user_id = s.user_id
       where ($3 or s.user_id = $1) and (z.sitzung_ab is null or s.created_at >= z.sitzung_ab)
         and not exists (select 1 from werkstatt_intern.sitzung_gesperrt g where g.session_id = s.id)
       order by s.created_at desc limit 100) y $q$ into j using ich, sid, public.ist_chef();
  return j;
exception when undefined_table or undefined_column or invalid_schema_name then return null;   -- Anmeldungen nicht lesbar
end $$;

create or replace function public.sitzung_beenden(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; wem uuid;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  execute 'select user_id from auth.sessions where id = $1' into wem using p_id;
  if wem is null then raise exception 'Diese Anmeldung gibt es nicht mehr.'; end if;
  if wem <> ich then perform werkstatt_intern.nur_chef(); end if;
  insert into werkstatt_intern.sitzung_gesperrt (session_id) values (p_id) on conflict do nothing;
end $$;

-- ---------- 4. Obergrenzen ----------
create table if not exists werkstatt_intern.verbrauch (
  user_id uuid not null, art text not null, stunde timestamptz not null, anzahl int not null default 0, primary key (user_id, art, stunde));

-- Zählt einen Aufruf. Liefert false statt eines Fehlers, damit Zähler und Alarm erhalten bleiben.
create or replace function public.verbrauch_buchen(p_art text) returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; je_stunde int; je_tag int; h int; t int; std timestamptz := date_trunc('hour', now());
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  select x.s, x.d into je_stunde, je_tag from (values ('mail', 150, 400), ('ki', 80, 400)) x(a, s, d) where x.a = p_art;
  if not found then raise exception 'Unbekannte Art: %', p_art; end if;
  insert into werkstatt_intern.verbrauch as v (user_id, art, stunde, anzahl) values (ich, p_art, std, 1)
    on conflict (user_id, art, stunde) do update set anzahl = v.anzahl + 1 returning anzahl into h;
  select sum(anzahl) into t from werkstatt_intern.verbrauch where user_id = ich and art = p_art and stunde > now() - interval '24 hours';
  if h <= je_stunde and t <= je_tag then return true; end if;
  if h = je_stunde + 1 or t = je_tag + 1 then
    perform werkstatt_intern.ereignis('grenze', case when p_art = 'mail' then 'Ungewöhnlich viele E-Mails, Versand gestoppt: ' else 'Ungewöhnlich viele KI-Abfragen, gestoppt: ' end
      || coalesce((select email from mitarbeiter_zugang where user_id = ich), '?'), true);
  end if;
  delete from werkstatt_intern.verbrauch where stunde < now() - interval '7 days';
  return false;
end $$;

-- ---------- Rechte ----------
revoke all on function public.anmeldung_frisch(), public.sitzungen_liste(), public.sitzung_beenden(uuid), public.verbrauch_buchen(text), public.sicherung_geschuetzt(text), sicherung_tabellen(), trg_firma_schutz() from public;
revoke all on all functions in schema werkstatt_intern from public;
revoke all on werkstatt_intern.sitzung_gesperrt, werkstatt_intern.geraet, werkstatt_intern.verbrauch from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on werkstatt_intern.sitzung_gesperrt, werkstatt_intern.geraet, werkstatt_intern.verbrauch from anon, authenticated;
  revoke all on function public.anmeldung_frisch(), public.sitzungen_liste(), public.sitzung_beenden(uuid), public.verbrauch_buchen(text), public.sicherung_geschuetzt(text), sicherung_tabellen() from anon, service_role;
  grant execute on function public.anmeldung_frisch(), public.sitzungen_liste(), public.sitzung_beenden(uuid), public.verbrauch_buchen(text), public.sicherung_geschuetzt(text) to authenticated;
  grant execute on function sicherung_tabellen(), trg_firma_schutz() to authenticated, service_role;
  alter table sicherheitsereignis enable row level security;
  revoke all on sicherheitsereignis from anon, authenticated;
  drop policy if exists sicherheitsereignis_chef on sicherheitsereignis;
  create policy sicherheitsereignis_chef on sicherheitsereignis for select to authenticated using ((select public.ist_chef()));
  grant select on sicherheitsereignis to authenticated;
  grant all on sicherheitsereignis to service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
end $$;

-- ---------- 6. Suchpfad ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as s, c.wert from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      cross join lateral (select substr(x, 13) as wert from unnest(p.proconfig) x where x like 'search_path=%') c
     where n.nspname in ('public', 'werkstatt_intern') and p.prosecdef and p.prokind = 'f' and c.wert not like '%pg_temp%' and c.wert not in ('', '""')
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop execute format('alter function %s set search_path = %s, pg_temp', f.s, f.wert); end loop;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
