import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ibanGueltig,zahlungsdaten,offeneSumme} from '../src/lib/portalzahlung.js'
test('IBAN Prüfsumme und deutsche Länge',()=>{assert.equal(ibanGueltig('DE89 3704 0044 0532 0130 00'),true);assert.equal(ibanGueltig('DE88 3704 0044 0532 0130 00'),false);assert.equal(ibanGueltig('DE89'),false)})
test('nur gültige positive Restbeträge',()=>{const r={name:'Werkstatt',iban:'DE89370400440532013000',rechnungsnr:'RE-1',offen:'42.50'};assert.equal(zahlungsdaten(r).betrag,42.5);for(const offen of [0,-1,null,Infinity,'abc']) assert.equal(zahlungsdaten({...r,offen}),null)})
test('offene Summe in Cent',()=>assert.equal(offeneSumme([{offen:.1},{offen:.2},{offen:-2},{offen:'abc'}]),.3))
