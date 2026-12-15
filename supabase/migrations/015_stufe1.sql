-- =====================================================================
--  Stufe 1: Zeiterfassung je Auftrag, Nachkalkulation, Datensicherung
--  (GiroCode und Plausi-Wächter brauchen nichts in der Datenbank)
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Einstellungen ----------
alter table firma add column if not exists kostensatz_stunde numeric(10,2) not null default 45;   -- eigene Kosten je Arbeitsstunde
alter table firma add column if not exists sicherung_tage int not null default 7;                -- Erinnerung, wenn letzte Sicherung älter

-- ---------- Zeiterfassung ----------
create table if not exists auftrag_zeit (
  id          uuid primary key default gen_random_uuid(),
  auftrag_id  uuid not null references auftrag(id) on delete cascade,
  start       timestamptz not null default now(),
  ende        timestamptz,
  notiz       text,
  erfasst_von text not null default app_benutzer(),
  constraint auftrag_zeit_reihenfolge check (ende is null or ende > start)
);
create index if not exists auftrag_zeit_auftrag_idx on auftrag_zeit (auftrag_id);
create unique index if not exists auftrag_zeit_laeuft_uidx on auftrag_zeit (auftrag_id) where ende is null;

drop trigger if exists auftrag_zeit_audit on auftrag_zeit;
create trigger auftrag_zeit_audit after insert or update or delete on auftrag_zeit
  for each row execute function trg_audit();

-- Nach der Abrechnung keine Änderungen mehr an den Zeiten (Nachkalkulation bleibt nachvollziehbar)
create or replace function trg_zeit_schutz() returns trigger
language plpgsql as $$
declare v_status auftragsstatus;
begin
  select status into v_status from auftrag where id = coalesce(new.auftrag_id, old.auftrag_id);
  if v_status = 'abgerechnet' and tg_op <> 'INSERT' and not (tg_op = 'UPDATE' and old.ende is null and new.ende is not null) then
    raise exception 'Auftrag ist abgerechnet – Arbeitszeiten können nicht mehr geändert werden';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists auftrag_zeit_schutz on auftrag_zeit;
create trigger auftrag_zeit_schutz before update or delete on auftrag_zeit
  for each row execute function trg_zeit_schutz();

/** Uhr starten – eine laufende Uhr an einem anderen Auftrag wird dabei angehalten.
    p_zeit erlaubt Offline-Buchungen mit dem Zeitpunkt vom Handy. */
create or replace function zeit_start(p_auftrag uuid, p_zeit timestamptz default null) returns auftrag_zeit
language plpgsql as $$
declare
  v_t timestamptz := coalesce(p_zeit, now());
  v auftrag_zeit;
begin
  select * into v from auftrag_zeit where auftrag_id = p_auftrag and ende is null;
  if found then return v; end if;
  update auftrag_zeit set ende = greatest(v_t, start + interval '1 minute') where ende is null and auftrag_id <> p_auftrag;
  insert into auftrag_zeit (auftrag_id, start) values (p_auftrag, v_t) returning * into v;
  return v;
end $$;

create or replace function zeit_stopp(p_auftrag uuid, p_zeit timestamptz default null) returns auftrag_zeit
language plpgsql as $$
declare v auftrag_zeit;
begin
  update auftrag_zeit set ende = greatest(coalesce(p_zeit, now()), start + interval '1 minute')
   where auftrag_id = p_auftrag and ende is null returning * into v;
  return v;
end $$;

create or replace view v_auftrag_zeit as
select a.id as auftrag_id,
       coalesce(sum(extract(epoch from (coalesce(z.ende, now()) - z.start)) / 60), 0)::int as minuten,
       bool_or(z.ende is null) as laeuft,
       max(z.start) filter (where z.ende is null) as laeuft_seit
  from auftrag a
  left join auftrag_zeit z on z.auftrag_id = a.id
 group by a.id;

-- ---------- Nachkalkulation ----------
-- Je festgeschriebener (nicht stornierter) Rechnung: Erlös, Materialeinsatz, Ist-Zeit, Ergebnis
-- Wird in 026/030 erweitert; erneutes Einspielen (Demo-Start) darf die View nicht zurückbauen.
do $v$ begin
  execute $q$create or replace view v_nachkalkulation as
with pos as (
  select p.rechnung_id,
         sum(p.betrag_netto) filter (where coalesce(ar.kategorie::text, '') in ('arbeit')
                                        or p.einheit ilike 'std%' or p.einheit ilike 'aw%')          as erloes_arbeit,
         sum(round(p.menge * coalesce(p.ek_netto, 0), 2))                                            as material_ek,
         sum(p.menge * case when p.einheit ilike 'std%' then 60 when p.einheit ilike 'aw%' then 6 else 0 end) as soll_minuten,
         count(*) filter (where p.ek_netto is null and ar.kategorie::text in ('teil', 'oel', 'reifen')) as ohne_ek
    from rechnungsposition p
    left join artikel ar on ar.id = p.artikel_id
   group by p.rechnung_id
), zeit as (
  select auftrag_id, sum(extract(epoch from (z.ende - z.start)) / 60)::int as ist_minuten
    from auftrag_zeit z where z.ende is not null group by auftrag_id
)
select r.id as rechnung_id, r.rechnungsnr, r.rechnungsdatum, r.auftrag_id,
       r.kunde_id, coalesce(r.kunde_snapshot ->> 'anzeigename', '') as kunde,
       coalesce(r.fahrzeug_snapshot ->> 'kennzeichen', '') as kennzeichen,
       r.summe_netto as erloes_netto,
       coalesce(pos.erloes_arbeit, 0) as erloes_arbeit,
       coalesce(pos.material_ek, 0) as material_ek,
       r.summe_netto - coalesce(pos.material_ek, 0) as rohertrag,
       coalesce(pos.soll_minuten, 0)::int as soll_minuten,
       zeit.ist_minuten,
       round(coalesce(zeit.ist_minuten, 0) / 60.0 * f.kostensatz_stunde, 2) as lohnkosten,
       r.summe_netto - coalesce(pos.material_ek, 0) - round(coalesce(zeit.ist_minuten, 0) / 60.0 * f.kostensatz_stunde, 2) as ergebnis,
       case when zeit.ist_minuten > 0 then round((r.summe_netto - coalesce(pos.material_ek, 0)) / (zeit.ist_minuten / 60.0), 2) end as stundenertrag,
       coalesce(pos.ohne_ek, 0)::int as positionen_ohne_ek
  from rechnung r
  cross join firma f
  left join pos on pos.rechnung_id = r.id
  left join zeit on zeit.auftrag_id = r.auftrag_id
 where r.status = 'festgeschrieben' and r.typ = 'rechnung'
   and not exists (select 1 from rechnung s where s.storno_von_id = r.id)$q$;
exception when invalid_table_definition then
  null; -- eine spätere Migration hat die View bereits erweitert
end $v$;

-- ---------- Datensicherung ----------
create table if not exists datensicherung (
  id          bigint generated always as identity primary key,
  erstellt_am timestamptz not null default now(),
  art         text not null default 'manuell' check (art in ('manuell', 'automatisch')),
  datei       text not null,
  bytes       bigint,
  tabellen    int,
  datensaetze bigint,
  sha256      text,
  verschluesselt boolean not null default false,
  erstellt_von text not null default app_benutzer()
);
drop trigger if exists datensicherung_nur_anfuegen on datensicherung;
create trigger datensicherung_nur_anfuegen before update or delete on datensicherung
  for each row execute function trg_nur_anfuegen();

/** Welche Tabellen in die Sicherung gehören (alles im Schema public) */
create or replace function sicherung_tabellen() returns setof text
language sql stable as $$
  select table_name::text from information_schema.tables
   where table_schema = 'public' and table_type = 'BASE TABLE'
   order by 1
$$;

do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['auftrag_zeit', 'datensicherung'] loop
      execute format('alter table %I enable row level security', t);
      if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_angemeldet') then
        execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
      end if;
      execute format('revoke all on %I from anon', t);
    end loop;
    revoke all on v_nachkalkulation, v_auftrag_zeit from anon;
    revoke execute on function zeit_start(uuid, timestamptz), zeit_stopp(uuid, timestamptz), sicherung_tabellen() from anon, public;
    grant execute on function zeit_start(uuid, timestamptz), zeit_stopp(uuid, timestamptz), sicherung_tabellen() to authenticated;
  end if;
end $$;

-- Privater Bucket für die automatischen Sicherungen (nur Service-Rolle schreibt, Angemeldete dürfen herunterladen)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('sicherung', 'sicherung', false) on conflict (id) do nothing;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'sicherung_lesen') then
      create policy sicherung_lesen on storage.objects for select to authenticated using (bucket_id = 'sicherung');
    end if;
  end if;
end $$;
