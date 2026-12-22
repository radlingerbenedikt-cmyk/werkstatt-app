-- =====================================================================
--  089: Der Server-Zugang kommt durch die Vorprüfung
--
--  Vor jeder API-Anfrage ruft PostgREST werkstatt_intern.zugang_pruefen()
--  auf (Migration 054), und zwar mit der Rolle des Aufrufers. Ausführen
--  durften sie nur anon und authenticated. Der Service-Schlüssel der Edge
--  Functions scheiterte deshalb mit „permission denied“: Nachtsicherung,
--  Postfach-Abruf, Kundenbestätigung und Push-Meldungen gingen nicht.
--
--  Die Prüfung selbst ließ service_role schon immer durch. Es fehlte nur
--  das Recht, sie aufzurufen. Andere interne Funktionen bleiben gesperrt.
--  Mehrfach ausführbar.
-- =====================================================================
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then return; end if;   -- Browser-Demo
  grant usage on schema werkstatt_intern to service_role;
  grant execute on function werkstatt_intern.zugang_pruefen() to service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
