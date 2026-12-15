import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rechnungsDaten} from '../src/lib/rechnungsdaten.js'
import {xrechnungXml} from '../src/lib/xrechnung.js'
import {zahlungsdaten,offeneSumme} from '../src/lib/portalzahlung.js'
const firma={name:'Test & Co',strasse:'Test 1',plz:'83093',ort:'Bad Endorf',steuernummer:'123',telefon:'123',email:'test@example.org',iban:'DE89370400440532013000'}
const kunde={vorname:'Max',nachname:'Test',strasse:'Test 2',plz:'83093',ort:'Bad Endorf',email:'kunde@example.org'}
const r={status:'festgeschrieben',typ:'rechnung',rechnungsnr:'RE-1',rechnungsdatum:'2026-12-04',leistungsdatum:'2026-12-04',firma_snapshot:firma,kunde_snapshot:kunde,fahrzeug_snapshot:null,summe_netto:100,summe_ust:19,summe_brutto:119,ust_aufschluesselung:[{ust_satz:19,netto:100,ust:19}]}
const pos=[{pos:1,menge:1,einzelpreis_netto:100,ust_satz:19,betrag_netto:100,bezeichnung:'Öl & Filter',einheit:'Stk'}]
test('Festschreibung bleibt unabhängig von geänderten Stammdaten',()=>{const d=rechnungsDaten(r,pos,{firma:{name:'Neu'},kunde:{nachname:'Neu'},fahrzeug:{kennzeichen:'NEU'}});assert.equal(d.F.name,firma.name);assert.equal(d.K.nachname,kunde.nachname);assert.equal(d.FZ,null);assert.equal(d.brutto,119)})
test('Fehlende historische Snapshots werden nicht durch aktuelle Stammdaten ersetzt',()=>{const d=rechnungsDaten({...r,firma_snapshot:null,kunde_snapshot:null},pos,{firma,kunde});assert.deepEqual(d.F,{});assert.deepEqual(d.K,{});assert.throws(()=>xrechnungXml(d),/fehlen/)})
test('Rechnungsdaten und XML verwenden dieselbe festgeschriebene Summe',()=>{const xml=xrechnungXml(rechnungsDaten(r,pos));assert.match(xml,/<ram:GrandTotalAmount>119\.00<\/ram:GrandTotalAmount>/);assert.match(xml,/Öl &amp; Filter/);assert.match(xml,/Test &amp; Co/)})
test('Entwurf mit Rabatt und zwei Steuersätzen',()=>{const d=rechnungsDaten({status:'entwurf'},[{...pos[0],betrag_netto:null,rabatt_prozent:10},{...pos[0],pos:2,einzelpreis_netto:50,betrag_netto:null,ust_satz:7}],{firma,kunde});assert.equal(d.netto,140);assert.equal(d.ust,20.6);assert.equal(d.brutto,160.6)})
test('Teilzahlung und Portalrestbetrag stimmen überein',()=>{const d=rechnungsDaten(r,pos);const offen=d.brutto-50;const row={name:d.F.name,iban:d.F.iban,rechnungsnr:d.nr,offen};assert.equal(zahlungsdaten(row).betrag,69);assert.equal(offeneSumme([row]),69)})
