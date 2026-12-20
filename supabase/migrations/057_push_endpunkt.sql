-- =====================================================================
--  057: Push-Abos nur mit HTTPS-Endpunkt
--  Die Edge Function push-senden ruft jeden eingetragenen Endpunkt auf.
--  Zusätzlich zur Prüfung dort (nur bekannte Push-Dienste) lässt die
--  Datenbank keine neuen Einträge ohne https:// mehr zu.
--  NOT VALID: vorhandene Einträge bleiben unangetastet (die Function
--  deaktiviert unzulässige beim nächsten Versand). Mehrfach ausführbar.
-- =====================================================================
alter table push_abo drop constraint if exists push_abo_endpoint_https;
alter table push_abo add constraint push_abo_endpoint_https
  check (endpoint ~ '^https://[^/@:]+(:443)?/' and length(endpoint) <= 1000) not valid;
