import test from 'node:test'
import assert from 'node:assert/strict'
import {dbTestArgs} from '../scripts/db-test.mjs'
const env={WERKSTATT_TEST_DB_CONFIRM:'ISOLATED_TEST_ONLY',PGDATABASE:'werkstatt_test',PGHOST:'localhost',PGUSER:'postgres'}
test('SQL-Test verlangt ausdrückliche Bestätigung',()=>assert.throws(()=>dbTestArgs({...env,WERKSTATT_TEST_DB_CONFIRM:''})))
test('SQL-Test verlangt Verbindungsparameter',()=>assert.throws(()=>dbTestArgs({...env,PGHOST:''})))
test('SQL-Test verweigert Produktionsnamen und Verbindungsstrings',()=>{for(const PGDATABASE of ['postgres','production','postgresql://test','contest'])assert.throws(()=>dbTestArgs({...env,PGDATABASE}))})
test('SQL-Test nutzt fail-fast und keine Passwortabfrage',()=>{const a=dbTestArgs(env);assert.ok(a.includes('ON_ERROR_STOP=1'));assert.ok(a.includes('-w'));assert.ok(a.at(-1).endsWith('test_048.sql'))})
