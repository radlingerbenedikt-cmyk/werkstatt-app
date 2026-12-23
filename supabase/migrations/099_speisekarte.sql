-- =====================================================================
--  099: Speisekarte – feste Arbeiten und Kleinigkeiten mit Nummer, per Scanner in den Auftrag
--    1. paket.nr (1–999, eindeutig) und paket.gruppe (arbeit, erschwernis, kleinigkeit)
--    2. scan_buchen(): S-12 bzw. 12 = Nummer der Karte, sonst EAN / Artikelnummer / Herstellernummer.
--       Dieselbe Buchung (p_id) zählt nur einmal, auch wenn das Handy sie ohne Netz zweimal schickt.
--    3. scan_zurueck() nimmt eine Buchung zurück, scan_liste() zeigt die letzten.
--  Der Verlauf (wer, was, welcher Auftrag) wird nach 90 Tagen gelöscht. Mehrfach ausführbar.
-- =====================================================================
alter table paket add column if not exists nr int;
alter table paket add column if not exists gruppe text not null default 'arbeit';
alter table paket drop constraint if exists paket_nr_check;
alter table paket add constraint paket_nr_check check (nr between 1 and 999);
alter table paket drop constraint if exists paket_gruppe_check;
alter table paket add constraint paket_gruppe_check check (gruppe in ('arbeit', 'erschwernis', 'kleinigkeit'));
create unique index if not exists paket_nr_uidx on paket (nr);

-- Neue Textspalte in die Regel aus 079 (Längen) aufnehmen
do $$
declare alt text;
begin
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.paket'::regclass and conname = 'eingaben_gueltig';
  if alt is null or alt like '%gruppe%' then return; end if;
  alter table paket drop constraint eingaben_gueltig;
  execute format('alter table paket add constraint eingaben_gueltig check ((%s) and length(gruppe) <= 100000)', alt);
end $$;

create table if not exists werkstatt_intern.scan_buchung (
  id uuid primary key, auftrag_id uuid not null references public.auftrag(id) on delete cascade, text text not null,
  positionen jsonb not null, zurueck_am timestamptz, erfasst_von text, erstellt_am timestamptz not null default now());
create index if not exists scan_buchung_zeit_idx on werkstatt_intern.scan_buchung (erstellt_am);
create index if not exists scan_buchung_auftrag_idx on werkstatt_intern.scan_buchung (auftrag_id);

create or replace function public.scan_buchen(p_id uuid, p_auftrag uuid, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  c text := upper(btrim(coalesce(p_code, ''))); a auftrag; pk paket; ar artikel; p auftragsposition; b record;
  v_nr int; v_max int; v_text text; v_neu uuid[]; v_pos jsonb; v_da uuid; v_anzahl int;
begin
  if to_regprocedure('auth.uid()') is not null and not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if p_id is null or c = '' or length(c) > 80 then raise exception 'Kein gültiger Code'; end if;
  select * into a from auftrag where id = p_auftrag for no key update;   -- gleichzeitige Scans stellen sich an
  if not found then raise exception 'Auftrag nicht gefunden'; end if;
  select * into b from werkstatt_intern.scan_buchung where id = p_id;
  if found then
    if b.auftrag_id <> p_auftrag then raise exception 'Diese Buchung gehört zu einem anderen Auftrag'; end if;
    return jsonb_build_object('id', b.id, 'text', b.text, 'schon', true);
  end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag % ist schon abgeschlossen', a.auftragsnr; end if;
  select coalesce(max(pos), 0) into v_max from auftragsposition where auftrag_id = a.id;

  if c ~ '^(S-?)?[0-9]{1,3}$' then
    v_nr := regexp_replace(c, '[^0-9]', '', 'g')::int;
    select * into pk from paket where nr = v_nr and aktiv;
  end if;
  if pk.id is not null then
    perform paket_einfuegen(a.id, pk.id);
    v_text := pk.name;
  elsif c ~ '^S-?[0-9]{1,3}$' then
    raise exception 'Nummer % steht nicht auf der Speisekarte', v_nr;
  else
    select * into ar from artikel where aktiv and upper(ean) in (c, '0' || c) or aktiv and upper(artikelnr) = c order by upper(artikelnr) = c limit 1;
    if ar.id is null then
      select count(*) into v_anzahl from artikel where aktiv and upper(herstellernr) = c;
      if v_anzahl > 1 then raise exception 'Zu „%“ gibt es mehrere Artikel. Bitte im Auftrag auswählen.', c; end if;
      select * into ar from artikel where aktiv and upper(herstellernr) = c;
    end if;
    if ar.id is null then raise exception 'Nichts gefunden zu „%“', c; end if;
    insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
    values (a.id, v_max + 1, ar.id, ar.bezeichnung, 1, ar.einheit, coalesce(vk_preis(ar.id, a.kunde_id), ar.vk_netto, 0), ar.ek_netto, ar.ust_satz);
    v_text := ar.bezeichnung;
  end if;

  select array_agg(id), jsonb_agg(jsonb_build_object('id', id, 'menge', menge)) into v_neu, v_pos from auftragsposition where auftrag_id = a.id and pos > v_max;
  if v_neu is null then raise exception '„%“ ist leer. Bitte bei den Paketen einen Inhalt oder Festpreis eintragen.', v_text; end if;
  -- Einzelne Zeile, die es genauso schon gibt: Menge erhöhen statt zweite Zeile
  if cardinality(v_neu) = 1 then
    select * into p from auftragsposition where id = v_neu[1];
    select x.id into v_da from auftragsposition x where x.auftrag_id = a.id and x.id <> p.id and x.bezeichnung = p.bezeichnung and x.einheit = p.einheit
       and x.artikel_id is not distinct from p.artikel_id and x.einzelpreis_netto = p.einzelpreis_netto and x.ust_satz = p.ust_satz
       and x.ek_netto is not distinct from p.ek_netto and coalesce(x.rabatt_prozent, 0) = 0 and x.menge > 0 order by x.pos limit 1;
    if v_da is not null then
      delete from auftragsposition where id = p.id;
      update auftragsposition set menge = menge + p.menge where id = v_da;
      v_pos := jsonb_build_array(jsonb_build_object('id', v_da, 'menge', p.menge));
    end if;
  end if;
  delete from werkstatt_intern.scan_buchung where erstellt_am < now() - interval '90 days';
  insert into werkstatt_intern.scan_buchung (id, auftrag_id, text, positionen, erfasst_von) values (p_id, a.id, v_text, v_pos, app_benutzer());
  return jsonb_build_object('id', p_id, 'text', v_text, 'schon', false);
end $$;

create or replace function public.scan_zurueck(p_id uuid) returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare b werkstatt_intern.scan_buchung; z jsonb; v_menge numeric; v_status text;
begin
  if to_regprocedure('auth.uid()') is not null and not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  select * into b from werkstatt_intern.scan_buchung where id = p_id;
  if not found then raise exception 'Diese Buchung gibt es nicht mehr'; end if;
  select status::text into v_status from auftrag where id = b.auftrag_id for no key update;
  select * into b from werkstatt_intern.scan_buchung where id = p_id for update;
  if b.zurueck_am is not null then return b.text; end if;
  if v_status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag ist schon abgeschlossen'; end if;
  for z in select * from jsonb_array_elements(b.positionen) loop
    select menge into v_menge from auftragsposition where id = (z ->> 'id')::uuid and auftrag_id = b.auftrag_id;
    continue when v_menge is null;   -- im Büro schon gelöscht
    if v_menge <= (z ->> 'menge')::numeric then delete from auftragsposition where id = (z ->> 'id')::uuid;
    else update auftragsposition set menge = menge - (z ->> 'menge')::numeric where id = (z ->> 'id')::uuid; end if;
  end loop;
  update werkstatt_intern.scan_buchung set zurueck_am = now() where id = p_id;
  return b.text;
end $$;

create or replace function public.scan_liste() returns table (id uuid, auftrag_id uuid, text text, erstellt_am timestamptz, zurueck boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('auth.uid()') is not null and not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  return query select b.id, b.auftrag_id, b.text, b.erstellt_am, b.zurueck_am is not null from werkstatt_intern.scan_buchung b
    where b.erstellt_am > now() - interval '24 hours' order by b.erstellt_am desc limit 30;
end $$;

revoke all on werkstatt_intern.scan_buchung from public;
revoke all on function public.scan_buchen(uuid, uuid, text), public.scan_zurueck(uuid), public.scan_liste() from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on werkstatt_intern.scan_buchung from anon, authenticated;
  revoke all on function public.scan_buchen(uuid, uuid, text), public.scan_zurueck(uuid), public.scan_liste() from anon, service_role;
  grant execute on function public.scan_buchen(uuid, uuid, text), public.scan_zurueck(uuid), public.scan_liste() to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
