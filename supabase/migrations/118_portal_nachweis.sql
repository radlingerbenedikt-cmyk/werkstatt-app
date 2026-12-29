-- =====================================================================
--  118: Kundenportal nur noch mit zweitem Nachweis
--    Bisher genügte der Link. Wer ihn weitergeleitet bekam oder am falschen Handy las, sah Rechnungen, Anschrift und Nachrichten.
--    1. Der Link zeigt nur noch den Namen der Werkstatt. Erst mit Postleitzahl und Hausnummer (oder den letzten vier Zeichen
--       der Fahrgestellnummer) gibt es eine Sitzung. Alle portal_-Funktionen nehmen nur noch die Kennung dieser Sitzung an.
--    2. Fünf falsche Eingaben: eine Stunde Pause und ein Eintrag im Sicherheitsprotokoll. Zwanzig in 30 Tagen: Der Link wird ungültig.
--    3. Neuer oder zurückgezogener Link beendet alle Sitzungen sofort. In der Datenbank liegen nur Prüfwerte, keine Kennungen.
--    4. Freigabe-Links nennen den Namen des Kunden nicht mehr, das Foto nur, solange der Link gilt.
--    Mitarbeiter sehen das Portal weiter ohne Nachweis („Ansehen, wie der Kunde“).
--  Benötigt 117. Mehrfach ausführbar.
-- =====================================================================
create table if not exists werkstatt_intern.portal_sitzung (
  pruefwert    text primary key check (length(pruefwert) = 64),
  kunde_id     uuid not null references public.kunde(id) on delete cascade,
  link         text not null check (length(link) = 64),
  erstellt_am  timestamptz not null default now(),
  gueltig_bis  timestamptz not null check (isfinite(gueltig_bis))
);
create index if not exists portal_sitzung_kunde_idx on werkstatt_intern.portal_sitzung (kunde_id);
create table if not exists werkstatt_intern.portal_versuch (
  id        bigint generated always as identity primary key,
  kunde_id  uuid not null references public.kunde(id) on delete cascade,
  am        timestamptz not null default clock_timestamp()
);
create index if not exists portal_versuch_kunde_idx on werkstatt_intern.portal_versuch (kunde_id, am);

create or replace function werkstatt_intern.portal_pruefwert(p uuid) returns text
language sql immutable set search_path = public, pg_temp as $$ select encode(sha256(convert_to(p::text, 'UTF8')), 'hex') $$;

/* Wem gehört diese Sitzung? NULL, wenn sie abgelaufen ist oder der Link inzwischen ein anderer ist */
create or replace function werkstatt_intern.portal_kunde(p_sitzung uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select k.id from werkstatt_intern.portal_sitzung s join public.kunde k on k.id = s.kunde_id
   where s.pruefwert = werkstatt_intern.portal_pruefwert(p_sitzung) and s.gueltig_bis > now()
     and k.portal_token is not null and s.link = werkstatt_intern.portal_pruefwert(k.portal_token)
     and k.portal_bis > now() and k.aktiv and k.anonymisiert_am is null
$$;

/* Hausnummer aus der Anschrift: „Hauptstr. 12 a“ → 12, „Straße des 17. Juni 135“ → 135, „Weg 12-14“ → 12 */
create or replace function werkstatt_intern.hausnummer(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(ltrim(coalesce(substring(p from '([0-9]+)\s*[[:alpha:]]?\s*(?:[-–/+]\s*[0-9]+\s*[[:alpha:]]?\s*)?$'), substring(p from '.*?([0-9]+)[^0-9]*$')), '0'), '')
$$;
create or replace function werkstatt_intern.portal_arten(p_kunde uuid) returns text[]
language sql stable set search_path = public, pg_temp as $$
  select array_remove(array[
    case when length(regexp_replace(coalesce(k.plz, ''), '[^0-9A-Za-z]', '', 'g')) >= 4 and werkstatt_intern.hausnummer(k.strasse) is not null then 'adresse' end,
    case when exists (select 1 from fahrzeug f where f.kunde_id = k.id and f.aktiv and length(btrim(f.fin)) >= 11) then 'fin' end], null)
  from kunde k where k.id = p_kunde
$$;
/* Angemeldete Mitarbeiter und die Demo im Browser brauchen keinen Nachweis */
create or replace function werkstatt_intern.portal_werkstatt() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return to_regprocedure('auth.uid()') is null or public.ist_mitarbeiter(); end $$;

/* Was der Link allein zeigt: Name und Telefon der Werkstatt und womit sich der Kunde ausweisen kann. Nichts über den Kunden */
create or replace function public.portal_tor(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('firma', f.name, 'telefon', f.telefon, 'arten', to_jsonb(werkstatt_intern.portal_arten(k.id)), 'werkstatt', werkstatt_intern.portal_werkstatt())
    from kunde k left join firma f on f.id = 1
   where k.portal_token = p_token and k.portal_bis > now() and k.aktiv and k.anonymisiert_am is null
$$;

/* Nachweis prüfen. Falsche Eingaben kommen als Antwort zurück und nicht als Fehler, sonst ginge die Zählung verloren */
create or replace function public.portal_anmelden(p_token uuid, p_plz text default null, p_hausnummer text default null, p_fin text default null, p_merken boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k kunde; v_arten text[]; v_ok boolean := false; v_werkstatt boolean := werkstatt_intern.portal_werkstatt(); n int; s uuid; v_bis timestamptz;
begin
  delete from werkstatt_intern.portal_sitzung where gueltig_bis < now();
  delete from werkstatt_intern.portal_versuch where am < now() - interval '30 days';
  -- Die Sperre stellt gleichzeitige Versuche hintereinander, sonst ließe sich die Grenze umgehen
  select * into k from kunde where portal_token = p_token and portal_bis > now() and aktiv and anonymisiert_am is null for no key update;
  if not found then return null; end if;
  if v_werkstatt then v_ok := true;
  else
    select count(*) into n from werkstatt_intern.portal_versuch where kunde_id = k.id and am > now() - interval '1 hour';
    if n >= 5 then return jsonb_build_object('ok', false, 'gesperrt', true); end if;
    v_arten := werkstatt_intern.portal_arten(k.id);
    if 'adresse' = any(v_arten) and length(coalesce(p_plz, '')) between 1 and 20 and length(coalesce(p_hausnummer, '')) between 1 and 20 then
      v_ok := upper(regexp_replace(p_plz, '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(k.plz, '[^0-9A-Za-z]', '', 'g'))
          and ltrim(substring(p_hausnummer from '[0-9]+'), '0') = werkstatt_intern.hausnummer(k.strasse);
    elsif 'fin' = any(v_arten) and length(regexp_replace(coalesce(p_fin, ''), '[^0-9A-Za-z]', '', 'g')) between 4 and 17 then
      v_ok := exists (select 1 from fahrzeug f where f.kunde_id = k.id and f.aktiv and length(btrim(f.fin)) >= 11
                and right(upper(btrim(f.fin)), 4) = right(upper(regexp_replace(p_fin, '[^0-9A-Za-z]', '', 'g')), 4));
    else return jsonb_build_object('ok', false, 'leer', true);
    end if;
  end if;

  if not coalesce(v_ok, false) then
    insert into werkstatt_intern.portal_versuch (kunde_id) values (k.id);
    if n + 1 >= 5 then
      perform werkstatt_intern.ereignis('portal', 'Kundenportal von Kunde ' || k.kundennr || ': fünf falsche Eingaben, eine Stunde gesperrt', true);
    end if;
    if (select count(*) from werkstatt_intern.portal_versuch where kunde_id = k.id) >= 20 then
      update kunde set portal_token = null where id = k.id;
      delete from werkstatt_intern.portal_sitzung where kunde_id = k.id;
      delete from werkstatt_intern.portal_versuch where kunde_id = k.id;
      perform werkstatt_intern.ereignis('portal', 'Kundenportal von Kunde ' || k.kundennr || ': zu viele falsche Eingaben, der Link ist ungültig. Bei Bedarf neuen Link schicken', true);
      return null;
    end if;
    return jsonb_build_object('ok', false, 'gesperrt', n + 1 >= 5, 'rest', greatest(4 - n, 0));
  end if;

  if not v_werkstatt then delete from werkstatt_intern.portal_versuch where kunde_id = k.id; end if;
  delete from werkstatt_intern.portal_sitzung where pruefwert in (select pruefwert from werkstatt_intern.portal_sitzung where kunde_id = k.id order by erstellt_am desc offset 19);
  s := gen_random_uuid();
  v_bis := now() + case when v_werkstatt then interval '2 hours' when p_merken then interval '30 days' else interval '12 hours' end;
  insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) values (werkstatt_intern.portal_pruefwert(s), k.id, werkstatt_intern.portal_pruefwert(k.portal_token), v_bis);
  return jsonb_build_object('ok', true, 'sitzung', s, 'bis', v_bis);
end $$;

create or replace function public.portal_abmelden(p_sitzung uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from werkstatt_intern.portal_sitzung where pruefwert = werkstatt_intern.portal_pruefwert(p_sitzung)
$$;

-- Alle Portal-Funktionen: nicht mehr der Link, sondern die Sitzung öffnet
do $$
declare f record; d text; offen text;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname like 'portal\_%'
             and p.proname not in ('portal_tor', 'portal_anmelden') and p.prosrc ~ 'portal_token\s*=\s*p_token' loop
    d := pg_get_functiondef(f.oid);
    execute regexp_replace(d, '(\mk\.)?\mportal_token\s*=\s*p_token', '\1id = werkstatt_intern.portal_kunde(p_token)', 'g');
  end loop;
  select string_agg(p.proname, ', ') into offen from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'portal\_%'
     and p.proname not in ('portal_tor', 'portal_anmelden') and pg_get_function_identity_arguments(p.oid) like '%p_token uuid%' and p.prosrc !~ 'werkstatt_intern\.portal_kunde\(p_token\)';
  if offen is not null then raise exception '118: ohne Nachweis erreichbar: %', offen; end if;
end $$;

-- Freigabe-Link: ohne Namen, Foto nur solange der Link gilt
do $$
declare d text := pg_get_functiondef('public.freigabe_lesen(uuid)'::regprocedure); neu text;
begin
  neu := regexp_replace(d, E'\\n\\s*''kunde'', k\\.anzeigename,', '');
  neu := regexp_replace(neu, E'\\n\\s*''entschieden_von'', fr\\.entschieden_von,', '');
  neu := regexp_replace(neu, 'where id = fr\.foto_id\)', 'where id = fr.foto_id and fr.gueltig_bis > now())');
  if neu ~ 'anzeigename|entschieden_von' or neu !~ 'foto_id and fr\.gueltig_bis' then raise exception '118: freigabe_lesen hat eine unerwartete Fassung'; end if;
  if neu <> d then execute neu; end if;
end $$;

revoke all on function public.portal_tor(uuid), public.portal_anmelden(uuid, text, text, text, boolean), public.portal_abmelden(uuid) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  alter table werkstatt_intern.portal_sitzung enable row level security;
  alter table werkstatt_intern.portal_versuch enable row level security;
  revoke all on werkstatt_intern.portal_sitzung, werkstatt_intern.portal_versuch from anon, authenticated, service_role;
  revoke all on function werkstatt_intern.portal_pruefwert(uuid), werkstatt_intern.portal_kunde(uuid), werkstatt_intern.hausnummer(text), werkstatt_intern.portal_arten(uuid), werkstatt_intern.portal_werkstatt() from anon, authenticated, service_role;
  grant execute on function public.portal_tor(uuid), public.portal_anmelden(uuid, text, text, text, boolean), public.portal_abmelden(uuid) to anon, authenticated, service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
