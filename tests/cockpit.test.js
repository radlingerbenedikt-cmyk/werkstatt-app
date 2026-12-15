import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zielstand } from '../src/lib/cockpit.js'
test('fehlende Ziele und Werte', () => { for (const z of [null, '', 0, -1, 'x']) assert.equal(zielstand(20,z),null); assert.equal(zielstand(null,20),null) })
test('Zielstand und Begrenzung', () => { assert.deepEqual(zielstand('50','100'),{prozent:50,balken:50,erreicht:false}); assert.deepEqual(zielstand(120,100),{prozent:120,balken:100,erreicht:true}); assert.deepEqual(zielstand(-20,100),{prozent:-20,balken:0,erreicht:false}) })
