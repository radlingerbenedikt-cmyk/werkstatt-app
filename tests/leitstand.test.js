import test from 'node:test'
import assert from 'node:assert/strict'
import { leitstand } from '../src/lib/leitstand.js'
const jetzt=new Date('2026-12-03T10:00:00Z')
test('Restaufwand, überzogene Termine und abholbereit getrennt',()=>{
 const k=leitstand([{id:'a',status:'in_arbeit',termin:'2026-12-03T08:00:00Z',dauer_min:60},{id:'b',status:'fertig',dauer_min:90},{id:'c',status:'angenommen',dauer_min:30}], [{auftrag_id:'a',minuten:75,laeuft_seit:'2026-12-03T09:00:00Z'}],jetzt)
 assert.equal(k.rest,30);assert.equal(k.offen,2);assert.equal(k.fertig,1);assert.equal(k.ueber,1);assert.equal(k.liste[0].laeuft,true);assert.equal(k.heute,1)
})
test('Berlin-Tagesgrenze und fehlende Zeitbuchung',()=>{
 const k=leitstand([{id:'a',status:'angenommen',termin:'2026-12-02T23:30:00Z',dauer_min:45}],[],jetzt)
 assert.equal(k.heute,1);assert.equal(k.rest,45);assert.equal(k.liste[0].laeuft,false)
})
