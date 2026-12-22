import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefe } from '../supabase/functions/mail-senden/versand.js'
import { nachrichtAus } from '../supabase/functions/push-senden/senden.js'
import { ruht } from '../src/lib/zugang.js'
import { headersDatei, headersLesen } from '../scripts/sicherheitsheader.mjs'

const mail = (anhaenge, mehr = {}) => pruefe({ an: 'a@example.org', betreff: 'B', text: 'T', anhaenge, ...mehr }, { from: 'w@example.org' })
test('Mail: nur eigene Dateitypen, Typ kommt nie vom Aufrufer', () => {
  assert.equal(mail([{ dateiname: 'R-1.PDF', base64: 'JVBERi0x', typ: 'text/html' }]).anhaenge[0].typ, 'application/pdf')
  for (const dateiname of ['x.exe', 'rechnung.pdf.html', 'x.js', 'ohne-endung', 'x.zip', 'x.svg']) assert.throws(() => mail([{ dateiname, base64: 'QUJD' }]), /Dateityp/, dateiname)
  assert.throws(() => mail([{ dateiname: 'a.pdf', base64: '<script>' }]), /kodiert/)
  assert.throws(() => mail(Array(11).fill({ dateiname: 'a.pdf', base64: 'QUJD' })), /Zu viele Anhänge/)
  assert.throws(() => mail([], { text: 'x'.repeat(50001) }), /zu lang/)
})
test('Push: nur Seiten der App als Ziel', () => {
  for (const link of ['https://boese.example', 'javascript:alert(1)', '//boese.example', '#/x"onclick', { a: 1 }]) assert.equal(nachrichtAus({ titel: 'x', link }).link, '#/halle')
  assert.equal(nachrichtAus({ record: { titel: 'x', link: '#/auftraege/1-2' } }).link, '#/auftraege/1-2')
  assert.equal(nachrichtAus({ titel: 'x'.repeat(999) }).titel.length, 120)
})
test('Ruhende Konten', () => {
  const jetzt = Date.parse('2026-12-22')
  assert.equal(ruht({ freigeschaltet: true, letzte_anmeldung: '2026-08-01' }, jetzt), true)
  assert.equal(ruht({ freigeschaltet: true, letzte_anmeldung: '2026-12-01' }, jetzt), false)
  assert.equal(ruht({ freigeschaltet: false, letzte_anmeldung: '2026-08-01' }, jetzt), false)
  assert.equal(ruht({ freigeschaltet: true, ich: true, letzte_anmeldung: '2026-08-01' }, jetzt), false)
})
test('Header: nur verschlüsselt, nicht fremd einbindbar', () => {
  const h = headersLesen(headersDatei({ supabaseUrl: 'https://abc.supabase.co', html: '' }))
  assert.match(h['Strict-Transport-Security'], /max-age=31536000/)
  assert.equal(h['Cross-Origin-Resource-Policy'], 'same-origin')
})
