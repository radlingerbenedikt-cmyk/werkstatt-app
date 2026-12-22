-- =====================================================================
--  080: Was der Kunde gesagt hat, kann nur vom Kunden kommen
--   1. Freigaben: Angemeldete dürfen anfragen und zurückziehen. Zusagen oder ablehnen geht nur über den Link des Kunden.
--      Vorher konnte ein Mitarbeiterkonto eine Zusage unter dem Namen des Kunden eintragen.
--   2. Chat: Angemeldete können keine Nachricht im Namen des Kunden anlegen.
--   3. Online-Termine: Unsinnige Öffnungszeiten, Vorlauf- und Buchungszeiträume werden abgewiesen. Sie legten die Terminseite lahm.
--  Benötigt 079. Mehrfach ausführbar.
-- =====================================================================
-- Absichtlich ohne „security definer“: current_user zeigt, ob direkt über die Schnittstelle geschrieben wird
-- oder über eine der geprüften Funktionen (freigabe_entscheiden, portal_schreiben, check_speichern …).
create or replace function werkstatt_intern.trg_echtheit() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'nachricht' then
    if new.von = 'kunde' and (tg_op = 'INSERT' or old.von <> 'kunde') then raise exception 'Nachrichten des Kunden kommen nur über seinen Link.'; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'offen' or new.entschieden_am is not null or new.entschieden_von is not null or new.position_id is not null then
      raise exception 'Freigeben kann nur der Kunde über seinen Link.';
    end if;
    new.erstellt_am := now();
  elsif new.status not in ('offen', 'zurueckgezogen') or new.entschieden_am is distinct from old.entschieden_am or new.entschieden_von is distinct from old.entschieden_von
     or new.position_id is distinct from old.position_id or new.erstellt_am is distinct from old.erstellt_am or new.erstellt_von is distinct from old.erstellt_von then
    raise exception 'Freigeben oder ablehnen kann nur der Kunde über seinen Link.';
  end if;
  return new;
end $$;
drop trigger if exists ab_echtheit on freigabe;
create trigger ab_echtheit before insert or update on freigabe for each row execute function werkstatt_intern.trg_echtheit();
drop trigger if exists ab_echtheit on nachricht;
create trigger ab_echtheit before insert or update on nachricht for each row execute function werkstatt_intern.trg_echtheit();

create or replace function werkstatt_intern.trg_terminzeiten() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare k text; v jsonb; uhr constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if new.termin_tage is null or new.termin_tage not between 1 and 730 then raise exception 'Online-Termine: „Wie weit im Voraus“ muss zwischen 1 und 730 Tagen liegen.'; end if;
  if new.termin_vorlauf_std is null or new.termin_vorlauf_std not between 0 and 2160 then raise exception 'Online-Termine: Der Vorlauf muss zwischen 0 und 2160 Stunden liegen.'; end if;
  if jsonb_typeof(new.termin_zeiten) is distinct from 'object' then raise exception 'Online-Termine: Die Öffnungszeiten sind ungültig.'; end if;
  for k, v in select * from jsonb_each(new.termin_zeiten) loop
    if k !~ '^[1-7]$' or jsonb_typeof(v) <> 'array' or coalesce(v ->> 0, '') !~ uhr or coalesce(v ->> 1, '') !~ uhr or jsonb_array_length(v) <> 2 or v ->> 0 >= v ->> 1 then
      raise exception 'Online-Termine: Bitte für jeden offenen Tag Beginn und Ende eintragen, das Ende nach dem Beginn.';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists terminzeiten on firma;
create trigger terminzeiten before update of termin_tage, termin_vorlauf_std, termin_zeiten on firma for each row
  when (new.termin_tage is distinct from old.termin_tage or new.termin_vorlauf_std is distinct from old.termin_vorlauf_std or new.termin_zeiten is distinct from old.termin_zeiten)
  execute function werkstatt_intern.trg_terminzeiten();
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
