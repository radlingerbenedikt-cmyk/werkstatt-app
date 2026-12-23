-- =====================================================================
--  092: Halterwechsel
--   1. Die FIN muss nur noch unter den aktiven Fahrzeugen einmalig sein. Bisher ließ sich ein Auto beim neuen Halter gar nicht mit FIN
--      anlegen, und der Check-in scheiterte erst nach der Unterschrift. Der Eintrag beim Vorbesitzer wird stillgelegt und behält seine
--      Historie; der neue Halter bekommt einen eigenen Eintrag und sieht nichts vom Vorbesitzer.
--   2. HU-Prüfung und Nachricht müssen zum Fahrzeug und Kunden ihres Auftrags passen.
--   3. Reifeneinlagerung: Das Fahrzeug gehört zum Kunden.
--  Geprüft wird nur, was sich ändert. Benötigt 091. Mehrfach ausführbar.
-- =====================================================================
drop index if exists fahrzeug_fin_uidx;
create unique index fahrzeug_fin_uidx on fahrzeug (fin) where fin is not null and aktiv;

create or replace function werkstatt_intern.trg_fin_frei() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare b record;
begin
  if current_user not in ('authenticated', 'anon') or new.fin is null or not new.aktiv then return new; end if;
  if tg_op = 'UPDATE' and new.fin is not distinct from old.fin and old.aktiv then return new; end if;
  select k.kundennr, k.anzeigename, f.kennzeichen into b from fahrzeug f join kunde k on k.id = f.kunde_id where f.fin = new.fin and f.aktiv and f.id <> new.id limit 1;
  if found then
    raise exception 'Das Auto mit der FIN % ist schon bei % % hinterlegt (%). Hat es den Halter gewechselt, dort zuerst „Aktiv“ ausschalten.', new.fin, b.kundennr, b.anzeigename, coalesce(b.kennzeichen, 'ohne Kennzeichen');
  end if;
  return new;
end $$;
drop trigger if exists ac_fin_frei on fahrzeug;
create trigger ac_fin_frei before insert or update on fahrzeug for each row execute function werkstatt_intern.trg_fin_frei();

create or replace function werkstatt_intern.trg_passt_zum_auftrag() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  n jsonb := to_jsonb(new); v jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  a record; wagen uuid := (n ->> 'fahrzeug_id')::uuid; kd uuid := (n ->> 'kunde_id')::uuid;
begin
  if current_user not in ('authenticated', 'anon') or n ->> 'auftrag_id' is null then return new; end if;
  if tg_op = 'UPDATE' and (n -> 'auftrag_id', n -> 'kunde_id', n -> 'fahrzeug_id') is not distinct from (v -> 'auftrag_id', v -> 'kunde_id', v -> 'fahrzeug_id') then return new; end if;
  select kunde_id, fahrzeug_id into a from auftrag where id = (n ->> 'auftrag_id')::uuid;
  if not found then return new; end if;                                                        -- meldet der Fremdschlüssel
  if wagen is not null and a.fahrzeug_id is not null then
    if wagen <> a.fahrzeug_id then raise exception 'Das Fahrzeug passt nicht zum Auftrag. Bitte die Zuordnung prüfen.'; end if;
  elsif kd is not null and kd <> a.kunde_id then
    raise exception 'Der Kunde passt nicht zum Auftrag. Bitte die Zuordnung prüfen.';
  end if;
  return new;
end $$;
do $$ declare t text;
begin
  foreach t in array array['hu_pruefung', 'nachricht'] loop
    execute format('drop trigger if exists ac_passt_zum_auftrag on %I', t);
    execute format('create trigger ac_passt_zum_auftrag before insert or update on %I for each row execute function werkstatt_intern.trg_passt_zum_auftrag()', t);
  end loop;
end $$;

drop trigger if exists ac_zuordnung on reifeneinlagerung;
create trigger ac_zuordnung before insert or update on reifeneinlagerung for each row execute function werkstatt_intern.trg_zuordnung();

revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
