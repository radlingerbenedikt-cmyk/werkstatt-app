-- =====================================================================
--  068: Impressum, Widerruf und Vertragsbestätigung
--   1. Impressum (§ 5 DDG) für die öffentlichen Seiten aus den Firmendaten
--   2. Online-Widerruf (§ 356a BGB) mit Eingangsbestätigung
--   3. Online-Freigabe: Wunsch nach sofortigem Beginn wird festgehalten,
--      der Kunde bekommt Vertrag und Widerrufsbelehrung per E-Mail
--  2 und 3 sind ausgeschaltet, bis sie in der App unter Datenschutz eingeschaltet
--  werden (firma.widerruf_online). Die Texte vorher rechtlich prüfen lassen.
--  Benötigt 067. Mehrfach ausführbar.
-- =====================================================================
alter table firma add column if not exists impressum_zusatz text;
alter table firma add column if not exists schlichtung text check (schlichtung in ('nein', 'ja'));
alter table firma add column if not exists schlichtung_stelle text;
alter table firma add column if not exists widerruf_online boolean not null default false;
alter table firma add column if not exists kunden_url text check (kunden_url ~ '^https?://[^[:space:]]+$');

-- Was zu einer online erteilten Freigabe gehört (freigabe selbst ist nach der Entscheidung unveränderbar)
create table if not exists freigabe_vertrag (
  freigabe_id    uuid primary key references freigabe(id),
  sofort_beginn  boolean not null default false,
  frist_bis      date not null,
  bestaetigt_am  timestamptz,
  erstellt_am    timestamptz not null default now()
);

create table if not exists widerruf (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(btrim(name)) between 1 and 100),
  vertrag        text not null check (length(btrim(vertrag)) between 1 and 300),
  email          text,
  freigabe_id    uuid unique references freigabe(id),
  kunde_id       uuid references kunde(id),
  eingang_am     timestamptz not null default now(),
  bestaetigt_am  timestamptz,
  status         text not null default 'offen' check (status in ('offen', 'erledigt')),
  ergebnis       text check (length(ergebnis) <= 2000),
  erledigt_am    timestamptz
);
create index if not exists widerruf_eingang_idx on widerruf (eingang_am desc);

create or replace function trg_widerruf() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status = 'erledigt' and new.kunde_id is not distinct from old.kunde_id and new.name = old.name then
    raise exception 'Der Widerruf ist abgeschlossen und bleibt als Nachweis unverändert.';
  end if;
  if new.status = 'erledigt' and old.status <> 'erledigt' then
    if nullif(btrim(coalesce(new.ergebnis, '')), '') is null then raise exception 'Bitte eintragen, wie der Widerruf erledigt wurde.'; end if;
    new.erledigt_am := now();
  end if;
  return new;
end $$;
drop trigger if exists widerruf_regeln on widerruf;
create trigger widerruf_regeln before update on widerruf for each row execute function trg_widerruf();

-- Kunde wird anonymisiert (067): Name und Adresse auch aus dem Widerruf entfernen
create or replace function werkstatt_intern.trg_widerruf_anonym() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.anonymisiert_am is null and new.anonymisiert_am is not null then
    update widerruf set name = 'gelöscht', email = null where kunde_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists kunde_widerruf_anonym on kunde;
create trigger kunde_widerruf_anonym after update of anonymisiert_am on kunde for each row execute function werkstatt_intern.trg_widerruf_anonym();

-- Jede online erteilte Freigabe eines Privatkunden bekommt ihren Vertragssatz, auch über eine alte App-Fassung
create or replace function werkstatt_intern.trg_freigabe_vertrag() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.status = 'offen' and new.status = 'freigegeben' and exists (select 1 from firma where id = 1 and widerruf_online)
     and exists (select 1 from auftrag a join kunde k on k.id = a.kunde_id where a.id = new.auftrag_id and k.typ = 'privat') then
    insert into freigabe_vertrag (freigabe_id, frist_bis) values (new.id, (now() at time zone 'Europe/Berlin')::date + 14) on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists freigabe_vertrag_anlegen on freigabe;
create trigger freigabe_vertrag_anlegen after update of status on freigabe for each row execute function werkstatt_intern.trg_freigabe_vertrag();

-- ---------- Öffentlich ----------
-- Bewusst ohne Steuernummer und Bankverbindung
create or replace function impressum_angaben() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('name', f.name, 'inhaber', f.inhaber, 'geschaeftsfuehrer', f.geschaeftsfuehrer, 'strasse', f.strasse, 'plz', f.plz, 'ort', f.ort,
    'telefon', f.telefon, 'email', f.email, 'ust_id', f.ust_id, 'handelsregister', f.handelsregister, 'zusatz', f.impressum_zusatz,
    'schlichtung', f.schlichtung, 'schlichtung_stelle', f.schlichtung_stelle, 'widerruf', f.widerruf_online, 'url', f.kunden_url) from firma f where f.id = 1
$$;

create or replace function freigabe_vertrag_lesen(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'aktiv', v.freigabe_id is not null or (fr.status = 'offen' and f.widerruf_online and k.typ = 'privat'),
    'sofort_beginn', v.sofort_beginn, 'frist_bis', v.frist_bis, 'bestaetigt', v.bestaetigt_am is not null,
    'hat_email', nullif(btrim(k.email), '') is not null, 'widerrufen_am', w.eingang_am, 'widerruf_id', w.id)
  from freigabe fr join auftrag a on a.id = fr.auftrag_id join kunde k on k.id = a.kunde_id
  left join firma f on f.id = 1 left join freigabe_vertrag v on v.freigabe_id = fr.id left join widerruf w on w.freigabe_id = fr.id
  where fr.token = p_token
$$;

create or replace function freigabe_beauftragen(p_token uuid, p_name text, p_sofort boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform freigabe_entscheiden(p_token, true, p_name);
  update freigabe_vertrag set sofort_beginn = coalesce(p_sofort, false) where freigabe_id = (select id from freigabe where token = p_token);
  return freigabe_vertrag_lesen(p_token);
end $$;

-- Ein Widerruf wird immer angenommen; ob er berechtigt ist, prüft die Werkstatt
create or replace function widerruf_erklaeren(p_name text, p_vertrag text, p_email text, p_token uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare w widerruf; f uuid; k uuid; auftr uuid;
begin
  p_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  p_vertrag := btrim(regexp_replace(coalesce(p_vertrag, ''), '\s+', ' ', 'g'));
  p_email := btrim(coalesce(p_email, ''));
  if length(p_name) not between 1 and 100 then raise exception 'Bitte Ihren Namen eingeben.'; end if;
  if length(p_vertrag) not between 1 and 300 then raise exception 'Bitte angeben, welchen Vertrag Sie widerrufen (höchstens 300 Zeichen).'; end if;
  if length(p_email) > 200 or p_email !~ '^[^[:space:]@<>(),;:"]+@[^[:space:]@<>(),;:"]+\.[^[:space:]@<>(),;:".]{2,}$' then raise exception 'Bitte eine gültige E-Mail-Adresse für die Bestätigung eingeben.'; end if;
  -- Die Bestätigung enthält diese Angaben: keine Links, damit das Formular nicht für Werbemails taugt
  if p_name || ' ' || p_vertrag ~* '(https?:|www\.|://)' then raise exception 'Bitte keine Internetadressen eintragen.'; end if;

  if p_token is not null then
    select fr.id, a.kunde_id, a.id into f, k, auftr from freigabe fr join auftrag a on a.id = fr.auftrag_id where fr.token = p_token and fr.status = 'freigegeben';
  end if;
  if f is not null then
    select * into w from widerruf where freigabe_id = f;
    if found then return jsonb_build_object('id', w.id, 'eingang_am', w.eingang_am); end if;
  elsif (select count(*) from widerruf where lower(email) = lower(p_email) and eingang_am > now() - interval '1 hour') >= 5
     or (select count(*) from widerruf where freigabe_id is null and eingang_am > now() - interval '1 hour') >= 30 then
    raise exception 'Gerade sind zu viele Anfragen eingegangen. Bitte widerrufen Sie per E-Mail oder Telefon.';
  end if;
  insert into widerruf (name, vertrag, email, freigabe_id, kunde_id) values (p_name, p_vertrag, p_email, f, k) returning * into w;
  insert into meldung (art, titel, text, link) values ('widerruf', '⚠️ Widerruf eingegangen', left(p_name || ': ' || p_vertrag, 140), '#/datenschutz?r=widerruf');
  delete from widerruf where status = 'erledigt' and erledigt_am < now() - interval '4 years';
  return jsonb_build_object('id', w.id, 'eingang_am', w.eingang_am);
end $$;

-- ---------- Nur für die Edge Function kunden-bestaetigung (Service-Schlüssel) ----------
-- Liefert die Angaben genau einmal; schlägt der Versand fehl, gibt bestaetigung_freigeben sie wieder frei.
create or replace function bestaetigung_holen(p_art text, p_schluessel uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare j jsonb; i uuid;
begin
  if p_art = 'widerruf' then
    update widerruf set bestaetigt_am = now() where id = p_schluessel and bestaetigt_am is null and status = 'offen' and email is not null
      and eingang_am > now() - interval '1 day' returning jsonb_build_object('an', email, 'name', name, 'vertrag', vertrag, 'eingang_am', eingang_am) into j;
  elsif p_art = 'auftrag' then
    select fr.id into i from freigabe fr where fr.token = p_schluessel;
    update freigabe_vertrag v set bestaetigt_am = now() from freigabe fr join auftrag a on a.id = fr.auftrag_id join kunde k on k.id = a.kunde_id left join fahrzeug fz on fz.id = a.fahrzeug_id
     where v.freigabe_id = i and fr.id = i and v.bestaetigt_am is null and v.erstellt_am > now() - interval '1 day' and nullif(btrim(k.email), '') is not null
     returning jsonb_build_object('an', btrim(k.email), 'name', fr.entschieden_von, 'text', fr.text, 'brutto', round(fr.betrag_netto * (1 + fr.ust_satz / 100), 2), 'ust_satz', fr.ust_satz,
       'auftragsnr', a.auftragsnr, 'kennzeichen', fz.kennzeichen, 'am', fr.entschieden_am, 'sofort_beginn', v.sofort_beginn, 'token', fr.token) into j;
  else raise exception 'Unbekannte Bestätigung'; end if;
  if j is null then return null; end if;
  return j || jsonb_build_object('firma', impressum_angaben());
end $$;

create or replace function bestaetigung_freigeben(p_art text, p_schluessel uuid) returns void
language sql volatile security definer set search_path = public, pg_temp as $$
  update widerruf set bestaetigt_am = null where p_art = 'widerruf' and id = p_schluessel and status = 'offen';
  update freigabe_vertrag set bestaetigt_am = null where p_art = 'auftrag' and freigabe_id = (select id from freigabe where token = p_schluessel);
$$;

-- ---------- Rechte ----------
revoke all on function trg_widerruf(), impressum_angaben(), freigabe_vertrag_lesen(uuid), freigabe_beauftragen(uuid, text, boolean), widerruf_erklaeren(text, text, text, uuid),
  bestaetigung_holen(text, uuid), bestaetigung_freigeben(text, uuid) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function trg_widerruf(), bestaetigung_holen(text, uuid), bestaetigung_freigeben(text, uuid) from anon, authenticated;
  grant execute on function trg_widerruf() to authenticated, service_role;
  grant execute on function bestaetigung_holen(text, uuid), bestaetigung_freigeben(text, uuid) to service_role;
  grant execute on function impressum_angaben(), freigabe_vertrag_lesen(uuid), freigabe_beauftragen(uuid, text, boolean), widerruf_erklaeren(text, text, text, uuid) to anon, authenticated, service_role;
  foreach t in array array['freigabe_vertrag', 'widerruf'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  grant update (bestaetigt_am, status, ergebnis) on widerruf to authenticated;
  grant update (bestaetigt_am) on freigabe_vertrag to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
