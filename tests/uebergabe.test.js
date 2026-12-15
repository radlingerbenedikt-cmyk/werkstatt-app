import test from 'node:test'
import assert from 'node:assert/strict'
import {uebergabeBereit} from '../src/lib/uebergabe.js'
const c={arbeiten:true,schluessel:true,bestaetigt:true}
test('fertig oder abgerechnet',()=>{assert.equal(uebergabeBereit('fertig','Max',c),true);assert.equal(uebergabeBereit('abgerechnet','Max',c),true);assert.equal(uebergabeBereit('in_arbeit','Max',c),false)})
test('alle Bestätigungen erforderlich',()=>assert.equal(uebergabeBereit('fertig','Max',{...c,schluessel:false}),false))
test('Empfänger validieren',()=>{assert.equal(uebergabeBereit('fertig',' ',c),false);assert.equal(uebergabeBereit('fertig','x'.repeat(121),c),false)})
