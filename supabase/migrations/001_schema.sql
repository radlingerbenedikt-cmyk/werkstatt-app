-- =====================================================================
--  WERKSTATT-SOFTWARE – Datenbankschema
--  PostgreSQL 15+ / Supabase
--
--  Grundprinzip: EINE Datenbank = EINE Firma.
--  Für den Partnerbetrieb wird eine eigene Supabase-Instanz mit demselben Schema
--  angelegt. So können die Firmen nie vermischt werden.
--
--  GoBD-Sicherungen direkt in der Datenbank (nicht nur in der Oberfläche):
--   * Festgeschriebene Rechnungen + Positionen: kein UPDATE/DELETE/TRUNCATE
--   * Korrektur nur per Storno-Rechnung
--   * Lückenlose Rechnungsnummern (Vergabe erst beim Festschreiben,
--     im selben Transaktionsblock -> Rollback = keine Lücke)
--   * Hash-Kette über alle Rechnungen (Manipulation wird erkennbar)
--   * Lagerbewegungen, Zahlungen, Audit-Log: nur anfügen
--   * Audit-Log über alle Stammdaten- und Belegänderungen
--   * Snapshots von Firma/Kunde/Fahrzeug beim Festschreiben
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Hilfsfunktionen
-- ---------------------------------------------------------------------

-- Aktueller Benutzer: bei Supabase die E-Mail aus dem Login-Token,
-- sonst der Datenbank-Benutzer.
create or replace function app_benutzer() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email',
    current_user::text)
$$;

-- ---------------------------------------------------------------------
-- 1. Aufzählungstypen
-- ---------------------------------------------------------------------
create type kundentyp          as enum ('privat', 'gewerbe');
create type artikelkategorie   as enum ('teil', 'oel', 'reifen', 'arbeit', 'fremdleistung', 'gebuehr', 'sonstiges');
create type bewegungsart       as enum ('wareneingang', 'verkauf', 'storno', 'inventur', 'korrektur', 'eigenverbrauch', 'retoure_lieferant');
create type auftragsstatus     as enum ('angenommen', 'in_arbeit', 'fertig', 'abgerechnet', 'storniert');
create type rechnungsstatus    as enum ('entwurf', 'festgeschrieben');
create type rechnungstyp       as enum ('rechnung', 'storno');
create type zahlart            as enum ('bar', 'karte', 'ueberweisung', 'verrechnung');
create type einlagerungsstatus as enum ('eingelagert', 'ausgelagert');

-- ---------------------------------------------------------------------
-- 2. Firma (genau eine Zeile) – alles Firmenspezifische steht hier
-- ---------------------------------------------------------------------
create table firma (
  id                             int primary key default 1 check (id = 1),
  name                           text not null,
  inhaber                        text,
  strasse                        text,
  plz                            text,
  ort                            text,
  telefon                        text,
  email                          text,
  web                            text,
  steuernummer                   text,
  ust_id                         text,
  handelsregister                text,          -- z. B. "AG Traunstein HRB 12345"
  geschaeftsfuehrer              text,
  iban                           text,
  bic                            text,
  bank                           text,
  kleinunternehmer               boolean not null default false,  -- § 19 UStG
  standard_ust                   numeric(5,2) not null default 19.00,
  standard_zahlungsziel_tage     int not null default 14,
  stundensatz_netto              numeric(10,2),
  aufschlag_teile_prozent        numeric(6,2) not null default 30,  -- Standard-Aufschlag Endkunde
  aufschlag_kooperation_prozent  numeric(6,2) not null default 15,  -- Aufschlag für Kooperationspartner
  logo_pfad                      text,
  geaendert_am                   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. Nummernkreise
-- ---------------------------------------------------------------------
create table nummernkreis (
  typ            text primary key,
  praefix        text not null default '',
  jahresbezogen  boolean not null default true,
  jahr           int,
  naechste_nr    bigint not null default 1 check (naechste_nr > 0),
  stellen        int not null default 5
);

insert into nummernkreis (typ, praefix, jahresbezogen, stellen) values
  ('rechnung',     'RE-', true,  5),   -- RE-2026-00001
  ('auftrag',      'AU-', true,  5),
  ('wareneingang', 'WE-', true,  5),
  ('einlagerung',  'EL-', true,  4),
  ('kunde',        'K',   false, 5);   -- K00001

-- Vergibt die nächste Nummer. Zeilensperre (FOR UPDATE) verhindert
-- doppelte Nummern bei gleichzeitigen Zugriffen. Läuft der Aufruf in
-- einer Transaktion, die abbricht, wird auch der Zähler zurückgerollt.
create or replace function naechste_nummer(p_typ text) returns text
language plpgsql security definer set search_path = public as $$
declare
  r      nummernkreis;
  v_jahr int := extract(year from current_date)::int;
  v_nr   bigint;
begin
  select * into r from nummernkreis where typ = p_typ for update;
  if not found then
    raise exception 'Nummernkreis "%" existiert nicht', p_typ;
  end if;
  if r.jahresbezogen and r.jahr is distinct from v_jahr then
    r.jahr := v_jahr;
    r.naechste_nr := 1;
  end if;
  v_nr := r.naechste_nr;
  update nummernkreis set naechste_nr = v_nr + 1, jahr = r.jahr where typ = p_typ;
  return r.praefix
      || case when r.jahresbezogen then v_jahr::text || '-' else '' end
      || lpad(v_nr::text, r.stellen, '0');
end $$;

-- ---------------------------------------------------------------------
-- 4. Stammdaten
-- ---------------------------------------------------------------------
create table kunde (
  id                       uuid primary key default gen_random_uuid(),
  kundennr                 text not null unique default naechste_nummer('kunde'),
  typ                      kundentyp not null default 'privat',
  anrede                   text,
  vorname                  text,
  nachname                 text,
  firmenname               text,
  anzeigename              text generated always as (
                             coalesce(firmenname, trim(coalesce(vorname, '') || ' ' || coalesce(nachname, '')))
                           ) stored,
  strasse                  text,
  plz                      text,
  ort                      text,
  land                     text not null default 'DE',
  telefon                  text,
  mobil                    text,
  email                    text,
  ust_id                   text,
  leitweg_id               text,             -- für E-Rechnung an Behörden
  ist_kooperationspartner  boolean not null default false,
  aufschlag_prozent        numeric(6,2),      -- überschreibt Firmen-Standard
  zahlungsziel_tage        int,
  notiz                    text,
  aktiv                    boolean not null default true,
  erstellt_am              timestamptz not null default now(),
  check (nachname is not null or firmenname is not null)
);
create index kunde_suche_idx on kunde (lower(anzeigename));

create table fahrzeug (
  id             uuid primary key default gen_random_uuid(),
  kunde_id       uuid not null references kunde(id),
  kennzeichen    text,
  fin            text check (fin is null or length(fin) = 17),
  hsn            text check (hsn is null or length(hsn) = 4),
  tsn            text check (tsn is null or length(tsn) = 3),
  marke          text,
  modell         text,
  motorcode      text,
  kraftstoff     text,
  erstzulassung  date,
  naechste_hu    date,
  km_stand       int,
  km_datum       date,
  notiz          text,
  aktiv          boolean not null default true,
  erstellt_am    timestamptz not null default now()
);
create index fahrzeug_kennzeichen_idx on fahrzeug (upper(replace(replace(kennzeichen, ' ', ''), '-', '')));
create unique index fahrzeug_fin_uidx on fahrzeug (fin) where fin is not null;
create index fahrzeug_kunde_idx on fahrzeug (kunde_id);

create table lieferant (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null,
  kundennr_bei_lieferant  text,
  strasse                 text,
  plz                     text,
  ort                     text,
  telefon                 text,
  email                   text,
  ust_id                  text,
  notiz                   text,
  aktiv                   boolean not null default true,
  erstellt_am             timestamptz not null default now()
);

create table artikel (
  id                 uuid primary key default gen_random_uuid(),
  artikelnr          text not null unique,
  bezeichnung        text not null,
  kategorie          artikelkategorie not null default 'teil',
  einheit            text not null default 'Stk',   -- Stk, L, Std, Satz, ...
  hersteller         text,
  herstellernr       text,
  ean                text,
  lieferant_id       uuid references lieferant(id),
  ek_netto           numeric(12,4) not null default 0,  -- letzter Einkaufspreis
  vk_netto           numeric(12,4),                      -- NULL = EK + Aufschlag
  ust_satz           numeric(5,2) not null default 19.00,
  bestandsgefuehrt   boolean not null default true,
  mindestbestand     numeric(12,3) not null default 0,
  lagerplatz         text,
  reifen_dimension   text,       -- z. B. 225/45 R17
  reifen_saison      text,
  reifen_li_si       text,       -- z. B. 94W
  oel_spezifikation  text,       -- z. B. 5W-30 LL-04
  aktiv              boolean not null default true,
  erstellt_am        timestamptz not null default now()
);
create index artikel_suche_idx on artikel (lower(bezeichnung));
create index artikel_herstellernr_idx on artikel (herstellernr);
create index artikel_ean_idx on artikel (ean);

-- Dienstleistungen haben nie Bestand
create or replace function trg_artikel_bestand() returns trigger
language plpgsql as $$
begin
  if new.kategorie in ('arbeit', 'fremdleistung', 'gebuehr') then
    new.bestandsgefuehrt := false;
  end if;
  return new;
end $$;
create trigger artikel_bestand before insert or update on artikel
  for each row execute function trg_artikel_bestand();

-- ---------------------------------------------------------------------
-- 5. Lager (nur fortschreibbar – Bestand = Summe aller Bewegungen)
-- ---------------------------------------------------------------------
create table lagerbewegung (
  id               bigint generated always as identity primary key,
  artikel_id       uuid not null references artikel(id),
  menge            numeric(12,3) not null check (menge <> 0),  -- + Zugang / − Abgang
  art              bewegungsart not null,
  ek_netto         numeric(12,4),
  wareneingang_id  uuid,
  rechnung_id      uuid,
  bemerkung        text,
  erstellt_am      timestamptz not null default now(),
  erstellt_von     text not null default app_benutzer()
);
create index lagerbewegung_artikel_idx on lagerbewegung (artikel_id);

create table wareneingang (
  id                     uuid primary key default gen_random_uuid(),
  nummer                 text unique,
  lieferant_id           uuid references lieferant(id),
  lieferschein_nr        text,
  rechnung_lieferant_nr  text,
  datum                  date not null default current_date,
  beleg_pfad             text,     -- Lieferschein-PDF im Storage
  beleg_sha256           text,
  status                 text not null default 'entwurf' check (status in ('entwurf', 'gebucht')),
  gebucht_am             timestamptz,
  gebucht_von            text,
  notiz                  text,
  erstellt_am            timestamptz not null default now()
);

create table wareneingang_position (
  id               uuid primary key default gen_random_uuid(),
  wareneingang_id  uuid not null references wareneingang(id) on delete cascade,
  pos              int not null,
  artikel_id       uuid not null references artikel(id),
  menge            numeric(12,3) not null check (menge > 0),
  ek_netto         numeric(12,4) not null,
  bemerkung        text,
  unique (wareneingang_id, pos)
);

alter table lagerbewegung
  add constraint lagerbewegung_we_fk foreign key (wareneingang_id) references wareneingang(id);

-- ---------------------------------------------------------------------
-- 6. Aufträge
-- ---------------------------------------------------------------------
create table auftrag (
  id             uuid primary key default gen_random_uuid(),
  auftragsnr     text not null unique default naechste_nummer('auftrag'),
  kunde_id       uuid not null references kunde(id),
  fahrzeug_id    uuid references fahrzeug(id),
  km_stand       int,
  status         auftragsstatus not null default 'angenommen',
  annahme_am     timestamptz not null default now(),
  termin         timestamptz,
  fertig_am      timestamptz,
  kundenwunsch   text,
  interne_notiz  text,
  vermittelt     boolean not null default false,  -- Auftrag an Kooperationspartner vermittelt
  erstellt_am    timestamptz not null default now()
);
create index auftrag_status_idx on auftrag (status);

create table auftragsposition (
  id                 uuid primary key default gen_random_uuid(),
  auftrag_id         uuid not null references auftrag(id) on delete cascade,
  pos                int not null,
  artikel_id         uuid references artikel(id),
  bezeichnung        text not null,
  menge              numeric(12,3) not null default 1,
  einheit            text not null default 'Stk',
  einzelpreis_netto  numeric(12,4) not null,
  rabatt_prozent     numeric(5,2) not null default 0 check (rabatt_prozent between 0 and 100),
  ust_satz           numeric(5,2),
  ek_netto           numeric(12,4),
  erstellt_am        timestamptz not null default now(),
  unique (auftrag_id, pos)
);

-- ---------------------------------------------------------------------
-- 7. Rechnungen (GoBD-Kern)
-- ---------------------------------------------------------------------
create table rechnung (
  id                    uuid primary key default gen_random_uuid(),
  typ                   rechnungstyp not null default 'rechnung',
  status                rechnungsstatus not null default 'entwurf',
  rechnungsnr           text unique,
  kunde_id              uuid not null references kunde(id),
  fahrzeug_id           uuid references fahrzeug(id),
  auftrag_id            uuid references auftrag(id),
  storno_von_id         uuid unique references rechnung(id),
  storno_grund          text,
  leistungsdatum        date,
  leistungszeitraum_bis date,
  rechnungsdatum        date,
  zahlungsziel          date,
  km_stand              int,
  kopftext              text,
  fusstext              text,
  -- beim Festschreiben eingefroren:
  firma_snapshot        jsonb,
  kunde_snapshot        jsonb,
  fahrzeug_snapshot     jsonb,
  summe_netto           numeric(12,2),
  summe_ust             numeric(12,2),
  summe_brutto          numeric(12,2),
  ust_aufschluesselung  jsonb,
  kleinunternehmer      boolean,
  -- Integrität:
  kette_nr              bigint unique,
  hash_vorher           text,
  hash                  text unique,
  pdf_pfad              text,
  pdf_sha256            text,
  festgeschrieben_am    timestamptz,
  festgeschrieben_von   text,
  erstellt_am           timestamptz not null default now(),
  erstellt_von          text not null default app_benutzer(),
  check (typ = 'rechnung' or storno_von_id is not null)
);
create index rechnung_kunde_idx on rechnung (kunde_id);
create index rechnung_datum_idx on rechnung (rechnungsdatum);

create table rechnungsposition (
  id                 uuid primary key default gen_random_uuid(),
  rechnung_id        uuid not null references rechnung(id) on delete cascade,
  pos                int not null,
  artikel_id         uuid references artikel(id),
  bezeichnung        text not null,
  menge              numeric(12,3) not null check (menge <> 0),
  einheit            text not null default 'Stk',
  einzelpreis_netto  numeric(12,4) not null,
  rabatt_prozent     numeric(5,2) not null default 0 check (rabatt_prozent between 0 and 100),
  ust_satz           numeric(5,2) not null,
  ek_netto           numeric(12,4),
  betrag_netto       numeric(12,2) generated always as
                       (round(menge * einzelpreis_netto * (1 - rabatt_prozent / 100), 2)) stored,
  unique (rechnung_id, pos)
);

alter table lagerbewegung
  add constraint lagerbewegung_re_fk foreign key (rechnung_id) references rechnung(id);

-- Hash über den gesamten rechtlich relevanten Inhalt einer Rechnung
create or replace function rechnung_hash_berechnen(r rechnung) returns text
language sql stable as $$
  select encode(sha256(convert_to(concat_ws('|',
    r.kette_nr, coalesce(r.hash_vorher, 'START'), r.rechnungsnr, r.typ,
    r.rechnungsdatum, r.leistungsdatum, r.leistungszeitraum_bis, r.storno_von_id,
    r.kunde_id, r.kunde_snapshot::text, r.firma_snapshot::text,
    r.summe_netto, r.summe_ust, r.summe_brutto, r.ust_aufschluesselung::text,
    (select string_agg(concat_ws(';', p.pos, p.artikel_id, p.bezeichnung, p.menge, p.einheit,
                                 p.einzelpreis_netto, p.rabatt_prozent, p.ust_satz, p.betrag_netto),
                       '#' order by p.pos)
       from rechnungsposition p where p.rechnung_id = r.id)
  ), 'UTF8')), 'hex')
$$;

-- Schutz-Trigger Rechnung
create or replace function trg_rechnung_schutz() returns trigger
language plpgsql as $$
declare
  v_darf boolean := coalesce(current_setting('app.festschreiben', true), '') = 'an';
begin
  if tg_op = 'DELETE' then
    if old.status = 'festgeschrieben' then
      raise exception 'GoBD: Rechnung % ist festgeschrieben und darf nicht gelöscht werden – bitte stornieren.', old.rechnungsnr;
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'entwurf' or new.rechnungsnr is not null or new.hash is not null then
      raise exception 'Neue Rechnungen müssen als Entwurf ohne Nummer angelegt werden.';
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status = 'festgeschrieben' then
    -- einzige erlaubte Änderung: PDF einmalig ablegen
    if old.pdf_sha256 is null and new.pdf_sha256 is not null
       and (to_jsonb(new) - 'pdf_pfad' - 'pdf_sha256') = (to_jsonb(old) - 'pdf_pfad' - 'pdf_sha256') then
      return new;
    end if;
    raise exception 'GoBD: Rechnung % ist festgeschrieben und unveränderbar.', old.rechnungsnr;
  end if;

  -- Entwurf -> Festschreiben nur über rechnung_festschreiben()
  if (new.status = 'festgeschrieben' or new.rechnungsnr is not null or new.kette_nr is not null) and not v_darf then
    raise exception 'Festschreiben nur über die Funktion rechnung_festschreiben().';
  end if;

  if new.status = 'festgeschrieben' then
    new.hash := rechnung_hash_berechnen(new);
  end if;
  return new;
end $$;

create trigger rechnung_schutz before insert or update or delete on rechnung
  for each row execute function trg_rechnung_schutz();

-- Schutz-Trigger Positionen
create or replace function trg_rechnungsposition_schutz() returns trigger
language plpgsql as $$
declare
  v_status_neu rechnungsstatus;
  v_status_alt rechnungsstatus;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    select status into v_status_neu from rechnung where id = new.rechnung_id;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    select status into v_status_alt from rechnung where id = old.rechnung_id;
  end if;
  if v_status_neu = 'festgeschrieben' or v_status_alt = 'festgeschrieben' then
    raise exception 'GoBD: Positionen einer festgeschriebenen Rechnung sind unveränderbar.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger rechnungsposition_schutz before insert or update or delete on rechnungsposition
  for each row execute function trg_rechnungsposition_schutz();

-- ---------------------------------------------------------------------
-- 8. Zahlungen (nur fortschreibbar; Korrektur = Gegenbuchung)
-- ---------------------------------------------------------------------
create table zahlung (
  id            bigint generated always as identity primary key,
  rechnung_id   uuid not null references rechnung(id),
  betrag        numeric(12,2) not null check (betrag <> 0),
  datum         date not null default current_date,
  art           zahlart not null,
  bemerkung     text,
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index zahlung_rechnung_idx on zahlung (rechnung_id);

create or replace function trg_zahlung_pruefen() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from rechnung where id = new.rechnung_id and status = 'festgeschrieben') then
    raise exception 'Zahlungen nur auf festgeschriebene Rechnungen.';
  end if;
  return new;
end $$;
create trigger zahlung_pruefen before insert on zahlung
  for each row execute function trg_zahlung_pruefen();

-- ---------------------------------------------------------------------
-- 9. Reifenhotel
-- ---------------------------------------------------------------------
create table reifeneinlagerung (
  id                   uuid primary key default gen_random_uuid(),
  einlagerungsnr       text not null unique default naechste_nummer('einlagerung'),
  kunde_id             uuid not null references kunde(id),
  fahrzeug_id          uuid references fahrzeug(id),
  lagerplatz           text not null,
  saison               text check (saison in ('sommer', 'winter', 'ganzjahr')),
  hersteller           text,
  profil               text,
  dimension            text,
  li_si                text,
  dot                  text,
  profil_vl            numeric(3,1),
  profil_vr            numeric(3,1),
  profil_hl            numeric(3,1),
  profil_hr            numeric(3,1),
  mit_felge            boolean not null default false,
  felgen_info          text,
  runflat              boolean not null default false,
  rdks                 boolean not null default false,
  zustand_notiz        text,
  status               einlagerungsstatus not null default 'eingelagert',
  eingelagert_am       date not null default current_date,
  ausgelagert_am       date,
  preis_saison_netto   numeric(10,2),
  erstellt_am          timestamptz not null default now()
);
-- ein Lagerplatz kann nur einmal belegt sein
create unique index reifeneinlagerung_platz_uidx on reifeneinlagerung (lagerplatz) where status = 'eingelagert';

-- ---------------------------------------------------------------------
-- 10. Audit-Log + "nur anfügen"-Schutz
-- ---------------------------------------------------------------------
create table audit_log (
  id             bigint generated always as identity primary key,
  tabelle        text not null,
  datensatz_id   text,
  aktion         text not null,
  alt            jsonb,
  neu            jsonb,
  benutzer       text not null default app_benutzer(),
  zeitpunkt      timestamptz not null default now()
);
create index audit_log_datensatz_idx on audit_log (tabelle, datensatz_id);

create or replace function trg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_alt jsonb;
  v_neu jsonb;
begin
  if tg_op <> 'INSERT' then v_alt := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_neu := to_jsonb(new); end if;
  insert into audit_log (tabelle, datensatz_id, aktion, alt, neu)
  values (tg_table_name, coalesce(v_neu ->> 'id', v_alt ->> 'id', v_neu ->> 'typ', v_alt ->> 'typ'), tg_op, v_alt, v_neu);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['firma', 'nummernkreis', 'kunde', 'fahrzeug', 'lieferant', 'artikel',
                           'wareneingang', 'wareneingang_position', 'auftrag', 'auftragsposition',
                           'rechnung', 'rechnungsposition', 'reifeneinlagerung'] loop
    execute format('create trigger %I after insert or update or delete on %I
                    for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

create or replace function trg_nur_anfuegen() returns trigger
language plpgsql as $$
begin
  raise exception 'GoBD: In Tabelle "%" darf nur angefügt werden (% nicht erlaubt).', tg_table_name, tg_op;
end $$;

do $$
declare t text;
begin
  foreach t in array array['lagerbewegung', 'zahlung', 'audit_log'] loop
    execute format('create trigger %I before update or delete on %I
                    for each row execute function trg_nur_anfuegen()', t || '_nur_anfuegen', t);
  end loop;
  foreach t in array array['lagerbewegung', 'zahlung', 'audit_log', 'rechnung', 'rechnungsposition'] loop
    execute format('create trigger %I before truncate on %I
                    for each statement execute function trg_nur_anfuegen()', t || '_kein_truncate', t);
  end loop;
end $$;

-- Gebuchte Wareneingänge sind ebenfalls fix
create or replace function trg_wareneingang_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.status = 'gebucht' then
    raise exception 'Gebuchter Wareneingang % kann nicht gelöscht werden – Korrektur über Retoure/Korrekturbuchung.', old.nummer;
  end if;
  if tg_op = 'UPDATE' and old.status = 'gebucht' then
    raise exception 'Gebuchter Wareneingang % ist unveränderbar.', old.nummer;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger wareneingang_schutz before update or delete on wareneingang
  for each row execute function trg_wareneingang_schutz();

create or replace function trg_we_position_schutz() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from wareneingang
              where id in (coalesce(new.wareneingang_id, old.wareneingang_id), old.wareneingang_id)
                and status = 'gebucht') then
    raise exception 'Positionen eines gebuchten Wareneingangs sind unveränderbar.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger we_position_schutz before insert or update or delete on wareneingang_position
  for each row execute function trg_we_position_schutz();

-- ---------------------------------------------------------------------
-- 11. Geschäftsfunktionen (in der App per supabase.rpc(...) aufrufen)
-- ---------------------------------------------------------------------

-- Verkaufspreis eines Artikels für einen Kunden
--   Kooperationspartner: EK + Kooperationsaufschlag (oder Kunden-Aufschlag)
--   Endkunde: fester VK, sonst EK + Kunden- bzw. Standardaufschlag
create or replace function vk_preis(p_artikel uuid, p_kunde uuid default null) returns numeric
language sql stable as $$
  select round(
    case
      when k.ist_kooperationspartner then
        a.ek_netto * (1 + coalesce(k.aufschlag_prozent, f.aufschlag_kooperation_prozent) / 100)
      else
        coalesce(a.vk_netto, a.ek_netto * (1 + coalesce(k.aufschlag_prozent, f.aufschlag_teile_prozent) / 100))
    end, 2)
  from artikel a
  cross join firma f
  left join kunde k on k.id = p_kunde
  where a.id = p_artikel
$$;

-- Wareneingang buchen: Bestand erhöhen, letzten EK aktualisieren
create or replace function wareneingang_buchen(p_id uuid) returns wareneingang
language plpgsql as $$
declare
  w wareneingang;
begin
  select * into w from wareneingang where id = p_id for update;
  if not found then raise exception 'Wareneingang nicht gefunden'; end if;
  if w.status <> 'entwurf' then raise exception 'Wareneingang ist bereits gebucht'; end if;
  if not exists (select 1 from wareneingang_position where wareneingang_id = p_id) then
    raise exception 'Wareneingang hat keine Positionen';
  end if;

  insert into lagerbewegung (artikel_id, menge, art, ek_netto, wareneingang_id)
  select p.artikel_id, p.menge, 'wareneingang', p.ek_netto, p_id
    from wareneingang_position p
    join artikel a on a.id = p.artikel_id and a.bestandsgefuehrt
   where p.wareneingang_id = p_id;

  update artikel a set ek_netto = p.ek_netto
    from (select distinct on (artikel_id) artikel_id, ek_netto
            from wareneingang_position where wareneingang_id = p_id
           order by artikel_id, pos desc) p
   where a.id = p.artikel_id;

  update wareneingang
     set status = 'gebucht', nummer = naechste_nummer('wareneingang'),
         gebucht_am = now(), gebucht_von = app_benutzer()
   where id = p_id
  returning * into w;
  return w;
end $$;

-- Rechnungsentwurf aus Auftrag erzeugen
create or replace function rechnung_aus_auftrag(p_auftrag uuid) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if exists (select 1 from rechnung r
              where r.auftrag_id = p_auftrag and r.typ = 'rechnung'
                and not exists (select 1 from rechnung s where s.storno_von_id = r.id)) then
    raise exception 'Für diesen Auftrag gibt es bereits eine (nicht stornierte) Rechnung.';
  end if;

  insert into rechnung (kunde_id, fahrzeug_id, auftrag_id, leistungsdatum, km_stand)
  select a.kunde_id, a.fahrzeug_id, a.id, coalesce(a.fertig_am::date, current_date), a.km_stand
    from auftrag a where a.id = p_auftrag
  returning id into v_id;
  if v_id is null then raise exception 'Auftrag nicht gefunden'; end if;

  insert into rechnungsposition (rechnung_id, pos, artikel_id, bezeichnung, menge, einheit,
                                 einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto)
  select v_id, ap.pos, ap.artikel_id, ap.bezeichnung, ap.menge, ap.einheit,
         ap.einzelpreis_netto, ap.rabatt_prozent,
         coalesce(ap.ust_satz, ar.ust_satz, f.standard_ust),
         coalesce(ap.ek_netto, ar.ek_netto)
    from auftragsposition ap
    cross join firma f
    left join artikel ar on ar.id = ap.artikel_id
   where ap.auftrag_id = p_auftrag;

  return v_id;
end $$;

-- Rechnung festschreiben: Nummer, Summen, Snapshots, Hash-Kette, Lager
create or replace function rechnung_festschreiben(p_id uuid) returns rechnung
language plpgsql as $$
declare
  r           rechnung;
  f           firma;
  v_nr        text;
  v_prev      text;
  v_kette     bigint;
  v_netto     numeric(12,2);
  v_ust       numeric(12,2);
  v_aufschl   jsonb;
  v_kunde     jsonb;
  v_fahrzeug  jsonb;
  v_ziel      int;
begin
  select * into r from rechnung where id = p_id for update;
  if not found then raise exception 'Rechnung nicht gefunden'; end if;
  if r.status <> 'entwurf' then raise exception 'Rechnung % ist bereits festgeschrieben', r.rechnungsnr; end if;
  if not exists (select 1 from rechnungsposition where rechnung_id = p_id) then
    raise exception 'Rechnung hat keine Positionen';
  end if;
  if r.leistungsdatum is null then
    raise exception 'Leistungsdatum fehlt (Pflichtangabe nach § 14 UStG)';
  end if;
  select * into f from firma where id = 1;
  if not found then raise exception 'Firmendaten fehlen (Tabelle firma)'; end if;

  -- Nummer zuerst: sperrt den Nummernkreis und serialisiert damit auch die Hash-Kette
  v_nr := naechste_nummer('rechnung');

  select hash, kette_nr into v_prev, v_kette
    from rechnung where kette_nr is not null
   order by kette_nr desc limit 1;
  v_kette := coalesce(v_kette, 0) + 1;

  -- Summen je Steuersatz (USt wird je Steuersatz gerundet)
  select coalesce(jsonb_agg(jsonb_build_object('ust_satz', s.satz, 'netto', s.netto, 'ust', s.ust) order by s.satz), '[]'::jsonb),
         coalesce(sum(s.netto), 0),
         coalesce(sum(s.ust), 0)
    into v_aufschl, v_netto, v_ust
    from (select case when f.kleinunternehmer then 0 else p.ust_satz end as satz,
                 sum(p.betrag_netto) as netto,
                 round(sum(p.betrag_netto) * (case when f.kleinunternehmer then 0 else p.ust_satz end) / 100, 2) as ust
            from rechnungsposition p
           where p.rechnung_id = p_id
           group by 1) s;

  -- Snapshots (Storno übernimmt die Kundendaten der Originalrechnung)
  if r.typ = 'storno' then
    select kunde_snapshot, fahrzeug_snapshot into v_kunde, v_fahrzeug
      from rechnung where id = r.storno_von_id;
  else
    select to_jsonb(k) - 'erstellt_am' - 'notiz' into v_kunde from kunde k where k.id = r.kunde_id;
    select to_jsonb(fz) - 'erstellt_am' - 'notiz' into v_fahrzeug from fahrzeug fz where fz.id = r.fahrzeug_id;
  end if;
  select coalesce(zahlungsziel_tage, f.standard_zahlungsziel_tage) into v_ziel from kunde where id = r.kunde_id;

  perform set_config('app.festschreiben', 'an', true);

  update rechnung set
    status               = 'festgeschrieben',
    rechnungsnr          = v_nr,
    rechnungsdatum       = current_date,
    zahlungsziel         = coalesce(r.zahlungsziel, current_date + v_ziel),
    firma_snapshot       = to_jsonb(f) - 'geaendert_am',
    kunde_snapshot       = v_kunde,
    fahrzeug_snapshot    = v_fahrzeug,
    summe_netto          = v_netto,
    summe_ust            = v_ust,
    summe_brutto         = v_netto + v_ust,
    ust_aufschluesselung = v_aufschl,
    kleinunternehmer     = f.kleinunternehmer,
    kette_nr             = v_kette,
    hash_vorher          = v_prev,
    festgeschrieben_am   = now(),
    festgeschrieben_von  = app_benutzer()
  where id = p_id
  returning * into r;          -- Hash wird im Trigger berechnet

  perform set_config('app.festschreiben', '', true);

  -- Lager: Verkauf bucht ab, Storno bucht zurück (Menge ist dort negativ)
  insert into lagerbewegung (artikel_id, menge, art, ek_netto, rechnung_id)
  select p.artikel_id, -p.menge,
         case when r.typ = 'storno' then 'storno'::bewegungsart else 'verkauf'::bewegungsart end,
         p.ek_netto, p_id
    from rechnungsposition p
    join artikel a on a.id = p.artikel_id and a.bestandsgefuehrt
   where p.rechnung_id = p_id;

  -- Auftragsstatus nachziehen
  if r.auftrag_id is not null then
    update auftrag
       set status = case when r.typ = 'storno' then 'fertig'::auftragsstatus else 'abgerechnet'::auftragsstatus end
     where id = r.auftrag_id;
  end if;

  return r;
end $$;

-- Rechnung stornieren: erzeugt und schreibt eine Storno-Rechnung fest
create or replace function rechnung_stornieren(p_id uuid, p_grund text) returns rechnung
language plpgsql as $$
declare
  r     rechnung;
  v_neu uuid;
begin
  select * into r from rechnung where id = p_id for update;
  if not found then raise exception 'Rechnung nicht gefunden'; end if;
  if r.status <> 'festgeschrieben' then raise exception 'Entwürfe werden gelöscht, nicht storniert.'; end if;
  if r.typ <> 'rechnung' then raise exception 'Eine Storno-Rechnung kann nicht storniert werden.'; end if;
  if exists (select 1 from rechnung where storno_von_id = p_id) then
    raise exception 'Rechnung % ist bereits storniert.', r.rechnungsnr;
  end if;
  if coalesce(trim(p_grund), '') = '' then raise exception 'Bitte einen Stornogrund angeben.'; end if;

  insert into rechnung (typ, kunde_id, fahrzeug_id, auftrag_id, storno_von_id, storno_grund,
                        leistungsdatum, leistungszeitraum_bis, km_stand, kopftext)
  values ('storno', r.kunde_id, r.fahrzeug_id, r.auftrag_id, r.id, p_grund,
          r.leistungsdatum, r.leistungszeitraum_bis, r.km_stand,
          'Stornorechnung zu Rechnung ' || r.rechnungsnr || ' vom ' || to_char(r.rechnungsdatum, 'DD.MM.YYYY'))
  returning id into v_neu;

  insert into rechnungsposition (rechnung_id, pos, artikel_id, bezeichnung, menge, einheit,
                                 einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto)
  select v_neu, pos, artikel_id, bezeichnung, -menge, einheit,
         einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto
    from rechnungsposition where rechnung_id = p_id;

  return rechnung_festschreiben(v_neu);
end $$;

-- Hash-Kette prüfen: liefert alle Rechnungen, bei denen etwas nicht stimmt.
-- Leeres Ergebnis = alles in Ordnung. Regelmäßig laufen lassen (z. B. täglich).
create or replace function pruefe_hashkette()
returns table (kette_nr bigint, rechnungsnr text, problem text)
language sql stable as $$
  with k as (
    select r.id, r.kette_nr, r.rechnungsnr, r.hash, r.hash_vorher,
           lag(r.hash) over (order by r.kette_nr) as hash_davor,
           lag(r.kette_nr) over (order by r.kette_nr) as nr_davor
      from rechnung r where r.status = 'festgeschrieben'
  )
  select k.kette_nr, k.rechnungsnr, 'Inhalt verändert (Hash stimmt nicht)'
    from k join rechnung r on r.id = k.id
   where k.hash is distinct from rechnung_hash_berechnen(r)
  union all
  select k.kette_nr, k.rechnungsnr, 'Verkettung gebrochen (Vorgänger-Hash passt nicht)'
    from k where k.hash_vorher is distinct from k.hash_davor
  union all
  select k.kette_nr, k.rechnungsnr, 'Lücke in der Kette (Rechnung fehlt)'
    from k where k.nr_davor is not null and k.kette_nr <> k.nr_davor + 1
  order by 1
$$;

-- ---------------------------------------------------------------------
-- 12. Auswertungen fürs Dashboard
-- ---------------------------------------------------------------------
create view v_lagerbestand as
select a.id, a.artikelnr, a.bezeichnung, a.kategorie, a.einheit, a.lagerplatz,
       a.mindestbestand, a.ek_netto,
       coalesce(sum(l.menge), 0)                         as bestand,
       round(coalesce(sum(l.menge), 0) * a.ek_netto, 2)  as lagerwert_ek,
       coalesce(sum(l.menge), 0) < a.mindestbestand      as nachbestellen
  from artikel a
  left join lagerbewegung l on l.artikel_id = a.id
 where a.bestandsgefuehrt and a.aktiv
 group by a.id;

create view v_offene_posten as
select r.id, r.rechnungsnr, r.rechnungsdatum, r.zahlungsziel,
       r.kunde_snapshot ->> 'anzeigename'           as kunde,
       r.summe_brutto,
       coalesce(z.bezahlt, 0)                       as bezahlt,
       r.summe_brutto - coalesce(z.bezahlt, 0)      as offen,
       greatest(current_date - r.zahlungsziel, 0)   as tage_ueberfaellig
  from rechnung r
  left join (select rechnung_id, sum(betrag) as bezahlt from zahlung group by 1) z on z.rechnung_id = r.id
 where r.status = 'festgeschrieben' and r.typ = 'rechnung'
   and not exists (select 1 from rechnung s where s.storno_von_id = r.id)
   and r.summe_brutto - coalesce(z.bezahlt, 0) <> 0;

create view v_umsatz_monat as
select date_trunc('month', r.rechnungsdatum)::date                      as monat,
       count(*) filter (where r.typ = 'rechnung')                       as rechnungen,
       count(*) filter (where r.typ = 'storno')                         as stornos,
       sum(r.summe_netto)                                               as umsatz_netto,
       sum(r.summe_ust)                                                 as ust,
       sum(coalesce(p.wareneinsatz, 0))                                 as wareneinsatz,
       sum(r.summe_netto) - sum(coalesce(p.wareneinsatz, 0))            as rohertrag
  from rechnung r
  left join (select rechnung_id, sum(round(menge * coalesce(ek_netto, 0), 2)) as wareneinsatz
               from rechnungsposition group by 1) p on p.rechnung_id = r.id
 where r.status = 'festgeschrieben'
 group by 1;

-- Was verdiene ich an der Kooperation? (abgerechnet)
create view v_kooperation_monat as
select date_trunc('month', r.rechnungsdatum)::date                      as monat,
       k.anzeigename                                                    as partner,
       coalesce(a.kategorie::text, 'sonstiges')                         as kategorie,
       sum(p.betrag_netto)                                              as umsatz_netto,
       sum(round(p.menge * coalesce(p.ek_netto, 0), 2))                 as wareneinsatz,
       sum(p.betrag_netto) - sum(round(p.menge * coalesce(p.ek_netto, 0), 2)) as verdienst
  from rechnung r
  join kunde k on k.id = r.kunde_id and k.ist_kooperationspartner
  join rechnungsposition p on p.rechnung_id = r.id
  left join artikel a on a.id = p.artikel_id
 where r.status = 'festgeschrieben'
 group by 1, 2, 3;

-- Was ist an den Partner geliefert, aber noch nicht abgerechnet? (laufender Monat)
create view v_kooperation_laufend as
select k.anzeigename                                                     as partner,
       au.auftragsnr,
       coalesce(a.kategorie::text, 'sonstiges')                          as kategorie,
       sum(round(ap.menge * ap.einzelpreis_netto * (1 - ap.rabatt_prozent / 100), 2)) as umsatz_netto,
       sum(round(ap.menge * coalesce(ap.ek_netto, a.ek_netto, 0), 2))    as wareneinsatz
  from auftrag au
  join kunde k on k.id = au.kunde_id and k.ist_kooperationspartner
  join auftragsposition ap on ap.auftrag_id = au.id
  left join artikel a on a.id = ap.artikel_id
 where au.status in ('angenommen', 'in_arbeit', 'fertig')
 group by 1, 2, 3;

-- Flacher Export für Steuerberater / Betriebsprüfung (CSV)
create view v_export_rechnungen as
select r.rechnungsnr, r.typ, r.rechnungsdatum, r.leistungsdatum,
       r.kunde_snapshot ->> 'kundennr'    as kundennr,
       r.kunde_snapshot ->> 'anzeigename' as kunde,
       r.kunde_snapshot ->> 'ust_id'      as kunde_ust_id,
       p.pos, p.bezeichnung, p.menge, p.einheit, p.einzelpreis_netto, p.rabatt_prozent,
       p.ust_satz, p.betrag_netto,
       round(p.betrag_netto * case when r.kleinunternehmer then 0 else p.ust_satz end / 100, 2) as ust_betrag,
       r.summe_netto, r.summe_ust, r.summe_brutto,
       (select rr.rechnungsnr from rechnung rr where rr.id = r.storno_von_id) as storno_zu,
       r.hash, r.festgeschrieben_am, r.festgeschrieben_von
  from rechnung r
  join rechnungsposition p on p.rechnung_id = r.id
 where r.status = 'festgeschrieben'
 order by r.kette_nr, p.pos;

-- ---------------------------------------------------------------------
-- 13. Supabase: Zugriff nur für angemeldete Benutzer
--     (läuft nur, wenn die Supabase-Rollen existieren)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['firma', 'nummernkreis', 'kunde', 'fahrzeug', 'lieferant', 'artikel',
                             'lagerbewegung', 'wareneingang', 'wareneingang_position', 'auftrag',
                             'auftragsposition', 'rechnung', 'rechnungsposition', 'zahlung',
                             'reifeneinlagerung', 'audit_log'] loop
      execute format('alter table %I enable row level security', t);
      execute format('create policy %I on %I for all to authenticated using (true) with check (true)',
                     t || '_angemeldet', t);
      execute format('revoke all on %I from anon', t);
    end loop;
    -- Nummernkreise und Audit-Log darf die App nur lesen
    revoke insert, update, delete on nummernkreis, audit_log from authenticated;
  end if;
end $$;

commit;
