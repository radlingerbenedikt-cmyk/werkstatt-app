-- =====================================================================
--  Meldungen & Push-Nachrichten
--  * meldung: Ereignisse, die die Werkstatt mitbekommen soll
--    (Kunde hat freigegeben/abgelehnt, neue Rechnung im Posteingang)
--  * push_abo: Geräte, die Push-Nachrichten bekommen
--  Push verschickt die Edge Function „push-senden“ – ausgelöst über einen
--  Database Webhook auf „meldung“ (siehe Anleitung).
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists meldung (
  id          bigint generated always as identity primary key,
  art         text not null,                -- freigabe, posteingang, …
  titel       text not null,
  text        text,
  link        text,                         -- z. B. #/halle/<auftrag>
  erstellt_am timestamptz not null default now()
);
create index if not exists meldung_zeit_idx on meldung (erstellt_am desc);

create table if not exists push_abo (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  geraet      text,
  benutzer    text not null default app_benutzer(),
  aktiv       boolean not null default true,
  erstellt_am timestamptz not null default now()
);

-- Kunde hat entschieden → Meldung
create or replace function trg_meldung_freigabe() returns trigger
language plpgsql security definer set search_path = public as $$
declare kz text; k text;
begin
  if new.status in ('freigegeben', 'abgelehnt') and old.status = 'offen' then
    select fz.kennzeichen, ku.anzeigename into kz, k
      from auftrag a join kunde ku on ku.id = a.kunde_id left join fahrzeug fz on fz.id = a.fahrzeug_id where a.id = new.auftrag_id;
    insert into meldung (art, titel, text, link)
    values ('freigabe',
            case when new.status = 'freigegeben' then '✔ Freigegeben: ' else '✕ Abgelehnt: ' end || coalesce(kz, k, 'Auftrag'),
            new.text || ' (' || replace(to_char(round(new.betrag_netto * (1 + new.ust_satz / 100), 2), 'FM9999990.00'), '.', ',') || ' €) – ' || coalesce(new.entschieden_von, k),
            '#/halle/' || new.auftrag_id);
  end if;
  return new;
end $$;
drop trigger if exists freigabe_meldung on freigabe;
create trigger freigabe_meldung after update on freigabe for each row execute function trg_meldung_freigabe();

-- Neue Rechnung per E-Mail → Meldung
create or replace function trg_meldung_posteingang() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into meldung (art, titel, text, link)
  values ('posteingang', 'Neue Rechnung per E-Mail', coalesce(new.absender, '') || ' – ' || new.dateiname, '#/posteingang');
  return new;
end $$;
drop trigger if exists posteingang_meldung on posteingang;
create trigger posteingang_meldung after insert on posteingang for each row execute function trg_meldung_posteingang();

do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['meldung', 'push_abo'] loop
      execute format('alter table %I enable row level security', t);
      if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_angemeldet') then
        execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
      end if;
      execute format('revoke all on %I from anon', t);
    end loop;
  end if;
end $$;
