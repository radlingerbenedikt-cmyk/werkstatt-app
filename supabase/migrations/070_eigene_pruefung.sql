-- =====================================================================
--  070: Zweite Reihe
--   1. Interne Funktionen mit erhöhten Rechten prüfen das Konto selbst. Bisher hing das allein
--      an der Vorprüfung der API (054): War die nicht aktiv, konnte ein nicht freigeschaltetes
--      Konto z. B. Rechnungen festschreiben oder Bonuspunkte buchen.
--   2. Wer etwas erfasst hat und wann, setzt die Datenbank. Bisher konnte ein Konto bei
--      Zahlungen, Lagerbewegungen usw. einen fremden Namen oder ein altes Datum mitschicken.
--   3. Meldungen (auch Sicherheitsalarme) sind nicht mehr löschbar oder veränderbar;
--      Sicherungen protokollieren nur Chefs.
--   4. Alte Freigabe-Links laufen ab: 180 Tage nach Fristende zeigen sie nichts mehr.
--   5. Bewertungslink nur mit https, App-Adresse ohne https nur auf dem eigenen Rechner.
--   6. Alarm, wenn sich ein Konto nach über 90 Tagen Pause wieder anmeldet.
--   7. Obergrenzen auch für Push-Nachrichten und Postfach-Abruf.
--  Benötigt 069. Nach erneutem Ausführen einer älteren Migration auch 070 wiederholen.
--  Mehrfach ausführbar.
-- =====================================================================

-- ---------- 1. Eigene Prüfung ----------
create or replace function werkstatt_intern.nur_freigeschaltet() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') = 'authenticated' and not public.ist_mitarbeiter() then
    raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet';
  end if;
end $$;
revoke all on function werkstatt_intern.nur_freigeschaltet() from public;

do $$
declare f record; neu text;
begin
  for f in select p.oid, p.prosrc, l.lanname, p.proname from pg_proc p join pg_language l on l.oid = p.prolang
     where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prosrc !~ 'nur_freigeschaltet'
       and p.proname in ('naechste_nummer', 'rechnung_festschreiben', 'uebergabe_erfassen', 'bonus_teilnahme', 'bonus_buchen', 'bonus_stand', 'technik_erfassen', 'wartung_erfassen',
                         'betriebsstoff_erfassen', 'technikarchiv_erfassen', 'office_erfassen', 'office_status', 'planung_speichern')
  loop
    neu := case when f.lanname = 'sql' then E'\n  select werkstatt_intern.nur_freigeschaltet();' || f.prosrc
                else regexp_replace(f.prosrc, '\mbegin\M', E'begin\n  perform werkstatt_intern.nur_freigeschaltet();', 'i') end;
    if neu = f.prosrc then raise exception '070: % konnte nicht ergänzt werden', f.proname; end if;
    execute replace(pg_get_functiondef(f.oid), f.prosrc, neu);
  end loop;
end $$;

-- ---------- 2. Urheber und Zeitpunkt ----------
create or replace function trg_urheber() returns trigger
language plpgsql set search_path = public as $$
declare sp text := tg_argv[0]; n jsonb; ich text;
begin
  if current_user <> 'authenticated' then return new; end if;   -- Datenbankfunktionen und Dienste setzen den Namen selbst
  n := to_jsonb(new); ich := app_benutzer();
  if tg_op = 'INSERT' then
    n := jsonb_build_object(sp, ich);
    if tg_nargs > 1 then n := n || jsonb_build_object(tg_argv[1], now()); end if;
    return jsonb_populate_record(new, n);
  end if;
  if n ->> sp is distinct from to_jsonb(old) ->> sp and n ->> sp is distinct from ich then
    return jsonb_populate_record(new, jsonb_build_object(sp, to_jsonb(old) ->> sp));
  end if;
  return new;
end $$;
do $$
declare t record;
begin
  for t in select c.table_name, c.column_name,
                  -- unveränderbare Aufzeichnungen: auch der Zeitpunkt kommt von der Datenbank
                  exists (select 1 from information_schema.columns z where z.table_schema = 'public' and z.table_name = c.table_name and z.column_name = 'erstellt_am')
                    and c.table_name in ('zahlung', 'lagerbewegung', 'rechnung_versand', 'datev_export', 'kunde_nachricht', 'einwilligung', 'datensicherung', 'datenschutz_vorgang', 'mahnung') as zeit
             from information_schema.columns c join information_schema.tables x using (table_schema, table_name)
            where c.table_schema = 'public' and x.table_type = 'BASE TABLE' and c.column_default like '%app_benutzer()%' and c.table_name not in ('audit_log', 'sicherheitsereignis')
  loop
    execute format('drop trigger if exists aa_urheber on public.%I', t.table_name);
    execute format('create trigger aa_urheber before insert or update on public.%I for each row execute function trg_urheber(%L%s)', t.table_name, t.column_name, case when t.zeit then ', ''erstellt_am''' else '' end);
  end loop;
end $$;

-- ---------- 4. Alte Freigabe-Links ----------
create or replace function freigabe_lesen(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'status', fr.status,
    'abgelaufen', fr.status = 'offen' and fr.gueltig_bis < now(),
    'text', fr.text,
    'netto', fr.betrag_netto,
    'brutto', round(fr.betrag_netto * (1 + fr.ust_satz / 100), 2),
    'ust_satz', fr.ust_satz,
    'entschieden_am', fr.entschieden_am,
    'entschieden_von', fr.entschieden_von,
    'foto', (select bild from auftrag_foto where id = fr.foto_id),
    'auftragsnr', a.auftragsnr,
    'kennzeichen', fz.kennzeichen,
    'fahrzeug', concat_ws(' ', fz.marke, fz.modell),
    'kunde', k.anzeigename,
    'firma', f.name,
    'telefon', f.telefon
  )
  from freigabe fr
  join auftrag a on a.id = fr.auftrag_id
  join kunde k on k.id = a.kunde_id
  left join fahrzeug fz on fz.id = a.fahrzeug_id
  left join firma f on true
  where fr.token = p_token and fr.gueltig_bis > now() - interval '180 days'
$$;

-- ---------- 5. Links ----------
-- NOT VALID: ein vorhandener alter Eintrag verhindert das Einspielen nicht
alter table firma drop constraint if exists firma_bewertung_link_https;
alter table firma add constraint firma_bewertung_link_https check (bewertung_link is null or bewertung_link = '' or bewertung_link ~* '^https://[^\s]+$') not valid;
alter table firma drop constraint if exists firma_kunden_url_https;
alter table firma add constraint firma_kunden_url_https check (kunden_url is null or kunden_url ~* '^(https://|http://(localhost|127\.0\.0\.1)([:/]|$))') not valid;

-- ---------- 6. Anmeldung nach langer Pause ----------
create or replace function werkstatt_intern.trg_neue_sitzung() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare m text; mail text; letzte timestamptz;
begin
  begin
    select email into mail from mitarbeiter_zugang where user_id = new.user_id;
    if not found then return null; end if;
    m := werkstatt_intern.geraet_merkmal(to_jsonb(new) ->> 'user_agent');
    select max(zuletzt) into letzte from werkstatt_intern.geraet where user_id = new.user_id;
    if letzte < now() - interval '90 days' then
      perform werkstatt_intern.ereignis('pause', 'Erste neue Anmeldung seit über 90 Tagen: ' || coalesce(mail, '?'), true);
    elsif letzte is not null and not exists (select 1 from werkstatt_intern.geraet where user_id = new.user_id and merkmal = m) then
      perform werkstatt_intern.ereignis('geraet', 'Anmeldung mit neuem Gerät oder Browser: ' || coalesce(mail, '?'), true);
    end if;
    insert into werkstatt_intern.geraet (user_id, merkmal) values (new.user_id, m) on conflict (user_id, merkmal) do update set zuletzt = now();
  exception when others then null; end;   -- darf eine Anmeldung nie verhindern
  return null;
end $$;

-- ---------- 7. Obergrenzen ----------
create or replace function public.verbrauch_buchen(p_art text) returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; je_stunde int; je_tag int; was text; h int; t int; std timestamptz := date_trunc('hour', now());
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  select x.s, x.d, x.w into je_stunde, je_tag, was from (values ('mail', 150, 400, 'E-Mails'), ('ki', 80, 400, 'KI-Abfragen'), ('push', 20, 60, 'Push-Nachrichten'), ('postfach', 30, 150, 'Postfach-Abrufe')) x(a, s, d, w) where x.a = p_art;
  if not found then raise exception 'Unbekannte Art: %', p_art; end if;
  insert into werkstatt_intern.verbrauch as v (user_id, art, stunde, anzahl) values (ich, p_art, std, 1)
    on conflict (user_id, art, stunde) do update set anzahl = v.anzahl + 1 returning anzahl into h;
  select sum(anzahl) into t from werkstatt_intern.verbrauch where user_id = ich and art = p_art and stunde > now() - interval '24 hours';
  if h <= je_stunde and t <= je_tag then return true; end if;
  if h = je_stunde + 1 or t = je_tag + 1 then
    perform werkstatt_intern.ereignis('grenze', 'Ungewöhnlich viele ' || was || ', gestoppt: ' || coalesce((select email from mitarbeiter_zugang where user_id = ich), '?'), true);
  end if;
  delete from werkstatt_intern.verbrauch where stunde < now() - interval '7 days';
  return false;
end $$;

-- ---------- 3. Meldungen und Sicherungsprotokoll; Rechte ----------
revoke all on function trg_urheber() from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function trg_urheber() from anon;
  grant execute on function trg_urheber() to authenticated, service_role;
  revoke insert, update, delete on meldung from authenticated;     -- entstehen nur in der Datenbank selbst
  revoke update, delete on datensicherung from authenticated;
  drop policy if exists datensicherung_nur_chef on datensicherung;
  create policy datensicherung_nur_chef on datensicherung as restrictive for insert to authenticated with check ((select public.ist_chef()));
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
