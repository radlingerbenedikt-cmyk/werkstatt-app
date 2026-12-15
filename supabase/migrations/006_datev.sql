-- =====================================================================
--  DATEV-Export für den Steuerberater
--  * Einstellungen (Berater-/Mandantennummer, Kontenrahmen, Konten)
--  * Protokoll aller Exporte (nur anfügen) – verhindert Doppelexporte
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table firma add column if not exists datev_beraternummer   int;
alter table firma add column if not exists datev_mandantennummer int;
alter table firma add column if not exists datev_kontenrahmen    text not null default '03'
  check (datev_kontenrahmen in ('03', '04'));
alter table firma add column if not exists datev_sachkontenlaenge int not null default 4
  check (datev_sachkontenlaenge between 4 and 8);
alter table firma add column if not exists datev_wj_beginn_monat int not null default 1
  check (datev_wj_beginn_monat between 1 and 12);
alter table firma add column if not exists datev_debitoren       text not null default 'einzeln'
  check (datev_debitoren in ('einzeln', 'sammel'));
alter table firma add column if not exists datev_konten          jsonb not null default '{}'::jsonb;  -- Abweichende Konten

create table if not exists datev_export (
  id             bigint generated always as identity primary key,
  datum_von      date not null,
  datum_bis      date not null,
  inhalt         text[] not null,          -- z. B. {ausgangsrechnungen,zahlungen,debitoren,belege}
  anzahl_buchungen int not null default 0,
  summe_umsatz   numeric(14,2),
  rechnungen     text[] not null default '{}',
  datei          text,
  erstellt_am    timestamptz not null default now(),
  erstellt_von   text not null default app_benutzer()
);

drop trigger if exists datev_export_nur_anfuegen on datev_export;
create trigger datev_export_nur_anfuegen before update or delete on datev_export
  for each row execute function trg_nur_anfuegen();

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table datev_export enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'datev_export' and policyname = 'datev_export_angemeldet') then
      create policy datev_export_angemeldet on datev_export for all to authenticated using (true) with check (true);
    end if;
    revoke all on datev_export from anon;
    revoke update, delete, truncate on datev_export from authenticated;
  end if;
end $$;
