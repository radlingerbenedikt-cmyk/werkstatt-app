import test from 'node:test'
import assert from 'node:assert/strict'
import {kalkulation,navigation,diagnoseCheck,nachfrage,kundenentwurf,wissenssuche,analyse} from '../src/lib/assistenzpro.js'
test('Kalkulation netto brutto und Puffer',()=>assert.deepEqual(kalkulation({minuten:60,satz:120,material:100,aufschlag:30,puffer:10}),{arbeit:120,teile:130,netto:250,brutto:297.5,oberBrutto:327.25}))
test('Leere und negative Werte ablehnen',()=>assert.throws(()=>kalkulation({minuten:'',satz:120,material:0,aufschlag:0,puffer:0})))
test('Navigation nur feste Befehle',()=>{assert.equal(navigation('Öffne Kunden'),'/kunden');assert.equal(navigation('lösche Kunden'),null)})
test('Diagnose fehlende Angaben',()=>assert.equal(diagnoseCheck({}).length,4))
test('Nachfrage benötigt vollständige Monate',()=>{assert.equal(nachfrage([1,'',3]),null);assert.deepEqual(nachfrage([10,20,30]),{mittel:20,minimum:10,maximum:30})})
test('Kundenentwurf ohne erfundene Preise',()=>{assert.match(kundenentwurf('freigabe'),/vor Ausführung/);assert.equal(kundenentwurf('unbekannt'),'')})
test('Wissenssuche berücksichtigt Quelle',()=>assert.equal(wissenssuche([{titel:'Öl',quelle:'Handbuch'}],'HANDBUCH').length,1))
test('Unternehmensanalyse unterdrückt unvollständige Daten',()=>assert.match(analyse({rate:100,zielrate:90,fehlend:1}),/Keine belastbare/))
