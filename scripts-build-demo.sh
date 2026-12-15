#!/bin/sh
# Nur lokal installierte, im Lockfile fixierte Werkzeuge verwenden.
set -eu
./node_modules/.bin/vite build --mode demo --outDir dist-demo
node scripts/pack-demo-data.mjs
node scripts/demo-artifact-check.mjs
