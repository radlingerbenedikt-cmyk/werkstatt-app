import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefeRechnung } from '../src/lib/rechnungspruefung.js'
const p=(artikel_id,menge,ek_netto)=>({artikel_id,menge,ek_netto})
test('Preis und Mengen getrennt',()=>{const [r]=pruefeRechnung([p('a',4,10)],[p('a',3,12)]);assert.equal(r.preisabweichung,6);assert.equal(r.mengenabweichung,-1)})
test('Mehrfachpositionen und fehlende Artikel',()=>{const r=pruefeRechnung([p('a',2,10),p('a',2,10),p('b',1,5)],[p('a',4,10),p('c',1,3)]);assert.equal(r[0].auffaellig,false);assert.equal(r[1].mengenabweichung,-1);assert.equal(r[2].preisabweichung,null)})
test('Fehlender Preis nicht als null Euro',()=>assert.throws(()=>pruefeRechnung([p('a',1,null)],[])))
