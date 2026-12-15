import test from 'node:test'
import assert from 'node:assert/strict'
import {planPayload} from '../src/lib/planungsarchiv.js'
test('Plan serialisiert und Titel bereinigt',()=>assert.deepEqual(planPayload('energie',' A ',{x:3}),{p_art:'energie',p_titel:'A',p_daten:'{"x":3}'}))
test('Private Kategorien abgelehnt',()=>assert.throws(()=>planPayload('privat','A',{})))
test('Leerer Titel abgelehnt',()=>assert.throws(()=>planPayload('ziel',' ',{})))
test('Array abgelehnt',()=>assert.throws(()=>planPayload('ziel','A',[])))
test('Nicht endliche Zahl abgelehnt',()=>assert.throws(()=>planPayload('ziel','A',{x:Infinity})))
test('Größenlimit in Bytes',()=>assert.throws(()=>planPayload('ziel','A',{x:'ä'.repeat(8000)})))
