-- =====================================================================
--  Paket 3: Schneller arbeiten
--  1. Posteingang für Rechnungen per E-Mail (Belege bleiben erhalten)
--  2. Inventur per Handy (zählen, Differenzen buchen)
--  3. Ladenhüter-Übersicht, Datum der letzten EK-Änderung
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Posteingang
-- ---------------------------------------------------------------------
create table if not exists posteingang (
  id               uuid primary key default gen_random_uuid(),
  nachricht_id     text,                    -- Message-ID der E-Mail
  absender         text,
  betreff          text,
  empfangen_am     timestamptz not null default now(),
  dateiname        text not null,
  mime_typ         text,
  inhalt_base64    text not null,           -- Original-Anhang (Beleg, GoBD: unverändert aufbewahren)
  sha256           text,
  groesse          int,
  status           text not null default 'neu' check (status in ('neu', 'importiert', 'ignoriert')),
  wareneingang_id  uuid references wareneingang(id),
  notiz            text,
  erstellt_am      timestamptz not null default now()
);
create unique index if not exists posteingang_eindeutig_idx on posteingang (coalesce(nachricht_id, ''), dateiname, coalesce(sha256, ''));
create index if not exists posteingang_status_idx on posteingang (status, empfangen_am desc);

-- Anhang bleibt unverändert, nur Bearbeitungsstand darf sich ändern; nichts wird gelöscht
create or replace function trg_posteingang_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Belege aus dem Posteingang werden nicht gelöscht – stattdessen „ignorieren“.'; end if;
  if (to_jsonb(new) - 'status' - 'wareneingang_id' - 'notiz') is distinct from (to_jsonb(old) - 'status' - 'wareneingang_id' - 'notiz') then
    raise exception 'Der empfangene Beleg kann nicht geändert werden.';
  end if;
  return new;
end $$;
drop trigger if exists posteingang_schutz on posteingang;
create trigger posteingang_schutz before update or delete on posteingang
  for each row execute function trg_posteingang_schutz();
drop trigger if exists posteingang_audit on posteingang;
create trigger posteingang_audit after insert or update on posteingang for each row execute function trg_audit();

-- ---------------------------------------------------------------------
-- 2. Inventur
-- ---------------------------------------------------------------------
create table if not exists inventur (
  id           uuid primary key default gen_random_uuid(),
  bezeichnung  text not null default ('Inventur ' || to_char(current_date, 'DD.MM.YYYY')),
  stichtag     date not null default current_date,
  status       text not null default 'offen' check (status in ('offen', 'gebucht')),
  gebucht_am   timestamptz,
  gebucht_von  text,
  erstellt_am  timestamptz not null default now(),
  erstellt_von text not null default app_benutzer()
);
create table if not exists inventur_position (
  id           uuid primary key default gen_random_uuid(),
  inventur_id  uuid not null references inventur(id),
  artikel_id   uuid not null references artikel(id),
  soll         numeric(12,3) not null,     -- Buchbestand zum Zeitpunkt des Zählens
  ist          numeric(12,3) not null check (ist >= 0),
  gezaehlt_am  timestamptz not null default now(),
  gezaehlt_von text not null default app_benutzer(),
  unique (inventur_id, artikel_id)
);

create or replace function trg_inventur_schutz() returns trigger
language plpgsql as $$
declare v_status text;
begin
  if tg_table_name = 'inventur' then
    if tg_op = 'DELETE' then
      if old.status = 'gebucht' then raise exception 'Gebuchte Inventur kann nicht gelöscht werden.'; end if;
      return old;
    end if;
    if old.status = 'gebucht' then raise exception 'Gebuchte Inventur ist unveränderbar.'; end if;
    return new;
  end if;
  select status into v_status from inventur where id = coalesce(new.inventur_id, old.inventur_id);
  if v_status = 'gebucht' then raise exception 'Zählungen einer gebuchten Inventur sind unveränderbar.'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists inventur_schutz on inventur;
create trigger inventur_schutz before update or delete on inventur for each row execute function trg_inventur_schutz();
drop trigger if exists inventur_position_schutz on inventur_position;
create trigger inventur_position_schutz before insert or update or delete on inventur_position for each row execute function trg_inventur_schutz();

do $$
declare t text;
begin
  foreach t in array array['inventur', 'inventur_position'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

-- Differenzen (Ist − Soll beim Zählen) als Inventurbewegung buchen
create or replace function inventur_buchen(p_id uuid) returns int
language plpgsql as $$
declare
  i inventur;
  v_n int := 0;
  p record;
begin
  select * into i from inventur where id = p_id for update;
  if not found then raise exception 'Inventur nicht gefunden'; end if;
  if i.status = 'gebucht' then raise exception 'Inventur ist bereits gebucht'; end if;
  for p in select ip.*, a.ek_netto, a.artikelnr from inventur_position ip join artikel a on a.id = ip.artikel_id
            where ip.inventur_id = p_id and ip.ist <> ip.soll loop
    insert into lagerbewegung (artikel_id, menge, art, ek_netto, bemerkung)
    values (p.artikel_id, p.ist - p.soll, 'inventur', p.ek_netto, i.bezeichnung || ': gezählt ' || p.ist || ', Buchbestand ' || p.soll);
    v_n := v_n + 1;
  end loop;
  update inventur set status = 'gebucht', gebucht_am = now(), gebucht_von = app_benutzer() where id = p_id;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- 3. Ladenhüter & Preispflege
-- ---------------------------------------------------------------------
alter table artikel add column if not exists ek_geaendert_am date;

create or replace view v_ladenhueter as
select b.id, b.artikelnr, b.bezeichnung, b.kategorie, b.einheit, b.lagerplatz, b.bestand, b.lagerwert_ek,
       (select max(erstellt_am) from lagerbewegung l where l.artikel_id = b.id and l.menge < 0 and l.art = 'verkauf') as letzter_verkauf,
       (select max(erstellt_am) from lagerbewegung l where l.artikel_id = b.id and l.menge > 0) as letzter_zugang
  from v_lagerbestand b
 where b.bestand > 0
   and not exists (select 1 from lagerbewegung l where l.artikel_id = b.id and l.menge < 0 and l.art = 'verkauf' and l.erstellt_am > now() - interval '12 months')
   and not exists (select 1 from lagerbewegung l where l.artikel_id = b.id and l.menge > 0 and l.erstellt_am > now() - interval '6 months');

-- ---------------------------------------------------------------------
-- Supabase-Rechte
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['posteingang', 'inventur', 'inventur_position'] loop
      execute format('alter table %I enable row level security', t);
      if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_angemeldet') then
        execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
      end if;
      execute format('revoke all on %I from anon', t);
    end loop;
    revoke delete, truncate on posteingang from authenticated;
  end if;
end $$;
