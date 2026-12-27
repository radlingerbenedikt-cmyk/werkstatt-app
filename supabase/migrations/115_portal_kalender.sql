-- =====================================================================
--  115: Kundenportal in mehreren Ansichten, Google Kalender im Terminplan
--    1. firma.portal_stil: welche Ansicht der Kunde sieht. Bisherige Portale bleiben „klassisch“.
--    2. Fremde Kalender werden nur gelesen. Die geheime Adresse liegt in werkstatt_intern und kommt über keine
--       Funktion wieder heraus, außer für die Edge Function „kalender-abrufen“ (Hauptschlüssel des Projekts).
--    3. Auf Wunsch sperrt ein Kalender die Online-Buchung: termin_frei meldet dann keinen freien Platz.
--    4. termin_slots mit p_tage = 0 (Prüfung bei jeder Buchung) rechnet nur noch den gewählten Tag, vorher alle Tage im Voraus.
--    5. portal_nachrichten_stand: Nachrichten holen, ohne sie als gelesen zu melden.
--  Benötigt 114. Mehrfach ausführbar.
-- =====================================================================
alter table firma add column if not exists portal_stil text not null default 'klassisch';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'firma_portal_stil_check') then
    alter table firma add constraint firma_portal_stil_check check (portal_stil in ('klassisch', 'kacheln', 'schlicht', 'markant'));
  end if;
end $$;
do $$ declare alt text; begin   -- auch in der Sammelregel aus 079
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.firma'::regclass and conname = 'eingaben_gueltig';
  if coalesce(alt, '') ~ 'portal_stil' then return; end if;
  if alt is not null then alter table firma drop constraint eingaben_gueltig; end if;
  execute format('alter table firma add constraint eingaben_gueltig check (%s length(portal_stil) <= 20) not valid', case when alt is null then '' else '(' || alt || ') and' end);
  begin
    alter table firma validate constraint eingaben_gueltig;
  exception when check_violation then raise notice '115: Regel für firma gilt erst für neue Eingaben';
  end;
end $$;

/* Nur die Ansicht, und nur mit gültigem Link */
create or replace function public.portal_aussehen(p_token uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select f.portal_stil from firma f where exists (select 1 from kunde k where k.portal_token = p_token and k.portal_bis > now() and k.aktiv) limit 1
$$;

/* Nachrichten für die Kundenseite, ohne sie als gelesen zu melden: solange der Verlauf zugeklappt ist. „Gelesen“ setzt weiter portal_nachrichten */
create or replace function public.portal_nachrichten_stand(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'von', n.von, 'text', n.text, 'erstellt_am', n.erstellt_am, 'gelesen', n.gelesen_am is not null,
      'autor', case when n.von = 'werkstatt' then (select name from firma limit 1) else k.anzeigename end) order by n.erstellt_am) from nachricht n where n.kunde_id = k.id and n.kanal = 'kunde'), '[]')
    from kunde k where k.portal_token = p_token and k.portal_bis > now() and k.aktiv
$$;

create table if not exists werkstatt_intern.kalender_quelle (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (name = btrim(name) and length(name) between 1 and 60),
  adresse      text not null unique check (adresse ~ '^https://calendar\.google\.com/calendar/ical/[A-Za-z0-9%._+@-]{3,250}/(private-[A-Za-z0-9]{8,80}|public)/(basic|full)\.ics$'),
  nur_belegt   boolean not null default false,
  sperrt       boolean not null default false,
  aktiv        boolean not null default true,
  versucht_am  timestamptz,
  geholt_am    timestamptz,
  fehler       text check (length(fehler) <= 300),
  erstellt_am  timestamptz not null default now()
);
create table if not exists werkstatt_intern.kalender_termin (
  quelle       uuid not null references werkstatt_intern.kalender_quelle(id) on delete cascade,
  schluessel   text not null check (length(schluessel) <= 300),
  start        timestamptz not null check (isfinite(start)),
  ende         timestamptz not null check (isfinite(ende) and ende >= start),
  ganztags     boolean not null default false,
  titel        text not null check (length(titel) <= 200),
  ort          text not null default '' check (length(ort) <= 200),
  belegt       boolean not null default true,
  primary key (quelle, schluessel)
);
create index if not exists kalender_termin_zeit_idx on werkstatt_intern.kalender_termin (start, ende);

/* Für alle Mitarbeiter: welche Kalender es gibt und wie frisch sie sind, nie die Adresse */
create or replace function public.kalender_quellen() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'nur_belegt', k.nur_belegt, 'sperrt', k.sperrt, 'aktiv', k.aktiv, 'versucht_am', k.versucht_am,
      'geholt_am', k.geholt_am, 'fehler', k.fehler, 'anzahl', (select count(*) from werkstatt_intern.kalender_termin t where t.quelle = k.id)) order by k.erstellt_am, k.id), '[]')
    from werkstatt_intern.kalender_quelle k);
end $$;

create or replace function public.kalender_termine(p_von timestamptz, p_bis timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if p_von is null or p_bis is null or not p_bis > p_von or p_bis - p_von > interval '100 days' then raise exception 'Zeitraum ungültig.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.start, x.id), '[]') from (
    select t.quelle || '|' || t.schluessel as id, k.name as kalender, t.start, t.ende, t.ganztags, t.titel, t.ort, t.belegt, k.sperrt
      from werkstatt_intern.kalender_termin t join werkstatt_intern.kalender_quelle k on k.id = t.quelle
     where k.aktiv and t.start < p_bis and (t.ende > p_von or t.start >= p_von) order by t.start, t.schluessel limit 1500) x);
end $$;

/* Anlegen (p_id null) oder ändern. Adresse leer lassen: die alte bleibt */
create or replace function public.kalender_quelle_setzen(p_id uuid, p_name text, p_adresse text, p_nur_belegt boolean, p_sperrt boolean, p_aktiv boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); a text := nullif(btrim(coalesce(p_adresse, '')), ''); q werkstatt_intern.kalender_quelle;
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if not public.darf('einstellungen') then raise exception using errcode = '42501', message = 'Dafür fehlt das Recht „Einstellungen“.'; end if;
  if length(n) not between 1 and 60 then raise exception 'Bitte einen Namen mit höchstens 60 Zeichen eintragen.'; end if;
  if a is not null and a !~ '^https://calendar\.google\.com/calendar/ical/[A-Za-z0-9%._+@-]{3,250}/(private-[A-Za-z0-9]{8,80}|public)/(basic|full)\.ics$' then
    raise exception 'Das ist nicht die iCal-Adresse von Google. Sie beginnt mit https://calendar.google.com/calendar/ical/ und endet mit .ics'; end if;
  if p_id is null then
    if a is null then raise exception 'Bitte die geheime Adresse aus Google einfügen.'; end if;
    if (select count(*) from werkstatt_intern.kalender_quelle) >= 10 then raise exception 'Mehr als 10 Kalender gehen nicht.'; end if;
    begin
      insert into werkstatt_intern.kalender_quelle (name, adresse, nur_belegt, sperrt, aktiv) values (n, a, coalesce(p_nur_belegt, false), coalesce(p_sperrt, false), coalesce(p_aktiv, true));
    exception when unique_violation then raise exception 'Dieser Kalender ist schon verbunden.';
    end;
    perform werkstatt_intern.ereignis('kalender', 'Kalender verbunden: ' || n, false);
    return public.kalender_quellen();
  end if;
  select * into q from werkstatt_intern.kalender_quelle where id = p_id for update;
  if not found then raise exception 'Diesen Kalender gibt es nicht mehr.'; end if;
  begin
    update werkstatt_intern.kalender_quelle set name = n, adresse = coalesce(a, adresse), nur_belegt = coalesce(p_nur_belegt, nur_belegt), sperrt = coalesce(p_sperrt, sperrt), aktiv = coalesce(p_aktiv, aktiv),
      versucht_am = null, geholt_am = case when a is not null and a <> adresse then null else geholt_am end, fehler = null where id = p_id;
  exception when unique_violation then raise exception 'Dieser Kalender ist schon verbunden.';
  end;
  if a is not null and a <> q.adresse then delete from werkstatt_intern.kalender_termin where quelle = p_id;   -- Termine des alten Kalenders
  elsif p_nur_belegt then update werkstatt_intern.kalender_termin set titel = 'Belegt', ort = '' where quelle = p_id and (titel <> 'Belegt' or ort <> ''); end if;   -- sofort, nicht erst beim nächsten Abruf
  return public.kalender_quellen();
end $$;

create or replace function public.kalender_quelle_trennen(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare n text;
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if not public.darf('einstellungen') then raise exception using errcode = '42501', message = 'Dafür fehlt das Recht „Einstellungen“.'; end if;
  delete from werkstatt_intern.kalender_quelle where id = p_id returning name into n;
  if n is not null then perform werkstatt_intern.ereignis('kalender', 'Kalender getrennt: ' || n, false); end if;
  return public.kalender_quellen();
end $$;

/* Nur für die Edge Function: welche Kalender jetzt dran sind. Das Holen wird sofort vermerkt, zwei Aufrufe gleichzeitig fragen Google also nur einmal */
create or replace function public.kalender_faellig(p_sekunden int default 60) returns table (id uuid, adresse text)
language sql volatile security definer set search_path = public, pg_temp as $$
  update werkstatt_intern.kalender_quelle k set versucht_am = now()
   where k.aktiv and (k.versucht_am is null or k.versucht_am < now() - make_interval(secs => greatest(60, coalesce(p_sekunden, 60)))) returning k.id, k.adresse
$$;

/* Ergebnis eines Abrufs. Bei einem Fehler bleiben die alten Termine stehen */
create or replace function public.kalender_ablegen(p_quelle uuid, p_termine jsonb, p_fehler text default null) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare k werkstatt_intern.kalender_quelle; z int;
begin
  select * into k from werkstatt_intern.kalender_quelle where id = p_quelle for update;
  if not found or not k.aktiv or k.versucht_am is null then return 0; end if;   -- null: inzwischen geändert (z. B. neue Adresse), das Ergebnis gehört noch zum alten Stand
  if p_fehler is not null then update werkstatt_intern.kalender_quelle set fehler = left(p_fehler, 300) where id = p_quelle; return 0; end if;
  if jsonb_typeof(p_termine) is distinct from 'array' or jsonb_array_length(p_termine) > 2000 then raise exception 'Termine ungültig.'; end if;
  delete from werkstatt_intern.kalender_termin where quelle = p_quelle;
  insert into werkstatt_intern.kalender_termin (quelle, schluessel, start, ende, ganztags, titel, ort, belegt)
    select p_quelle, left(t.schluessel, 300), t.start, greatest(t.start, t.ende), coalesce(t.ganztags, false), case when k.nur_belegt then 'Belegt' else left(coalesce(nullif(t.titel, ''), '(ohne Titel)'), 200) end,
           case when k.nur_belegt then '' else left(coalesce(t.ort, ''), 200) end, coalesce(t.belegt, true)
      from jsonb_to_recordset(p_termine) t (schluessel text, start timestamptz, ende timestamptz, ganztags boolean, titel text, ort text, belegt boolean)
     where t.schluessel is not null and t.start is not null and t.ende is not null
    on conflict do nothing;
  get diagnostics z = row_count;
  update werkstatt_intern.kalender_quelle set geholt_am = now(), fehler = null where id = p_quelle;
  return z;
end $$;

/* Ein Kalender mit „sperrt“: In dieser Zeit ist online nichts frei. Als „verfügbar“ markierte Google-Termine zählen nicht */
create or replace function werkstatt_intern.kalender_gesperrt(p_von timestamptz, p_bis timestamptz) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from werkstatt_intern.kalender_termin t join werkstatt_intern.kalender_quelle k on k.id = t.quelle
    where k.aktiv and k.sperrt and t.belegt and t.start < p_bis and t.ende > p_von)
$$;
do $$
declare d text := pg_get_functiondef('public.termin_frei(timestamptz,int,text,uuid)'::regprocedure); neu text;
begin
  if d !~ 'kalender_gesperrt' then
    neu := regexp_replace(d, '(AS \$function\$)\s*select \(select count\(\*\) from hebebuehne', E'\\1\n  select case when werkstatt_intern.kalender_gesperrt(p_start, p_start + make_interval(mins => p_dauer)) then 0 else (select count(*) from hebebuehne');
    neu := regexp_replace(neu, '(> p_start\)::int)\s*(\$function\$)', E'\\1 end\n\\2');
    if neu !~ 'kalender_gesperrt' or neu !~ '::int end' then raise exception '115: termin_frei hat eine unerwartete Fassung'; end if;
    execute neu;
  end if;
end $$;

do $$
declare d text := pg_get_functiondef('public.termin_slots(uuid,date,int)'::regprocedure); neu text;
begin
  if d ~ 'p_tage <= 0' then return; end if;
  neu := replace(d, '    d := d + 1;', E'    exit when p_tage <= 0;   -- nur dieser eine Tag\n    d := d + 1;');
  if neu !~ 'p_tage <= 0' then raise exception '115: termin_slots hat eine unerwartete Fassung'; end if;
  execute neu;
end $$;

revoke all on function public.portal_aussehen(uuid), public.portal_nachrichten_stand(uuid), public.kalender_quellen(), public.kalender_termine(timestamptz, timestamptz), public.kalender_quelle_setzen(uuid, text, text, boolean, boolean, boolean), public.kalender_quelle_trennen(uuid),
  public.kalender_faellig(int), public.kalender_ablegen(uuid, jsonb, text), werkstatt_intern.kalender_gesperrt(timestamptz, timestamptz) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on werkstatt_intern.kalender_quelle, werkstatt_intern.kalender_termin from anon, authenticated, service_role;
  revoke all on function public.kalender_quellen(), public.kalender_termine(timestamptz, timestamptz), public.kalender_quelle_setzen(uuid, text, text, boolean, boolean, boolean), public.kalender_quelle_trennen(uuid),
    public.kalender_faellig(int), public.kalender_ablegen(uuid, jsonb, text), werkstatt_intern.kalender_gesperrt(timestamptz, timestamptz) from anon, authenticated, service_role;
  grant execute on function public.portal_aussehen(uuid), public.portal_nachrichten_stand(uuid) to anon, authenticated, service_role;
  grant execute on function public.kalender_quellen(), public.kalender_termine(timestamptz, timestamptz), public.kalender_quelle_setzen(uuid, text, text, boolean, boolean, boolean), public.kalender_quelle_trennen(uuid) to authenticated;
  grant execute on function public.kalender_faellig(int), public.kalender_ablegen(uuid, jsonb, text) to service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
