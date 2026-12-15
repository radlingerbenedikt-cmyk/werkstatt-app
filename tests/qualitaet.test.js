import test from 'node:test';import assert from 'node:assert/strict';import {qualitaetsliste,qualitaetszahlen,qualitaetsarten,prueffragen} from '../src/lib/qualitaet.js';
const today='2026-12-04';const rows=[{id:1,art:'audit',status:'offen',frist:today},{id:2,art:'reklamation',status:'offen',frist:null},{id:3,art:'datenschutz',status:'erledigt',frist:'2026-01-01'},{id:4,art:'zahlung',status:'offen',frist:today},{id:5,art:'qualitaet',status:'offen',frist:'2027-01-01'}];
test('nur Qualitätsarten',()=>assert.equal(qualitaetsliste(rows,today).length,4));
test('heute fällig',()=>assert.equal(qualitaetsliste(rows,today)[0].id,1));
test('erledigte nicht fällig',()=>assert.equal(qualitaetsliste(rows,today).find(r=>r.id===3).faellig,false));
test('fehlende Frist',()=>assert.equal(qualitaetsliste(rows,today).find(r=>r.id===2).ohneFrist,true));
test('Kennzahlen',()=>assert.deepEqual(qualitaetszahlen(rows,today),{gesamt:4,offen:3,faellig:1,ohneFrist:1,erledigt:1}));
test('leere Liste',()=>assert.equal(qualitaetszahlen([],today).gesamt,0));
test('Erfassungshilfe je Art',()=>assert.deepEqual(Object.keys(qualitaetsarten),Object.keys(prueffragen)));
