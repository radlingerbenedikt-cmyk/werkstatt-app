#!/bin/sh
# Echte App mit Platzhalter-Adresse bauen; der Testserver setzt beim Ausliefern die lokale ein.
set -eu
VITE_SUPABASE_URL=https://praxis-nachbau.supabase.co VITE_SUPABASE_ANON_KEY=sb_publishable_praxis_nachbau_not_real ./node_modules/.bin/vite build --outDir dist-praxis
# Die Demo-Datenbank gehört nicht in die echte App
if ls dist-praxis/assets | grep -qE 'pglite|pgrest|initdb'; then echo 'Demo-Dateien in der echten App gefunden' >&2; exit 1; fi
