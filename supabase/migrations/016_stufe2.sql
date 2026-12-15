-- =====================================================================
--  Stufe 2: Hebebühnen-Plan, Online-Terminbuchung, Aktionstage,
--           Bestellvorschlag + Bestellungen
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Arbeitsplätze ----------
create table if not exists hebebuehne (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  art         text not null default 'buehne' check (art in ('buehne', 'reifenplatz', 'platz')),
  sort        int not null default 0,
  aktiv       boolean not null default true
);
insert into hebebuehne (name, art, sort)
select * from (values ('Bühne 1', 'buehne', 1), ('Bühne 2', 'buehne', 2), ('Reifenplatz', 'reifenplatz', 3)) v(n, a, s)
 where not exists (select 1 from hebebuehne);

alter table auftrag add column if not exists buehne_id uuid references hebebuehne(id);
alter table auftrag add column if not exists dauer_min int not null default 60 check (dauer_min between 5 and 1440);
alter table auftrag add column if not exists quelle text not null default 'buero';
create index if not exists auftrag_termin_idx on auftrag (termin) where termin is not null;

-- Betriebsruhe (Urlaub, Brückentage) – dann keine Online-Termine
create table if not exists betriebsruhe (
  id    bigint generated always as identity primary key,
  von   date not null,
  bis   date not null,
  grund text,
  check (bis >= von)
);

-- ---------- Einstellungen Terminbuchung ----------
alter table firma add column if not exists termin_online boolean not null default true;
alter table firma add column if not exists termin_zeiten jsonb not null
  default '{"1":["07:30","17:00"],"2":["07:30","17:00"],"3":["07:30","17:00"],"4":["07:30","17:00"],"5":["07:30","15:00"]}';
alter table firma add column if not exists termin_raster int not null default 30 check (termin_raster in (15, 20, 30, 60));
alter table firma add column if not exists termin_vorlauf_std int not null default 12;
alter table firma add column if not exists termin_tage int not null default 28;
alter table firma add column if not exists termin_hinweis text;

-- Bayerische Feiertage (gesetzlich, landesweit)
create or replace function feiertag_by(d date) returns text
language plpgsql immutable as $$
declare
  j int := extract(year from d);
  a int; b int; c int; dd int; e int; f int; g int; h int; i int; k int; l int; m int; ostern date;
begin
  case to_char(d, 'MM-DD')
    when '01-01' then return 'Neujahr'; when '01-06' then return 'Heilige Drei Könige';
    when '05-01' then return 'Tag der Arbeit'; when '08-15' then return 'Mariä Himmelfahrt';
    when '10-03' then return 'Tag der Deutschen Einheit'; when '11-01' then return 'Allerheiligen';
    when '12-25' then return '1. Weihnachtstag'; when '12-26' then return '2. Weihnachtstag';
    else null;
  end case;
  -- Ostersonntag (Gregorianischer Kalender, Meeus/Jones/Butcher)
  a := j % 19; b := j / 100; c := j % 100; dd := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - dd - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451;
  ostern := make_date(j, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  if d = ostern - 2 then return 'Karfreitag'; end if;
  if d = ostern + 1 then return 'Ostermontag'; end if;
  if d = ostern + 39 then return 'Christi Himmelfahrt'; end if;
  if d = ostern + 50 then return 'Pfingstmontag'; end if;
  if d = ostern + 60 then return 'Fronleichnam'; end if;
  return null;
end $$;

-- ---------- Buchbare Leistungen ----------
create table if not exists termin_leistung (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  dauer_min   int not null default 60 check (dauer_min between 10 and 600),
  preis_text  text,                 -- z. B. "ab 25 €" – nur Anzeige
  beschreibung text,
  platz_art   text not null default 'buehne' check (platz_art in ('buehne', 'reifenplatz', 'egal')),
  sort        int not null default 0,
  aktiv       boolean not null default true
);
insert into termin_leistung (name, dauer_min, preis_text, beschreibung, platz_art, sort)
select * from (values
  ('Räderwechsel (Sommer/Winter)', 30, 'ab 25 €', 'Kompletträder umstecken, Luftdruck prüfen', 'egal', 1),
  ('Reifen montieren + wuchten', 60, 'ab 60 €', 'Neue oder eingelagerte Reifen auf Felge, inkl. Wuchten', 'egal', 2),
  ('Ölwechsel', 45, 'ab 79 €', 'Motoröl nach Herstellervorgabe, Filter, Entsorgung', 'buehne', 3),
  ('Inspektion', 150, 'nach Aufwand', 'Wartung nach Herstellerplan, Serviceheft', 'buehne', 4),
  ('HU/AU-Vorbereitung + Prüfung', 90, 'ab 139 €', 'Durchsicht, Mängel nach Rücksprache, HU durch Prüfer', 'buehne', 5),
  ('Bremsen prüfen', 45, 'kostenlos', 'Sichtprüfung, Angebot bei Bedarf', 'buehne', 6),
  ('Klimaservice', 60, 'ab 89 €', 'Kältemittel absaugen, prüfen, neu befüllen', 'buehne', 7)
) v(n, d, p, b, a, s)
 where not exists (select 1 from termin_leistung);

-- ---------- Aktionstage (z. B. Ölwechsel-Freitag) ----------
create table if not exists aktionstag (
  id              uuid primary key default gen_random_uuid(),
  titel           text not null,
  datum           date not null,
  von             time not null default '08:00',
  bis             time not null default '16:00',
  raster_min      int not null default 30 check (raster_min between 10 and 240),
  plaetze_je_slot int not null default 1 check (plaetze_je_slot between 1 and 10),
  leistung        text not null,
  festpreis_brutto numeric(12,2),
  paket_id        uuid references paket(id),
  beschreibung    text,
  oeffentlich     boolean not null default true,
  erstellt_am     timestamptz not null default now(),
  check (bis > von)
);
alter table auftrag add column if not exists aktionstag_id uuid references aktionstag(id);

-- ---------- Terminanfragen von der öffentlichen Buchungsseite ----------
create table if not exists termin_anfrage (
  id            uuid primary key default gen_random_uuid(),
  erstellt_am   timestamptz not null default now(),
  start         timestamptz not null,
  dauer_min     int not null,
  leistung_id   uuid references termin_leistung(id),
  aktionstag_id uuid references aktionstag(id),
  leistung      text not null,
  name          text not null,
  telefon       text,
  email         text,
  kennzeichen   text,
  fahrzeug      text,
  notiz         text,
  status        text not null default 'neu' check (status in ('neu', 'bestaetigt', 'abgelehnt')),
  auftrag_id    uuid references auftrag(id),
  bearbeitet_am timestamptz,
  bearbeitet_von text
);
create index if not exists termin_anfrage_start_idx on termin_anfrage (start);

/** Wie viele Plätze sind zu diesem Zeitpunkt noch frei? (Aufträge + offene Anfragen zählen) */
create or replace function termin_frei(p_start timestamptz, p_dauer int, p_art text default 'egal', p_ausser uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select (select count(*) from hebebuehne h where h.aktiv and (p_art = 'egal' or h.art = p_art or (p_art = 'buehne' and h.art = 'buehne')))::int
       - (select count(*) from auftrag a
           where a.termin is not null and a.status in ('angenommen', 'in_arbeit') and a.id is distinct from p_ausser
             and a.termin < p_start + make_interval(mins => p_dauer)
             and a.termin + make_interval(mins => a.dauer_min) > p_start
             and (p_art = 'egal' or a.buehne_id is null or a.buehne_id in (select id from hebebuehne where art = p_art)))::int
       - (select count(*) from termin_anfrage t
           where t.status = 'neu' and t.aktionstag_id is null
             and t.start < p_start + make_interval(mins => p_dauer)
             and t.start + make_interval(mins => t.dauer_min) > p_start)::int
$$;

/** Freie Startzeiten für eine Leistung (öffentlich) */
create or replace function termin_slots(p_leistung uuid, p_von date default null, p_tage int default 14)
returns table (start timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  f firma; l termin_leistung; d date; zeiten jsonb; t timestamptz; bis timestamptz; anzahl int := 0;
begin
  select * into f from firma limit 1;
  select * into l from termin_leistung where id = p_leistung and aktiv;
  if f is null or l is null or not f.termin_online then return; end if;
  d := greatest(coalesce(p_von, current_date), current_date);
  while d <= least(current_date + f.termin_tage, d + least(p_tage, 31)) loop
    zeiten := f.termin_zeiten -> extract(isodow from d)::text;
    if zeiten is not null and feiertag_by(d) is null
       and not exists (select 1 from betriebsruhe b where d between b.von and b.bis) then
      t := (d + (zeiten ->> 0)::time) at time zone 'Europe/Berlin';
      bis := (d + (zeiten ->> 1)::time) at time zone 'Europe/Berlin';
      while t + make_interval(mins => l.dauer_min) <= bis loop
        if t >= now() + make_interval(hours => f.termin_vorlauf_std) and termin_frei(t, l.dauer_min, l.platz_art) > 0 then
          start := t; return next; anzahl := anzahl + 1;
          if anzahl >= 400 then return; end if;
        end if;
        t := t + make_interval(mins => f.termin_raster);
      end loop;
    end if;
    d := d + 1;
  end loop;
end $$;

/** Freie Zeiten an einem Aktionstag (öffentlich) */
create or replace function aktion_slots(p_aktion uuid) returns table (start timestamptz, frei int)
language plpgsql stable security definer set search_path = public as $$
declare ak aktionstag; t timestamptz; bis timestamptz; belegt int;
begin
  select * into ak from aktionstag where id = p_aktion and oeffentlich and datum >= current_date;
  if not found then return; end if;
  t := (ak.datum + ak.von) at time zone 'Europe/Berlin';
  bis := (ak.datum + ak.bis) at time zone 'Europe/Berlin';
  while t + make_interval(mins => ak.raster_min) <= bis loop
    select (select count(*) from termin_anfrage x where x.aktionstag_id = ak.id and x.status <> 'abgelehnt' and x.start = t and x.auftrag_id is null)
         + (select count(*) from auftrag a where a.aktionstag_id = ak.id and a.status <> 'storniert' and a.termin = t)
      into belegt;
    if t > now() and belegt < ak.plaetze_je_slot then start := t; frei := ak.plaetze_je_slot - belegt; return next; end if;
    t := t + make_interval(mins => ak.raster_min);
  end loop;
end $$;

/** Alles, was die öffentliche Buchungsseite braucht */
create or replace function termin_angebot() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'firma', (select jsonb_build_object('name', name, 'strasse', strasse, 'plz', plz, 'ort', ort, 'telefon', telefon, 'email', email,
                                        'oeffnungszeiten', oeffnungszeiten, 'hinweis', termin_hinweis, 'online', termin_online) from firma limit 1),
    'leistungen', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'dauer_min', dauer_min, 'preis_text', preis_text, 'beschreibung', beschreibung) order by sort, name)
                              from termin_leistung where aktiv), '[]'::jsonb),
    'aktionen', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'titel', titel, 'datum', datum, 'von', von, 'bis', bis, 'leistung', leistung,
                                                             'festpreis_brutto', festpreis_brutto, 'beschreibung', beschreibung,
                                                             'frei', (select coalesce(sum(s.frei), 0) from aktion_slots(a.id) s)) order by datum)
                            from aktionstag a where oeffentlich and datum >= current_date and datum <= current_date + 60), '[]'::jsonb))
$$;

/** Termin anfragen (öffentlich) – landet als Anfrage im Büro, nicht direkt im Plan */
create or replace function termin_buchen(
  p_start timestamptz, p_name text, p_telefon text, p_email text, p_kennzeichen text,
  p_fahrzeug text default null, p_notiz text default null, p_leistung uuid default null, p_aktion uuid default null, p_website text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l termin_leistung; ak aktionstag; v termin_anfrage; dauer int; titel text;
  tel text := nullif(regexp_replace(coalesce(p_telefon, ''), '[^0-9+]', '', 'g'), '');
begin
  if coalesce(p_website, '') <> '' then raise exception 'Anfrage abgelehnt'; end if;  -- Spam-Falle
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Bitte Ihren Namen angeben.'; end if;
  if tel is null and coalesce(trim(p_email), '') = '' then raise exception 'Bitte Telefon oder E-Mail angeben, damit wir den Termin bestätigen können.'; end if;
  if p_email is not null and trim(p_email) <> '' and trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Die E-Mail-Adresse sieht nicht richtig aus.'; end if;
  if (select count(*) from termin_anfrage where erstellt_am > now() - interval '1 hour') >= 30 then
    raise exception 'Gerade sind sehr viele Anfragen eingegangen – bitte rufen Sie uns kurz an.';
  end if;
  if tel is not null and (select count(*) from termin_anfrage where regexp_replace(coalesce(telefon, ''), '[^0-9+]', '', 'g') = tel and erstellt_am > now() - interval '1 day') >= 3 then
    raise exception 'Sie haben heute schon mehrere Termine angefragt – wir melden uns.';
  end if;

  if p_aktion is not null then
    select * into ak from aktionstag where id = p_aktion and oeffentlich;
    if not found then raise exception 'Diese Aktion gibt es nicht mehr.'; end if;
    if not exists (select 1 from aktion_slots(p_aktion) s where s.start = p_start) then raise exception 'Diese Uhrzeit ist leider gerade vergeben – bitte eine andere wählen.'; end if;
    dauer := ak.raster_min; titel := ak.titel || ': ' || ak.leistung;
  else
    select * into l from termin_leistung where id = p_leistung and aktiv;
    if not found then raise exception 'Bitte eine Leistung wählen.'; end if;
    if not exists (select 1 from termin_slots(p_leistung, (p_start at time zone 'Europe/Berlin')::date, 0) s where s.start = p_start) then
      raise exception 'Diese Uhrzeit ist leider gerade vergeben – bitte eine andere wählen.';
    end if;
    dauer := l.dauer_min; titel := l.name;
  end if;

  insert into termin_anfrage (start, dauer_min, leistung_id, aktionstag_id, leistung, name, telefon, email, kennzeichen, fahrzeug, notiz)
  values (p_start, dauer, l.id, ak.id, titel, left(trim(p_name), 120), left(nullif(trim(p_telefon), ''), 40), left(nullif(lower(trim(p_email)), ''), 160),
          left(upper(nullif(trim(p_kennzeichen), '')), 15), left(nullif(trim(p_fahrzeug), ''), 120), left(nullif(trim(p_notiz), ''), 1000))
  returning * into v;
  return jsonb_build_object('id', v.id, 'start', v.start, 'leistung', v.leistung, 'dauer_min', v.dauer_min);
end $$;

-- Meldung im Büro bei neuer Anfrage
create or replace function trg_meldung_terminanfrage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into meldung (art, titel, text, link)
  values ('termin', '📅 Neue Terminanfrage: ' || coalesce(new.kennzeichen, new.name),
          new.leistung || ' am ' || to_char(new.start at time zone 'Europe/Berlin', 'DD.MM. HH24:MI') || ' Uhr – ' || new.name,
          '#/plan');
  return new;
end $$;
drop trigger if exists termin_anfrage_meldung on termin_anfrage;
create trigger termin_anfrage_meldung after insert on termin_anfrage for each row execute function trg_meldung_terminanfrage();

/** Anfrage übernehmen: Kunde/Fahrzeug finden oder anlegen, Auftrag mit Termin anlegen, freien Platz wählen */
create or replace function termin_uebernehmen(p_anfrage uuid, p_kunde uuid default null) returns uuid
language plpgsql volatile as $$
declare
  t termin_anfrage; k uuid := p_kunde; fz uuid; a uuid; buehne uuid; v_art text;
  vn text; nn text; tel text;
begin
  select * into t from termin_anfrage where id = p_anfrage for update;
  if not found then raise exception 'Anfrage nicht gefunden'; end if;
  if t.status <> 'neu' then raise exception 'Anfrage ist schon bearbeitet'; end if;
  tel := regexp_replace(coalesce(t.telefon, ''), '[^0-9+]', '', 'g');

  if k is null and t.kennzeichen is not null then
    select f.kunde_id, f.id into k, fz from fahrzeug f
     where upper(regexp_replace(f.kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g')) and f.aktiv limit 1;
  end if;
  if k is null and t.email is not null then select id into k from kunde where lower(email) = t.email and aktiv limit 1; end if;
  if k is null and tel <> '' then
    select id into k from kunde
     where aktiv and (regexp_replace(coalesce(mobil, ''), '[^0-9+]', '', 'g') = tel or regexp_replace(coalesce(telefon, ''), '[^0-9+]', '', 'g') = tel) limit 1;
  end if;
  if k is null then
    vn := nullif(split_part(trim(t.name), ' ', 1), '');
    nn := nullif(trim(substr(trim(t.name), length(split_part(trim(t.name), ' ', 1)) + 1)), '');
    insert into kunde (typ, vorname, nachname, email, mobil)
    values ('privat', case when nn is null then null else vn end, coalesce(nn, vn), t.email, t.telefon) returning id into k;
  end if;
  if fz is null and t.kennzeichen is not null then
    select id into fz from fahrzeug where kunde_id = k and upper(regexp_replace(kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g')) limit 1;
    if fz is null then
      insert into fahrzeug (kunde_id, kennzeichen, marke) values (k, t.kennzeichen, nullif(split_part(coalesce(t.fahrzeug, ''), ' ', 1), '')) returning id into fz;
    end if;
  end if;

  -- freien Platz suchen (passende Art zuerst)
  select coalesce(l.platz_art, 'egal') into v_art from termin_leistung l where l.id = t.leistung_id;
  select h.id into buehne from hebebuehne h
   where h.aktiv and (coalesce(v_art, 'egal') = 'egal' or h.art = v_art)
     and not exists (select 1 from auftrag x where x.buehne_id = h.id and x.status in ('angenommen', 'in_arbeit') and x.termin is not null
                       and x.termin < t.start + make_interval(mins => t.dauer_min) and x.termin + make_interval(mins => x.dauer_min) > t.start)
   order by (h.art = coalesce(v_art, 'buehne')) desc, h.sort limit 1;

  insert into auftrag (kunde_id, fahrzeug_id, termin, dauer_min, buehne_id, kundenwunsch, interne_notiz, quelle, aktionstag_id)
  values (k, fz, t.start, t.dauer_min, buehne, t.leistung || coalesce(E'\n' || t.notiz, ''),
          'Online gebucht' || coalesce(' · ' || t.fahrzeug, ''), case when t.aktionstag_id is null then 'online' else 'aktion' end, t.aktionstag_id)
  returning id into a;
  update termin_anfrage set status = 'bestaetigt', auftrag_id = a, bearbeitet_am = now(), bearbeitet_von = app_benutzer() where id = t.id;
  return a;
end $$;

-- ---------- Bestellungen ----------
create sequence if not exists bestellung_nr_seq;
create table if not exists bestellung (
  id           uuid primary key default gen_random_uuid(),
  nr           text not null unique,
  lieferant_id uuid not null references lieferant(id),
  status       text not null default 'entwurf' check (status in ('entwurf', 'bestellt', 'geliefert', 'storniert')),
  notiz        text,
  erstellt_am  timestamptz not null default now(),
  bestellt_am  timestamptz,
  geliefert_am timestamptz,
  gesendet_an  text,
  erstellt_von text not null default app_benutzer()
);
-- Nummer je Jahr fortlaufend (ohne Sequenz – die springt nach Neustarts gern um 32 weiter)
alter table bestellung alter column nr drop default;
create or replace function trg_bestellung_nr() returns trigger
language plpgsql as $$
declare pfx text := 'B-' || to_char(current_date, 'YYYY') || '-';
begin
  if new.nr is null then
    select pfx || lpad((coalesce(max(substring(nr from length(pfx) + 1)::int), 0) + 1)::text, 4, '0')
      into new.nr from bestellung where nr like pfx || '%';
  end if;
  return new;
end $$;
drop trigger if exists bestellung_nr on bestellung;
create trigger bestellung_nr before insert on bestellung for each row execute function trg_bestellung_nr();

create table if not exists bestellposition (
  id            uuid primary key default gen_random_uuid(),
  bestellung_id uuid not null references bestellung(id) on delete cascade,
  artikel_id    uuid references artikel(id),
  bezeichnung   text not null,
  artikelnr     text,
  menge         numeric(12,3) not null check (menge > 0),
  einheit       text not null default 'Stk',
  ek_netto      numeric(12,4)
);
create index if not exists bestellposition_best_idx on bestellposition (bestellung_id);
drop trigger if exists bestellung_audit on bestellung;
create trigger bestellung_audit after insert or update or delete on bestellung for each row execute function trg_audit();

-- Positionen nur im Entwurf ändern
create or replace function trg_bestellpos_schutz() returns trigger
language plpgsql as $$
begin
  if (select status from bestellung where id = coalesce(new.bestellung_id, old.bestellung_id)) <> 'entwurf' then
    raise exception 'Bestellung ist schon verschickt – Positionen nicht mehr änderbar';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists bestellpos_schutz on bestellposition;
create trigger bestellpos_schutz before insert or update or delete on bestellposition for each row execute function trg_bestellpos_schutz();

/** Bestellvorschlag: Mindestbestand + erwarteter Bedarf der nächsten 4 Wochen
    (Verbrauch der letzten 90 Tage oder – wenn höher – dieselben 4 Wochen im Vorjahr, für die Saison) */
-- Wird in 027 erweitert; erneutes Einspielen darf die View nicht zurückbauen.
do $v$ begin
  execute $q$create or replace view v_bestellvorschlag as
with v as (
  select l.artikel_id,
         -coalesce(sum(l.menge) filter (where l.art in ('verkauf', 'eigenverbrauch') and l.erstellt_am > now() - interval '90 days'), 0) as verbrauch_90,
         -coalesce(sum(l.menge) filter (where l.art in ('verkauf', 'eigenverbrauch')
                                          and l.erstellt_am >= now() - interval '365 days' and l.erstellt_am < now() - interval '337 days'), 0) as vorjahr_4w
    from lagerbewegung l group by l.artikel_id
), offen as (
  select p.artikel_id, sum(p.menge) as menge from bestellposition p join bestellung b on b.id = p.bestellung_id
   where b.status in ('entwurf', 'bestellt') group by p.artikel_id
), basis as (
  select b.id as artikel_id, b.artikelnr, b.bezeichnung, b.kategorie, b.einheit, b.ek_netto, b.mindestbestand, b.bestand,
         a.lieferant_id, li.name as lieferant, li.email as lieferant_email,
         coalesce(v.verbrauch_90, 0) as verbrauch_90, coalesce(v.vorjahr_4w, 0) as vorjahr_4w,
         greatest(coalesce(v.verbrauch_90, 0) / 90.0 * 28, coalesce(v.vorjahr_4w, 0)) as bedarf_4w,
         coalesce(o.menge, 0) as offen_bestellt
    from v_lagerbestand b
    join artikel a on a.id = b.id
    left join lieferant li on li.id = a.lieferant_id
    left join v on v.artikel_id = b.id
    left join offen o on o.artikel_id = b.id
)
select *,
       ceil(greatest(mindestbestand + bedarf_4w - bestand - offen_bestellt, 0))::numeric as vorschlag,
       case when bestand + offen_bestellt < mindestbestand then 'unter Mindestbestand'
            when vorjahr_4w > verbrauch_90 / 90.0 * 28 and vorjahr_4w > 0 then 'Saison: Vorjahr ' || trim(to_char(vorjahr_4w, 'FM999990.##')) || ' in 4 Wochen'
            else 'reicht keine 2 Wochen' end as grund
  from basis
 where bestand + offen_bestellt < mindestbestand
    or (bedarf_4w > 0 and bestand + offen_bestellt < bedarf_4w / 2)$q$;
exception when invalid_table_definition then
  null; -- eine spätere Migration hat die View bereits erweitert
end $v$;

-- ---------- Rechte ----------
do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['hebebuehne', 'betriebsruhe', 'termin_leistung', 'aktionstag', 'termin_anfrage', 'bestellung', 'bestellposition'] loop
      execute format('alter table %I enable row level security', t);
      if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_angemeldet') then
        execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
      end if;
      execute format('revoke all on %I from anon', t);
    end loop;
    revoke all on v_bestellvorschlag from anon;
    revoke execute on function termin_uebernehmen(uuid, uuid), termin_frei(timestamptz, int, text, uuid) from anon, public;
    grant execute on function termin_uebernehmen(uuid, uuid), termin_frei(timestamptz, int, text, uuid) to authenticated;
    grant execute on function termin_angebot(), termin_slots(uuid, date, int), aktion_slots(uuid),
      termin_buchen(timestamptz, text, text, text, text, text, text, uuid, uuid, text), feiertag_by(date) to anon, authenticated;
  end if;
end $$;
