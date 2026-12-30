import test from 'node:test'
import assert from 'node:assert/strict'
import { WIDERSPRUCH_HINWEIS, wegErlaubt } from '../src/lib/werbung.js'
import { EINWILLIGUNG_TEXT } from '../src/lib/datenschutz.js'

test('§ 7 UWG: WhatsApp und Anruf nur mit Einwilligung, Betriebe dürfen angerufen werden', () => {
  const ja = new Set(['a']), privat = { kunde_id: 'b', typ: 'hu' }, betrieb = { kunde_id: 'c', typ: 'hu', firmenname: 'Fuhrpark GmbH' }
  assert.equal(wegErlaubt({ kunde_id: 'a', typ: 'hu' }, 'whatsapp', ja), true)
  assert.equal(wegErlaubt(privat, 'whatsapp', ja), false); assert.equal(wegErlaubt(privat, 'anruf', ja), false)
  assert.equal(wegErlaubt(betrieb, 'whatsapp', ja), false); assert.equal(wegErlaubt(betrieb, 'anruf', ja), true)
  assert.equal(wegErlaubt({ ...betrieb, typ: 'bewertung' }, 'anruf', ja), false)
  assert.equal(wegErlaubt(privat, 'anruf', undefined), false, 'noch nicht geladen heißt nicht erlaubt')
})

test('Hinweis nennt Widerspruch und Kosten, Einwilligungstexte passen auch mit langem Firmennamen in die Datenbank', () => {
  assert.match(WIDERSPRUCH_HINWEIS, /jederzeit widersprechen[\s\S]*Übermittlungskosten nach den Basistarifen/)
  for (const t of Object.values(EINWILLIGUNG_TEXT)) { const l = t('W'.repeat(300)).length; assert.ok(l <= 240, `${l} Zeichen`) }
})
