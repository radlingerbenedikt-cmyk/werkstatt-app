-- =====================================================================
--  083: Schnell bleiben, auch mit vielen Daten; Arbeitszeiten nicht in der Zukunft
--   1. Jede Verknüpfung zwischen Tabellen bekommt einen Index. Ohne ihn durchsucht die Datenbank bei jedem Aufruf
--      (auch der öffentlichen Seiten) und bei jeder Prüfung aus 081/082 die ganze Tabelle.
--   2. Beginn und Ende einer Arbeitszeit und der Zeitpunkt eines Fotos liegen nie in der Zukunft (Uhr des Geräts geht vor).
--  Benötigt 082. Mehrfach ausführbar.
-- =====================================================================
do $$
declare x record;
begin
  for x in
    select c.conrelid::regclass as tab, cl.relname as t, a.attname as s
      from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and cl.relkind = 'r' and cl.relnamespace in ('public'::regnamespace, 'werkstatt_intern'::regnamespace)
       and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1] and i.indpred is null)
  loop
    execute format('create index if not exists %I on %s (%I)', left('fk_' || x.t || '_' || x.s, 60), x.tab, x.s);
  end loop;
end $$;

create or replace function werkstatt_intern.trg_zeit_nachweis() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'auftrag_zeit' then
    if new.start > now() then new.start := now(); end if;
    if new.ende > now() then new.ende := least(new.ende, greatest(now(), new.start + interval '1 minute')); end if;   -- zeit_stopp zählt mindestens eine Minute
  elsif new.erstellt_am > now() then new.erstellt_am := now();
  end if;
  return new;
end $$;
drop trigger if exists ac_zeit_nachweis on auftrag_zeit;
create trigger ac_zeit_nachweis before insert or update on auftrag_zeit for each row execute function werkstatt_intern.trg_zeit_nachweis();
drop trigger if exists ac_zeit_nachweis on auftrag_foto;
create trigger ac_zeit_nachweis before insert or update on auftrag_foto for each row execute function werkstatt_intern.trg_zeit_nachweis();
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
