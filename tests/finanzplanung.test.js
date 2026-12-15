import test from 'node:test'
import assert from 'node:assert/strict'
import {finanzplanung} from '../src/lib/finanzplanung.js'
const s={konto:20000,reserve:5000,ust:4000,vorsteuer:1000,gewinn:10000,steuersatz:30,vorauszahlung:1000,schuld:12000,zins:0,rate:1000,sondertilgung:500,monatsueberschuss:2000}
test('Reserven und freie Liquidität',()=>{const p=finanzplanung(s);assert.equal(p.frei,10000);assert.equal(p.monatlich,500);assert.equal(p.basis.monate,12);assert.equal(p.sonder.monate,8)})
test('Zinsen und unzureichende Rate',()=>{assert.ok(finanzplanung({...s,zins:6}).zinsersparnis>0);assert.equal(finanzplanung({...s,zins:12,rate:100}).basis.monate,null)})
test('Ungültige Werte und keine fiktiven Erstattungen',()=>{assert.equal(finanzplanung({...s,zins:''}),null);assert.equal(finanzplanung({...s,steuersatz:101}),null);assert.equal(finanzplanung({...s,vorsteuer:5000,gewinn:-100}).ust,0);assert.equal(finanzplanung({...s,gewinn:-100}).ertrag,0)})
