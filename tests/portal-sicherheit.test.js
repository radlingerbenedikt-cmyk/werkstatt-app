import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const sql=readFileSync(new URL('../supabase/migrations/039_portal_sicherheit.sql',import.meta.url),'utf8')
test('Portal-Rechnung: statische Feldliste statt vollständiger Positionen',()=>{assert.match(sql,/jsonb_build_object\('pos',p.pos/);assert.doesNotMatch(sql,/ek_netto|to_jsonb\(p\)|'portal_token'/);assert.match(sql,/jsonb_each\(r.kunde_snapshot\) where key in/)})
test('Portal: aktive Kunden und Rechnungszuordnung in SQL',()=>{assert.match(sql,/k.aktiv and k.portal_token=p_token and r.id=p_rechnung/);assert.match(sql,/where aktiv and portal_token=p_token and p_ok is not null/);assert.match(sql,/revoke all on function/)})
test('Portal: Migration registriert und Referrer deaktiviert',()=>{assert.match(readFileSync(new URL('../src/demo/pgrest.js',import.meta.url),'utf8'),/migration038, migration039(?:, migration[0-9]+)*\]/);assert.match(readFileSync(new URL('../index.html',import.meta.url),'utf8'),/name="referrer" content="no-referrer"/)})
