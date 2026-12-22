-- =====================================================================
--  074: Schutz vor Überschreiben für alle Tabellen
--   1. Die Bremse aus 065 (höchstens 500 Änderungen je Befehl) galt nur für fünf Tabellen.
--      Jetzt gilt sie für jede Tabelle, auch für künftige.
--   2. Bestellpositionen, Hebebühnen, buchbare Leistungen und Betriebsruhe stehen im Änderungsprotokoll:
--      Alte Werte lassen sich nachlesen und zurückholen.
--  Benötigt 073. Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.nur_mitarbeiter_absichern() returns int
language plpgsql set search_path = public, pg_temp as $$
declare t record; n int := 0;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return 0; end if;
  for t in select c.relname from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'mitarbeiter_zugang'
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    execute format('drop policy if exists nur_mitarbeiter on public.%I', t.relname);
    execute format('create policy nur_mitarbeiter on public.%I as restrictive for all to authenticated '
                   'using ((select public.ist_mitarbeiter())) with check ((select public.ist_mitarbeiter()))', t.relname);
    execute format('drop trigger if exists massenloeschung on public.%I', t.relname);
    execute format('create trigger massenloeschung after delete on public.%I referencing old table as alt for each statement execute function trg_massenschutz(100)', t.relname);
    execute format('drop trigger if exists massenaenderung on public.%I', t.relname);
    execute format('create trigger massenaenderung after update on public.%I referencing old table as alt for each statement execute function trg_massenschutz(500)', t.relname);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function werkstatt_intern.nur_mitarbeiter_absichern() from public;

do $$
declare t text;
begin
  foreach t in array array['bestellposition', 'hebebuehne', 'termin_leistung', 'betriebsruhe'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
end $$;
