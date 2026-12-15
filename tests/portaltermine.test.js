import test from 'node:test'
import assert from 'node:assert/strict'
import {portalTerminArgumente,terminStatus} from '../src/lib/portaltermine.js'
const s='2027-01-05T08:00:00Z'
test('Portal: Leistung oder Aktion eindeutig',()=>{for(const art of ['leistung','aktion']){const r=portalTerminArgumente('t','RO A 1',{art,id:'x'},s,' hi ',[s]);assert.equal(r.p_notiz,'hi');assert.equal(r.p_leistung,art==='leistung'?'x':null);assert.equal(r.p_aktion,art==='aktion'?'x':null)}})
test('Portal: fehlende Auswahl und veraltete Slots ablehnen',()=>{assert.throws(()=>portalTerminArgumente('t','RO A 1',{art:'leistung',id:'x'},s,'',[]));assert.throws(()=>portalTerminArgumente('t','',{art:'leistung',id:'x'},s,'',[s]))})
test('Portal: Status bleibt unverbindlich bis Bestätigung',()=>{assert.match(terminStatus('neu'),/ausstehend/);assert.equal(terminStatus('bestaetigt'),'Bestätigt');assert.equal(terminStatus('x'),'Status unbekannt')})
