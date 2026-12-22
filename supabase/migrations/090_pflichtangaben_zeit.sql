-- =====================================================================
--  090: Pflichtangaben und deutsche Zeit
--
--  1. Eine festgeschriebene Rechnung lässt sich nicht mehr ergänzen. Fehlen
--     Name, Anschrift oder Steuernummer der Werkstatt, wird sie deshalb
--     abgelehnt (§ 14 UStG). Bisher prüfte das nur die App. Stornos bleiben
--     möglich: Sie heben eine schon vorhandene Rechnung auf.
--
--  2. Supabase rechnet in Weltzeit. Zwischen Mitternacht und 1 Uhr (im
--     Sommer 2 Uhr) galt dort noch der Vortag: falsches Rechnungsdatum, in
--     der Neujahrsnacht auch Datum und Nummer des alten Jahres. Die Datenbank
--     bekommt deutsche Zeit als Grundeinstellung (gilt für neue
--     Verbindungen). Festschreiben und Nummernvergabe sind zusätzlich fest
--     darauf eingestellt. Prüfsummen und die Nachtsicherung rechnen weiter in
--     Weltzeit: Dort stecken Uhrzeiten als Text in Prüfsummen und Dateinamen.
--  Mehrfach ausführbar.
-- =====================================================================

create or replace function werkstatt_intern.trg_rechnung_pflichtangaben() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare s jsonb := new.firma_snapshot; fehlt text;
begin
  if new.typ = 'storno' then return new; end if;
  fehlt := concat_ws(', ',
    case when coalesce(btrim(s ->> 'name'), '') = '' then 'Firmenname' end,
    case when coalesce(btrim(s ->> 'strasse'), '') = '' then 'Straße' end,
    case when coalesce(btrim(s ->> 'plz'), '') = '' or coalesce(btrim(s ->> 'ort'), '') = '' then 'PLZ und Ort' end,
    case when coalesce(btrim(s ->> 'steuernummer'), '') = '' and coalesce(btrim(s ->> 'ust_id'), '') = '' then 'Steuernummer oder USt-IdNr.' end);
  if fehlt <> '' then raise exception 'Noch nicht möglich. In den Einstellungen fehlt: %', fehlt; end if;
  return new;
end $$;
drop trigger if exists ac_pflichtangaben on rechnung;
create trigger ac_pflichtangaben before update on rechnung for each row
  when (old.status = 'entwurf' and new.status = 'festgeschrieben')
  execute function werkstatt_intern.trg_rechnung_pflichtangaben();

alter function public.rechnung_festschreiben(uuid) set timezone = 'Europe/Berlin';
alter function public.nummer_intern(text) set timezone = 'Europe/Berlin';
alter function public.sicherung_nacht(text, jsonb) set timezone = 'UTC';
alter function werkstatt_intern.sicherung_belege() set timezone = 'UTC';

do $$ begin
  execute format('alter database %I set timezone to %L', current_database(), 'Europe/Berlin');
exception when insufficient_privilege then
  raise notice 'Zeitzone der Datenbank ließ sich nicht umstellen. Rechnungsdatum und Nummern stimmen trotzdem.';
end $$;

revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
