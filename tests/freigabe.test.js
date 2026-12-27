import test from 'node:test'
import assert from 'node:assert/strict'
import { einrichtungsCheck } from '../src/lib/freigabe.js'
test('leere Konfiguration bleibt offen',()=>assert.equal(einrichtungsCheck().filter(x=>x.ok).length,0))
test('vollständige Beispielkonfiguration',()=>assert.ok(einrichtungsCheck({name:'Test',strasse:'Test 1',plz:'83093',ort:'Test',ust_id:'DE136695976',telefon:'123',stundensatz_netto:120,standard_ust:0,standard_zahlungsziel_tage:0}).every(x=>x.ok)))
test('ungültige Werte bleiben offen',()=>assert.equal(einrichtungsCheck({stundensatz_netto:-1,standard_ust:' ',standard_zahlungsziel_tage:Infinity}).filter(x=>x.ok).length,0))
