import test from 'node:test'
import assert from 'node:assert/strict'
import { codeFormen, codeVoll, nutzenText } from '../src/lib/notfall.js'
import { sicherheitsCheck } from '../src/lib/schutzstand.js'

test('Notfall-Code: egal wie abgetippt, es zählt derselbe Code', () => {
  for (const s of ['abcdefghjklmnpqr', 'ABCD-EFGH-JKLM-NPQR', ' abcd efgh jklm npqr ', 'ABCD–EFGH–JKLM–NPQR-ZU-LANG']) assert.equal(codeFormen(s), 'ABCD-EFGH-JKLM-NPQR')
  assert.equal(codeVoll('ABCD-EFGH-JKLM-NPQ'), false); assert.equal(codeVoll(null), false); assert.equal(codeFormen('abcd'), 'ABCD')
})
test('Antworten in Worten, auch unbekannte', () => {
  assert.match(nutzenText({ ok: true, uebrig: 1 }), /Noch 1 Notfall-Code übrig/)
  assert.match(nutzenText({ grund: 'falsch', uebrig: 1 }), /Noch 1 Versuch\./)
  assert.match(nutzenText({ grund: 'falsch', uebrig: 0 }), /Stunde warten/)
  assert.match(nutzenText({ grund: 'neu' }), /neu anmelden/); assert.match(nutzenText(null), /neu anmelden/)
})
test('Sicherheits-Check: Inhaber, zweiter Chef und Codes; ohne Migration 107 wie bisher', () => {
  const c = { email: 'c@x.de', ich: true, freigeschaltet: true, rolle: 'chef', zwei_faktor: true, letzte_anmeldung: new Date().toISOString() }
  const offen = (konten, s) => sicherheitsCheck({ konten }, null, Date.now(), s).filter((p) => !p.ok).map((p) => p.text)
  const neu = ['Inhaber-Konto ist geschützt', 'Zweites Chef-Konto für den Notfall', 'Notfall-Codes sind ausgedruckt']
  assert.deepEqual(offen([c], { inhaber: null, codes: 0 }).slice(0, 3), neu)
  assert.ok(!offen([c], null).some((t) => neu.includes(t)))
  assert.ok(!offen([c, { ...c, ich: false }], { inhaber: 'x', codes: 3 }).some((t) => neu.includes(t)))
  assert.ok(!offen([{ ...c, zwei_faktor: false }], { inhaber: 'x', codes: 0 }).includes(neu[2]))
})
