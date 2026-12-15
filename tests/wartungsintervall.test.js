import test from 'node:test'
import assert from 'node:assert/strict'
import {naechsteWartung,wartungsstatus} from '../src/lib/wartungsintervall.js'
test('Monatsende und Kilometerintervall',()=>assert.deepEqual(naechsteWartung('2024-01-31','10000','1','15000'),{p_faellig_am:'2024-02-29',p_faellig_km:25000}))
test('Ungültige Basis und fehlendes Intervall',()=>{assert.throws(()=>naechsteWartung('2024-02-31','','1',''));assert.throws(()=>naechsteWartung('','','',''));assert.throws(()=>naechsteWartung('','','','100'))})
test('Fälligkeit nach erster Grenze und unbekannte Kilometer',()=>{const r={faellig_am:'2026-12-20',faellig_km:20000};assert.equal(wartungsstatus(r,'2026-12-04',21000,'2026-12-01'),'Fällig');assert.equal(wartungsstatus(r,'2026-12-04',null,null),'Bald fällig');assert.equal(wartungsstatus({...r,faellig_am:null},'2026-12-04',null,null),'Kilometerstand fehlt')})
