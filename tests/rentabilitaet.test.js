import test from 'node:test'
import assert from 'node:assert/strict'
import { rentabilitaet } from '../src/lib/rentabilitaet.js'
const r={kunde_id:'k',fahrzeug_id:'f',auftrag_id:'a',erloes_netto:'200',rohertrag:'150',ist_minuten:'120',positionen_ohne_ek:0}
test('gewichtete Stundenrate und stabile Fahrzeug-ID',()=>{const g=rentabilitaet([r,{...r,auftrag_id:'b',ist_minuten:60,rohertrag:60}], 'fahrzeug')[0];assert.equal(g.stundenertrag,70);assert.equal(g.n,2)})
test('fehlende Kosten und doppelte Auftragszeit verhindern Rang',()=>{assert.equal(rentabilitaet([r,{...r}])[0].stundenertrag,null);assert.equal(rentabilitaet([{...r,positionen_ohne_ek:1}])[0].stundenertrag,null);assert.equal(rentabilitaet([{...r,ist_minuten:0}])[0].stundenertrag,null)})
