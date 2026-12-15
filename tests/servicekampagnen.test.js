import test from 'node:test'
import assert from 'node:assert/strict'
import { KAMPAGNEN, kampagnenVorlage, kampagnenEmpfaenger } from '../src/lib/servicekampagnen.js'
test('Vorlagen enthalten Abmeldehinweis', () => { for (const k of Object.keys(KAMPAGNEN)) assert.ok(kampagnenVorlage(k).text.includes('{abmelden}')) })
test('unbekannte Kampagne', () => assert.equal(kampagnenVorlage('unbekannt'), null))
test('Empfänger validieren und deduplizieren', () => assert.deepEqual(kampagnenEmpfaenger([{kunde_id:1,email:'a@b.de'},{kunde_id:2,email:' A@B.DE '},{kunde_id:3,email:'falsch'}]).map(x=>x.kunde_id),[1]))
