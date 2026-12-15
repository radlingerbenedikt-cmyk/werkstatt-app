import test from 'node:test'
import assert from 'node:assert/strict'
import {freigabeStatus} from '../src/lib/portalfreigaben.js'
test('offene Anfrage und Ablauf',()=>{assert.equal(freigabeStatus({status:'offen',gueltig_bis:'2026-12-05'},Date.parse('2026-12-04')),'Offen');assert.equal(freigabeStatus({status:'offen',gueltig_bis:'2026-12-05'},Date.parse('2026-12-06')),'Abgelaufen')})
test('Entscheidung bleibt nach Ablauf sichtbar',()=>assert.equal(freigabeStatus({status:'freigegeben',gueltig_bis:'2020-01-01'}),'Freigegeben'))
test('Ablehnung und Rückzug getrennt',()=>{assert.equal(freigabeStatus({status:'abgelehnt'}),'Abgelehnt');assert.equal(freigabeStatus({status:'zurueckgezogen'}),'Zurückgezogen')})
