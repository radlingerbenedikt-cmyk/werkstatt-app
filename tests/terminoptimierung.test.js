import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freieTermine} from '../src/lib/terminoptimierung.js'
const base={beginn:480,ende:600,dauer:30,puffer:15,raster:15,buehnen:[{id:'a',name:'A'},{id:'b',name:'B'}]}
test('Bühnen und Puffer',()=>{const r=freieTermine({...base,belegt:[{buehne_id:'a',start:510,ende:540}]});assert.equal(r.find(x=>x.buehne_id==='a').start,555);assert.equal(r[0].buehne_id,'b')})
test('Unzugeordnete Anfragen blockieren alle Bühnen',()=>{assert.equal(freieTermine({...base,belegt:[{start:480,ende:600}]}).length,0)})
test('Vergangenheit und ungültige Dauer',()=>{assert.equal(freieTermine({...base,fruehestens:541})[0].start,555);assert.deepEqual(freieTermine({...base,dauer:0}),[])})
