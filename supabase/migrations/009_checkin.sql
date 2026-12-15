-- =====================================================================
--  Check-in (Fahrzeugannahme), Fotos und digitale Freigabe durch den Kunden
--  * Annahmeprotokoll am Auftrag: Tank, Warnleuchten, Schlüssel, Kostengrenze …
--  * Nach der Unterschrift ist das Annahmeprotokoll nicht mehr änderbar
--  * Fotos je Auftrag (Annahme, Schäden, Tacho, Freigabe, Fertig)
--  * Freigabe-Link: Kunde gibt Zusatzarbeiten ohne Anmeldung frei
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table auftrag add column if not exists tank smallint check (tank between 0 and 8);   -- Achtel
alter table auftrag add column if not exists warnleuchten text[] not null default '{}';
alter table auftrag add column if not exists schluessel_fach text;
alter table auftrag add column if not exists felgenschloss boolean;
alter table auftrag add column if not exists serviceheft boolean;
alter table auftrag add column if not exists wertsachen text;
alter table auftrag add column if not exists kostengrenze numeric(12,2);
alter table auftrag add column if not exists abholung timestamptz;
alter table auftrag add column if not exists kontakt_weg text;            -- telefon, sms, whatsapp, email
alter table auftrag add column if not exists unterschrift text;           -- PNG als data-URL
alter table auftrag add column if not exists unterschrift_name text;
alter table auftrag add column if not exists unterschrieben_am timestamptz;
alter table auftrag add column if not exists benachrichtigt_am timestamptz;  -- „Fahrzeug abholbereit“

-- Annahmeprotokoll nach Unterschrift einfrieren
create or replace function trg_annahme_schutz() returns trigger
language plpgsql as $$
begin
  if old.unterschrieben_am is not null and (
       new.unterschrift is distinct from old.unterschrift
    or new.unterschrift_name is distinct from old.unterschrift_name
    or new.unterschrieben_am is distinct from old.unterschrieben_am
    or new.tank is distinct from old.tank
    or new.warnleuchten is distinct from old.warnleuchten
    or new.felgenschloss is distinct from old.felgenschloss
    or new.serviceheft is distinct from old.serviceheft
    or new.wertsachen is distinct from old.wertsachen
    or new.kostengrenze is distinct from old.kostengrenze
    or new.kundenwunsch is distinct from old.kundenwunsch
    or new.km_stand is distinct from old.km_stand) then
    raise exception 'Das Annahmeprotokoll ist unterschrieben und kann nicht mehr geändert werden. Änderungen bitte als interne Notiz oder Freigabe.';
  end if;
  return new;
end $$;
drop trigger if exists auftrag_annahme_schutz on auftrag;
create trigger auftrag_annahme_schutz before update on auftrag
  for each row execute function trg_annahme_schutz();

create table if not exists auftrag_foto (
  id           uuid primary key default gen_random_uuid(),
  auftrag_id   uuid not null references auftrag(id),
  art          text not null default 'annahme' check (art in ('annahme', 'schaden', 'tacho', 'freigabe', 'fertig', 'sonstiges')),
  bild         text not null,                 -- JPEG als data-URL (verkleinert)
  x            numeric(5,2),                  -- Position auf der Fahrzeugskizze in %
  y            numeric(5,2),
  notiz        text,
  erstellt_am  timestamptz not null default now(),
  erstellt_von text not null default app_benutzer()
);
create index if not exists auftrag_foto_auftrag_idx on auftrag_foto (auftrag_id, erstellt_am);

-- Fotos aus einem unterschriebenen Annahmeprotokoll nicht mehr löschen
create or replace function trg_foto_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and (new.bild is distinct from old.bild or new.auftrag_id is distinct from old.auftrag_id) then
    raise exception 'Fotos können nicht ausgetauscht werden.';
  end if;
  if old.art in ('annahme', 'schaden', 'tacho')
     and exists (select 1 from auftrag a where a.id = old.auftrag_id and a.unterschrieben_am is not null and a.unterschrieben_am > old.erstellt_am) then
    raise exception 'Dieses Foto gehört zum unterschriebenen Annahmeprotokoll und bleibt erhalten.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists auftrag_foto_schutz on auftrag_foto;
create trigger auftrag_foto_schutz before update or delete on auftrag_foto
  for each row execute function trg_foto_schutz();

create table if not exists freigabe (
  id              uuid primary key default gen_random_uuid(),
  token           uuid not null unique default gen_random_uuid(),
  auftrag_id      uuid not null references auftrag(id),
  text            text not null,
  betrag_netto    numeric(12,2) not null check (betrag_netto >= 0),
  ust_satz        numeric(5,2) not null default 19,
  foto_id         uuid references auftrag_foto(id),
  status          text not null default 'offen' check (status in ('offen', 'freigegeben', 'abgelehnt', 'zurueckgezogen')),
  entschieden_am  timestamptz,
  entschieden_von text,                       -- Name, den der Kunde eingibt
  gueltig_bis     timestamptz not null default now() + interval '14 days',
  position_id     uuid references auftragsposition(id),
  erstellt_am     timestamptz not null default now(),
  erstellt_von    text not null default app_benutzer()
);
create index if not exists freigabe_auftrag_idx on freigabe (auftrag_id);

-- Entscheidung des Kunden ist endgültig
create or replace function trg_freigabe_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Freigaben werden nicht gelöscht (Nachweis). Offene Anfrage stattdessen zurückziehen.'; end if;
  if old.status <> 'offen' then raise exception 'Die Freigabe ist bereits entschieden.'; end if;
  if new.text is distinct from old.text or new.betrag_netto is distinct from old.betrag_netto
     or new.ust_satz is distinct from old.ust_satz or new.token is distinct from old.token or new.auftrag_id is distinct from old.auftrag_id then
    raise exception 'Eine verschickte Freigabe-Anfrage kann nicht geändert werden. Bitte zurückziehen und neu anfragen.';
  end if;
  return new;
end $$;
drop trigger if exists freigabe_schutz on freigabe;
create trigger freigabe_schutz before update or delete on freigabe
  for each row execute function trg_freigabe_schutz();

do $$
declare t text;
begin
  foreach t in array array['auftrag_foto', 'freigabe'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Öffentliche Funktionen für den Freigabe-Link (ohne Anmeldung).
-- Zugriff nur über das zufällige Token, nur Lesen dieser einen Anfrage.
-- ---------------------------------------------------------------------
create or replace function freigabe_lesen(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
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
  where fr.token = p_token
$$;

create or replace function freigabe_entscheiden(p_token uuid, p_ok boolean, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  fr freigabe;
  a  auftrag;
  v_pos int;
  v_pid uuid;
begin
  select * into fr from freigabe where token = p_token for update;
  if not found then raise exception 'Freigabe nicht gefunden'; end if;
  if fr.status <> 'offen' then raise exception 'Diese Anfrage wurde bereits beantwortet.'; end if;
  if fr.gueltig_bis < now() then raise exception 'Der Link ist abgelaufen. Bitte rufen Sie uns an.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Bitte Ihren Namen eingeben.'; end if;
  select * into a from auftrag where id = fr.auftrag_id;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag ist bereits abgeschlossen.'; end if;

  if p_ok then
    select coalesce(max(pos), 0) + 1 into v_pos from auftragsposition where auftrag_id = a.id;
    insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
    values (a.id, v_pos, fr.text || ' (freigegeben am ' || to_char(now() at time zone 'Europe/Berlin', 'DD.MM.YYYY') || ')', 1, 'pausch.', fr.betrag_netto, fr.ust_satz)
    returning id into v_pid;
  end if;

  update freigabe set status = case when p_ok then 'freigegeben' else 'abgelehnt' end,
         entschieden_am = now(), entschieden_von = left(trim(p_name), 100), position_id = v_pid
   where id = fr.id;
  return freigabe_lesen(p_token);
end $$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table auftrag_foto enable row level security;
    alter table freigabe enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'auftrag_foto' and policyname = 'auftrag_foto_angemeldet') then
      create policy auftrag_foto_angemeldet on auftrag_foto for all to authenticated using (true) with check (true);
    end if;
    if not exists (select 1 from pg_policies where tablename = 'freigabe' and policyname = 'freigabe_angemeldet') then
      create policy freigabe_angemeldet on freigabe for all to authenticated using (true) with check (true);
    end if;
    revoke all on auftrag_foto, freigabe from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function freigabe_lesen(uuid), freigabe_entscheiden(uuid, boolean, text) from public;
    grant execute on function freigabe_lesen(uuid), freigabe_entscheiden(uuid, boolean, text) to anon, authenticated;
  end if;
end $$;

-- Versandprotokoll auch für Nachrichten zum Auftrag (Annahme, Freigabe, abholbereit)
alter table rechnung_versand add column if not exists auftrag_id uuid references auftrag(id);
alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'test', 'annahme', 'freigabe', 'abholbereit'));
