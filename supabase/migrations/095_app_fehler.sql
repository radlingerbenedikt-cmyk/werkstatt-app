-- =====================================================================
--  095: Abstürze der App landen beim Chef statt nur auf einem Handy
--   1. fehler_melden(): Die App meldet unerwartete Fehler. Gleiche Fehler werden gezählt, nicht gestapelt.
--      Namen, Kennzeichen, Nummern, Adressen und E-Mails werden vor dem Speichern entfernt; wer es war, wird nicht vermerkt.
--   2. fehler_liste() / fehler_erledigt(): nur für Chefs.
--  Höchstens 300 verschiedene Fehler, nach 90 Tagen gelöscht. Benötigt 069. Mehrfach ausführbar.
-- =====================================================================
create table if not exists werkstatt_intern.app_fehler (
  schluessel text primary key, ort text not null, meldung text not null, version text, geraet text,
  anzahl int not null default 1, zuerst timestamptz not null default now(), zuletzt timestamptz not null default now(), erledigt_am timestamptz);

create or replace function werkstatt_intern.ohne_personendaten(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(left(coalesce(p, ''), 1000),
    '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', ':id', 'g'),
    '[^\s@]+@[^\s@]+', '…', 'g'),
    '„[^“]*“|"[^"]*"|=\([^)]*\)', '…', 'g'),
    '\m[A-ZÄÖÜ]{1,3}[- ][A-Z]{1,2}[- ]?[0-9]{1,4}[EH]?\M', '…', 'g'),
    '\m[A-HJ-NPR-Z0-9]{17}\M', '…', 'g'),
    '\+?[0-9][0-9 /.-]{3,}[0-9]|[0-9]{4,}', '…', 'g')
$$;

create or replace function public.fehler_melden(p_ort text, p_text text, p_version text default null, p_geraet text default null) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ort text; v_text text; k text;
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  v_ort := left(regexp_replace(coalesce(p_ort, ''), '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', ':id', 'g'), 160);
  v_ort := regexp_replace(v_ort, '\?\S*', '', 'g');   -- Suchbegriffe hinter „?“ gehören nicht hinein
  v_text := left(werkstatt_intern.ohne_personendaten(p_text), 300);
  if v_text = '' then return; end if;
  k := md5(v_ort || '|' || v_text);
  delete from werkstatt_intern.app_fehler where zuletzt < now() - interval '90 days';
  update werkstatt_intern.app_fehler set anzahl = least(anzahl + 1, 1000000), zuletzt = now(), erledigt_am = null,
    version = left(p_version, 40), geraet = left(p_geraet, 60) where schluessel = k;
  if found or (select count(*) from werkstatt_intern.app_fehler) >= 300 then return; end if;
  insert into werkstatt_intern.app_fehler (schluessel, ort, meldung, version, geraet) values (k, v_ort, v_text, left(p_version, 40), left(p_geraet, 60))
    on conflict (schluessel) do nothing;
end $$;

create or replace function public.fehler_liste() returns table (id text, ort text, meldung text, version text, geraet text, anzahl int, zuerst timestamptz, zuletzt timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.ist_chef() then return; end if;   -- leer statt Fehler: Die Übersicht fragt bei jedem Konto
  return query select f.schluessel, f.ort, f.meldung, f.version, f.geraet, f.anzahl, f.zuerst, f.zuletzt from werkstatt_intern.app_fehler f
    where f.erledigt_am is null and f.zuletzt > now() - interval '90 days' order by f.zuletzt desc limit 100;
end $$;

create or replace function public.fehler_erledigt(p_id text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if not public.ist_chef() then raise exception using errcode = '42501', message = 'Das darf nur ein Chef-Konto.'; end if;
  update werkstatt_intern.app_fehler set erledigt_am = now() where schluessel = p_id;
end $$;

revoke all on werkstatt_intern.app_fehler from public;
revoke all on function public.fehler_melden(text, text, text, text), public.fehler_liste(), public.fehler_erledigt(text) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on werkstatt_intern.app_fehler from anon, authenticated;
  revoke all on function public.fehler_melden(text, text, text, text), public.fehler_liste(), public.fehler_erledigt(text) from anon, service_role;
  grant execute on function public.fehler_melden(text, text, text, text), public.fehler_liste(), public.fehler_erledigt(text) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
