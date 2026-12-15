-- =====================================================================
--  HU/AU-Abrechnung aus Sammelrechnungen der Prüforganisation
--  (DEKRA, GTÜ, TÜV, KÜS …). Jede Prüfung wird einzeln festgehalten,
--  dem Fahrzeug zugeordnet und mit Aufschlag an den Kunden berechnet.
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table firma add column if not exists hu_aufschlag_prozent numeric(6,2) not null default 20;

create table if not exists hu_pruefung (
  id                 uuid primary key default gen_random_uuid(),
  pruefstelle        text,                          -- z. B. DEKRA, GTÜ
  sammelrechnung_nr  text,
  pruefdatum         date not null,
  kennzeichen        text,
  fin                text,
  pruefart           text not null default 'HU',   -- HU, AU, HU+AU, Nachprüfung, Sonstige
  bericht_nr         text,
  ek_netto           numeric(12,2) not null,
  vk_netto           numeric(12,2),
  fahrzeug_id        uuid references fahrzeug(id),
  kunde_id           uuid references kunde(id),
  auftrag_id         uuid references auftrag(id),
  wareneingang_id    uuid references wareneingang(id),
  status             text not null default 'offen' check (status in ('offen', 'berechnet', 'nicht_berechnen')),
  notiz              text,
  erstellt_am        timestamptz not null default now(),
  erstellt_von       text not null default app_benutzer()
);
create index if not exists hu_pruefung_fahrzeug_idx on hu_pruefung (fahrzeug_id);
-- dieselbe Prüfung nicht zweimal abrechnen
create unique index if not exists hu_pruefung_eindeutig_idx
  on hu_pruefung (coalesce(pruefstelle, ''), coalesce(sammelrechnung_nr, ''), upper(replace(coalesce(kennzeichen, fin, ''), ' ', '')), pruefdatum, pruefart);

drop trigger if exists hu_pruefung_audit on hu_pruefung;
create trigger hu_pruefung_audit after insert or update or delete on hu_pruefung
  for each row execute function trg_audit();

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table hu_pruefung enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'hu_pruefung' and policyname = 'hu_pruefung_angemeldet') then
      create policy hu_pruefung_angemeldet on hu_pruefung for all to authenticated using (true) with check (true);
    end if;
    revoke all on hu_pruefung from anon;
  end if;
end $$;
