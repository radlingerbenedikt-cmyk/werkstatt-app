-- =====================================================================
--  100: Eigene Etikettenvorlagen für alle Geräte des Betriebs
--    Jeder freigeschaltete Mitarbeiter kann Vorlagen anlegen und ändern. Gelöscht wird nicht, nur ausgeblendet (aktiv = false);
--    jede Änderung steht im Protokoll. Benötigt 099. Mehrfach ausführbar.
-- =====================================================================
create table if not exists etikett_vorlage (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  text         text not null,
  qr           boolean not null default false,
  format       text,
  aktiv        boolean not null default true,
  erstellt_am  timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(erstellt_am)),                                    -- Regeln aus 078 und 079
  constraint eingaben_gueltig check (length(btrim(name)) between 1 and 40 and length(btrim(text)) between 1 and 400 and length(format) <= 20
    and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create unique index if not exists etikett_vorlage_name_uidx on etikett_vorlage (lower(btrim(name))) where aktiv;

drop trigger if exists etikett_vorlage_audit on etikett_vorlage;
create trigger etikett_vorlage_audit after insert or update or delete on etikett_vorlage for each row execute function trg_audit();

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  alter table etikett_vorlage enable row level security;
  revoke all on etikett_vorlage from anon, authenticated;
  drop policy if exists etikett_vorlage_angemeldet on etikett_vorlage;
  create policy etikett_vorlage_angemeldet on etikett_vorlage for all to authenticated using (true) with check (true);   -- dazu gilt „nur_mitarbeiter“
  grant select, insert, update on etikett_vorlage to authenticated;
  grant all on etikett_vorlage to service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
