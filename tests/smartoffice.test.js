import test from 'node:test';import assert from 'node:assert/strict';import {klassifizieren,dubletten,fristStatus,cent,jahreskosten,csvOffice} from '../src/lib/smartoffice.js'
test('Klassifizierung priorisiert Mahnung',()=>assert.equal(klassifizieren({betreff:'Mahnung Rechnung'}),'Mahnung'))
test('unbekannt bleibt sonstiges',()=>assert.equal(klassifizieren({dateiname:'scan.pdf'}),'Sonstiges'))
test('Dubletten nur mit Hash',()=>assert.equal(dubletten([{sha256:'a'},{sha256:'a'},{},{}]).length,2))
test('Frist heute und überfällig',()=>{assert.equal(fristStatus('2026-12-04','2026-12-04'),'Heute fällig');assert.equal(fristStatus('2026-12-03','2026-12-04'),'Überfällig')})
test('Cent exakt',()=>{assert.equal(cent('19,99'),1999);assert.equal(cent('1.234,56 €'),123456);assert.equal(cent('0'),0);assert.throws(()=>cent(''));assert.throws(()=>cent('1,234'));assert.throws(()=>cent('1.234'));assert.throws(()=>cent('-1'))})
test('Jahreskosten',()=>assert.equal(jahreskosten([{art:'ausgabe',status:'offen',betrag_cent:100,intervall:'monatlich'},{art:'ausgabe',status:'offen',betrag_cent:200,intervall:'quartalsweise'}]),2000))
test('CSV schützt Formelanfang',()=>assert.ok(csvOffice([{titel:'=1+1'}]).includes("'=1+1")))
