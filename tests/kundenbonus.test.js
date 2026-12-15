import test from 'node:test'
import assert from 'node:assert/strict'
import {bonusEingabe} from '../src/lib/kundenbonus.js'
test('Bonus: Vergabe und Einlösung',()=>{assert.deepEqual(bonusEingabe('10',' Besuch ',0),{punkte:10,grund:'Besuch'});assert.ok(bonusEingabe(-10,'Einlösung',10))})
test('Bonus: kein negativer Saldo',()=>{assert.equal(bonusEingabe(-11,'Einlösung',10),null);assert.equal(bonusEingabe(1,'Grund',undefined),null)})
test('Bonus: Eingabegrenzen',()=>{for(const n of [0,1.5,Infinity,100001])assert.equal(bonusEingabe(n,'Grund',0),null);assert.equal(bonusEingabe(1,' ',0),null);assert.equal(bonusEingabe(1,'x'.repeat(201),0),null)})
