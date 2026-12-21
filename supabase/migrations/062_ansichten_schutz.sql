-- =====================================================================
--  062: Auswertungen (Views) beachten den Mitarbeiter-Schutz
--  Views laufen sonst mit den Rechten des Eigentümers und umgehen die Regeln
--  der Tabellen (054). Bisher schützte hier nur die API-Vorprüfung.
--  Mehrfach ausführbar.
-- =====================================================================
do $$
declare v record;
begin
  for v in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'v' loop
    execute format('alter view public.%I set (security_invoker = true)', v.relname);
  end loop;
end $$;
