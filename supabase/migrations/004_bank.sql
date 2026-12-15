-- =====================================================================
--  Bankabgleich
--  Kontoauszüge (CAMT.053 / CSV) werden importiert. Jeder Umsatz kann
--  einer Ausgangsrechnung (→ Zahlung wird gebucht) oder einer
--  Eingangsrechnung (Lieferant bezahlt) zugeordnet werden.
--
--  GoBD: Die importierten Bankdaten selbst sind unveränderbar und nicht
--  löschbar. Änderbar ist nur die Zuordnung (Status, Verknüpfung, Notiz).
--  Eine aufgehobene Zuordnung bucht eine Gegenbuchung, nichts wird gelöscht.
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists bankumsatz (
  id                bigint generated always as identity primary key,
  buchungsdatum     date not null,
  valuta            date,
  betrag            numeric(12,2) not null check (betrag <> 0),   -- + Eingang / − Ausgang
  waehrung          text not null default 'EUR',
  gegenpartei       text,
  gegenpartei_iban  text,
  verwendungszweck  text,
  referenz          text,
  import_hash       text not null unique,                         -- verhindert Doppelimport
  import_datei      text,
  import_am         timestamptz not null default now(),
  import_von        text not null default app_benutzer(),
  status            text not null default 'offen' check (status in ('offen', 'zugeordnet', 'ignoriert')),
  rechnung_id       uuid references rechnung(id),
  zahlung_id        bigint references zahlung(id),
  wareneingang_id   uuid references wareneingang(id),
  notiz             text
);
create index if not exists bankumsatz_status_idx on bankumsatz (status, buchungsdatum desc);

-- Bankdaten schützen: nur Zuordnungsfelder dürfen sich ändern
create or replace function trg_bankumsatz_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'GoBD: Importierte Bankumsätze dürfen nicht gelöscht werden – bitte „ignorieren“.';
  end if;
  if (to_jsonb(new) - array['status', 'rechnung_id', 'zahlung_id', 'wareneingang_id', 'notiz'])
     is distinct from (to_jsonb(old) - array['status', 'rechnung_id', 'zahlung_id', 'wareneingang_id', 'notiz']) then
    raise exception 'GoBD: Bankdaten (Datum, Betrag, Gegenpartei, Verwendungszweck) sind unveränderbar.';
  end if;
  return new;
end $$;

drop trigger if exists bankumsatz_schutz on bankumsatz;
create trigger bankumsatz_schutz before update or delete on bankumsatz
  for each row execute function trg_bankumsatz_schutz();

drop trigger if exists bankumsatz_kein_truncate on bankumsatz;
create trigger bankumsatz_kein_truncate before truncate on bankumsatz
  for each statement execute function trg_nur_anfuegen();

drop trigger if exists bankumsatz_audit on bankumsatz;
create trigger bankumsatz_audit after insert or update or delete on bankumsatz
  for each row execute function trg_audit();

-- Zahlungseingang → Ausgangsrechnung (bucht eine Zahlung)
create or replace function bank_zuordnen(p_umsatz bigint, p_rechnung uuid) returns bankumsatz
language plpgsql as $$
declare
  u bankumsatz;
  r rechnung;
  z bigint;
  v_offen numeric(12,2);
begin
  select * into u from bankumsatz where id = p_umsatz for update;
  if not found then raise exception 'Bankumsatz nicht gefunden'; end if;
  if u.status <> 'offen' then raise exception 'Umsatz ist bereits %', u.status; end if;
  if u.betrag <= 0 then raise exception 'Nur Zahlungseingänge können einer Ausgangsrechnung zugeordnet werden.'; end if;
  select * into r from rechnung where id = p_rechnung;
  if not found or r.status <> 'festgeschrieben' or r.typ <> 'rechnung' then
    raise exception 'Nur festgeschriebene Rechnungen können bezahlt werden.';
  end if;
  if exists (select 1 from rechnung where storno_von_id = p_rechnung) then
    raise exception 'Rechnung % ist storniert.', r.rechnungsnr;
  end if;
  v_offen := r.summe_brutto - coalesce((select sum(betrag) from zahlung where rechnung_id = p_rechnung), 0);
  if v_offen <= 0 then
    raise exception 'Rechnung % ist bereits vollständig bezahlt.', r.rechnungsnr;
  end if;
  if u.betrag > v_offen + 0.01 then
    raise exception 'Zahlung (% €) ist höher als der offene Betrag von % (% €). Bitte prüfen – ggf. Umsatz ignorieren und Rückerstattung klären.', u.betrag, r.rechnungsnr, v_offen;
  end if;

  insert into zahlung (rechnung_id, betrag, datum, art, bemerkung)
  values (p_rechnung, u.betrag, u.buchungsdatum, 'ueberweisung',
          left('Bank: ' || coalesce(u.gegenpartei, '') || ' – ' || coalesce(u.verwendungszweck, ''), 250))
  returning id into z;

  update bankumsatz set status = 'zugeordnet', rechnung_id = p_rechnung, zahlung_id = z
   where id = p_umsatz returning * into u;
  return u;
end $$;

-- Zahlungsausgang → Eingangsrechnung (Lieferant bezahlt)
create or replace function bank_lieferant_bezahlt(p_umsatz bigint, p_wareneingang uuid) returns bankumsatz
language plpgsql as $$
declare
  u bankumsatz;
begin
  select * into u from bankumsatz where id = p_umsatz for update;
  if not found then raise exception 'Bankumsatz nicht gefunden'; end if;
  if u.status <> 'offen' then raise exception 'Umsatz ist bereits %', u.status; end if;
  if u.betrag >= 0 then raise exception 'Nur Zahlungsausgänge können einer Lieferantenrechnung zugeordnet werden.'; end if;
  if not exists (select 1 from wareneingang where id = p_wareneingang) then raise exception 'Wareneingang nicht gefunden'; end if;
  if exists (select 1 from bankumsatz where wareneingang_id = p_wareneingang and status = 'zugeordnet') then
    raise exception 'Diese Lieferantenrechnung ist bereits als bezahlt zugeordnet.';
  end if;
  update bankumsatz set status = 'zugeordnet', wareneingang_id = p_wareneingang
   where id = p_umsatz returning * into u;
  return u;
end $$;

-- Zuordnung aufheben: Zahlung wird per Gegenbuchung neutralisiert
create or replace function bank_zuordnung_aufheben(p_umsatz bigint, p_grund text) returns bankumsatz
language plpgsql as $$
declare
  u bankumsatz;
  z zahlung;
begin
  select * into u from bankumsatz where id = p_umsatz for update;
  if not found then raise exception 'Bankumsatz nicht gefunden'; end if;
  if u.status = 'offen' then raise exception 'Umsatz ist nicht zugeordnet.'; end if;
  if u.zahlung_id is not null then
    select * into z from zahlung where id = u.zahlung_id;
    insert into zahlung (rechnung_id, betrag, datum, art, bemerkung)
    values (z.rechnung_id, -z.betrag, current_date, z.art, left('Storno Bankzuordnung: ' || coalesce(p_grund, ''), 250));
  end if;
  update bankumsatz
     set status = 'offen', rechnung_id = null, zahlung_id = null, wareneingang_id = null,
         notiz = trim(both ' ' from coalesce(notiz, '') || ' Zuordnung aufgehoben ' || to_char(now(), 'DD.MM.YYYY') || ': ' || coalesce(p_grund, ''))
   where id = p_umsatz returning * into u;
  return u;
end $$;

-- Eingangsrechnungen inkl. Bezahlt-Status
drop view if exists v_eingangsrechnungen;
create view v_eingangsrechnungen as
select w.id, w.nummer, w.status, w.datum, w.rechnung_lieferant_nr, w.faellig_am,
       l.name as lieferant, w.beleg_format, w.beleg_netto, w.beleg_ust, w.beleg_brutto,
       b.buchungsdatum as bezahlt_am,
       (b.id is not null) as bezahlt
  from wareneingang w
  left join lieferant l on l.id = w.lieferant_id
  left join lateral (select id, buchungsdatum from bankumsatz
                      where wareneingang_id = w.id and status = 'zugeordnet' limit 1) b on true
 where w.beleg_xml is not null or w.rechnung_lieferant_nr is not null;

-- Supabase: Zugriff nur für angemeldete Benutzer
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table bankumsatz enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'bankumsatz' and policyname = 'bankumsatz_angemeldet') then
      create policy bankumsatz_angemeldet on bankumsatz for all to authenticated using (true) with check (true);
    end if;
    revoke all on bankumsatz from anon;
    revoke delete, truncate on bankumsatz from authenticated;
  end if;
end $$;
