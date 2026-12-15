import test from 'node:test'
import assert from 'node:assert/strict'
import {module,technikEintrag,aktuelleTechnik,technikQualitaet} from '../src/lib/technikarchiv.js'
const basis={titel:' Bauteil ',inhalt:'Dokumentierte Angabe',quelle:'Handbuch, Stand 1',minuten:''}
for(const [art] of module)test('Technikarchiv '+art,()=>{assert.equal(technikEintrag({...basis,art}).p_titel,'Bauteil');assert.throws(()=>technikEintrag({...basis,art,quelle:' '}))})
test('Arbeitszeit nur ganzzahlig und nur in Zeitmodul',()=>{assert.equal(technikEintrag({...basis,art:'arbeitszeit',minuten:'45'}).p_minuten,45);for(const minuten of ['0','-1','1.5','1e2'])assert.throws(()=>technikEintrag({...basis,art:'arbeitszeit',minuten}));assert.throws(()=>technikEintrag({...basis,art:'wissen',minuten:'45'}))})
test('Historie und Qualitätsstatus',()=>{const r=[{...basis,art:'wissen',id:2},{...basis,art:'wissen',id:1},{...basis,art:'arbeitszeit',id:3,minuten:null}];assert.deepEqual(aktuelleTechnik(r).map(a=>a.id),[2,3]);assert.equal(technikQualitaet(r)[1].pruefstatus,'Zeit fehlt');assert.equal(technikQualitaet(r)[0].pruefstatus,'Manuelle Quellenprüfung erforderlich')})
