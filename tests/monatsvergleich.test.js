import {test} from 'node:test'
import assert from 'node:assert/strict'
import {monatsvergleich} from '../src/lib/monatsvergleich.js'
const w=(monat,ohne_ek=0)=>({monat,rohertrag:900,ohne_ek})
test('Nur abgeschlossene Monate bewerten',()=>assert.deepEqual(monatsvergleich([w(1),w(2),w(3)],1000,2026,'2026-02-01').map(x=>x.abweichung),[-100,null,null]))
test('Fehlende EK und Ziele verhindern Vergleich',()=>{assert.equal(monatsvergleich([w(1,1)],1000,2025,'2026-02-01')[0].abweichung,null);assert.equal(monatsvergleich([w(1)],null,2025,'2026-02-01')[0].abweichung,null)})
test('Vergangenes und zukünftiges Jahr',()=>{assert.equal(monatsvergleich([w(12)],800,2025,'2026-01-01')[0].abweichung,100);assert.equal(monatsvergleich([w(1)],800,2027,'2026-01-01')[0].status,'Zukünftig')})
