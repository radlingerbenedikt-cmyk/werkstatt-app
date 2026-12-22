-- =====================================================================
--  050: API-Schutz nachziehen
--  Supabase gibt neuen Funktionen, Tabellen und Views in public standardmäßig
--  Rechte für anon (jeder mit dem öffentlichen Schlüssel). Migration 017 hat das
--  einmalig bereinigt, spätere Migrationen haben aber u. a. bonus_buchen,
--  office_erfassen, planung_speichern, uebergabe_erfassen und die View
--  v_lagercontrolling wieder für anon geöffnet.
--
--  Diese Migration
--   1. entzieht anon alle Funktionen außer der festen Liste öffentlicher RPCs
--      (Kundenportal, Online-Freigabe, Online-Terminbuchung; alle per Token/Captcha),
--   2. entzieht anon alle Tabellen, Views und Sequenzen in public,
--   3. ändert die Standardrechte, damit künftige Objekte gar nicht erst für anon offen sind.
--  In PGlite (Demo) ohne Supabase-Rollen bleibt sie wirkungslos. Mehrfach ausführbar.
-- =====================================================================
do $$
declare
  f record;
  t record;
  oeffentlich constant text[] := array[
    'freigabe_lesen', 'freigabe_entscheiden', 'freigabe_frage',
    'portal_lesen', 'portal_rechnung', 'portal_erinnerungen', 'portal_nachrichten', 'portal_schreiben',
    'portal_servicehistorie', 'portal_termine', 'portal_termin_buchen', 'portal_freigaben_historie',
    'portal_fotos', 'portal_uebergaben', 'portal_reifenhotel', 'portal_zahlungsdaten', 'portal_bonus',
    'termin_angebot', 'termin_slots', 'aktion_slots', 'termin_buchen', 'feiertag_by', 'datenschutz_angaben', 'impressum_angaben', 'freigabe_vertrag_lesen', 'freigabe_beauftragen', 'widerruf_erklaeren'];
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then return; end if;

  for f in select p.oid::regprocedure as signatur, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    if f.proname = any (oeffentlich) then
      execute format('grant execute on function %s to anon', f.signatur);
    else
      execute format('revoke execute on function %s from public, anon', f.signatur);
    end if;
  end loop;

  for t in select c.oid::regclass as name from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
  loop
    execute format('revoke all on %s from anon', t.name);
  end loop;

  alter default privileges in schema public revoke all on tables from anon;
  alter default privileges in schema public revoke all on sequences from anon;
  alter default privileges in schema public revoke execute on functions from anon;
  -- EXECUTE für PUBLIC ist ein globales Standardrecht von PostgreSQL und lässt sich
  -- nur global (ohne "in schema") entziehen.
  alter default privileges revoke execute on functions from public;
end $$;
