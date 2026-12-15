import test from 'node:test'
import assert from 'node:assert/strict'
import { nummerPasst, vorschlaegeEingang, sichereZuordnungen } from '../src/lib/bankimport.js'
test('Rechnungsnummer nicht als Teil einer längeren Nummer',()=>{assert.equal(nummerPasst('RE-12345','RE-123'),false);assert.equal(nummerPasst('Zahlung RE-123 danke','RE-123'),true)})
test('Fremdwährung und Teilzahlung nicht sicher',()=>{const o=[{id:1,rechnungsnr:'RE-123',offen:100}];assert.deepEqual(vorschlaegeEingang({betrag:100,waehrung:'USD',verwendungszweck:'RE-123'},o),[]);assert.equal(vorschlaegeEingang({betrag:50,verwendungszweck:'RE-123'},o)[0].sicher,false)})
test('Konkurrierende Teilzahlung verhindert Sammelzuordnung',()=>{const o=[{id:1,rechnungsnr:'RE-123',offen:100}];const rows=[100,50].map((betrag,id)=>({id,betrag,vorschlaege:vorschlaegeEingang({betrag,verwendungszweck:'RE-123'},o)}));assert.equal(sichereZuordnungen(rows).sicher.length,0);assert.equal(sichereZuordnungen(rows.slice(0,1)).sicher.length,1)})
