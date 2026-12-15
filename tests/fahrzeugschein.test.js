import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pruefeSchein} from '../src/lib/fahrzeugschein.js'
test('ungültige Kennungen und Kalenderdaten nicht übernehmen',()=>{const r=pruefeSchein({fin:'ABC',hsn:1234,tsn:'ABCD',erstzulassung:'2026-02-30',plz:'123'});assert.deepEqual(r.felder,{});assert.equal(r.warnungen.length,5)})
test('führende Nullen und gültige FIN erhalten',()=>{const r=pruefeSchein({hsn:'0005',tsn:'abc',fin:'wba12345678901234',erstzulassung:'2024-02-29'});assert.equal(r.felder.hsn,'0005');assert.equal(r.felder.tsn,'ABC');assert.equal(r.felder.fin,'WBA12345678901234')})
test('widersprüchliche Treffer nicht automatisch auswählen',()=>{const r=pruefeSchein({fin:'WBA12345678901234',kennzeichen:'RO-AB 1'},[{id:1,fin:'WBA12345678901234'},{id:2,kennzeichen:'RO AB 1'}]);assert.equal(r.treffer.length,2);assert.equal(r.warnungen.length,1)})
