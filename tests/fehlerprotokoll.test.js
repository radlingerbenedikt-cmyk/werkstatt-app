import test from 'node:test'
import assert from 'node:assert/strict'
import { fehlerMelden, fehlerOrt, fehlerSenden, fehlerVergessen, geraeteArt, nachladeFehler, startMelden } from '../src/lib/fehlerprotokoll.js'
import { linkErgebnis, passwortFehler, passwortPruefen } from '../src/lib/passwort.js'
import { heuteZuTun } from '../src/lib/heuteZuTun.js'

test('Fehler melden: nur mit Anmeldung, einmal je Fehler, höchstens zehn, keine Netzfehler', async () => {
  const an = []; fehlerVergessen()
  assert.equal(fehlerMelden(new Error('a')), false)
  const ab = fehlerSenden(async (x) => { an.push(x); throw new Error('Server weg') })
  const o = { hash: '#/kunden/00000000-0000-0000-0000-000000000001?s=Huber', ua: 'iPhone Safari' }
  const k = new Error('kaputt'); assert.equal(fehlerMelden(k, o), true); assert.equal(fehlerMelden(k, o), false)
  for (const m of ['Failed to fetch', 'Load failed', 'ResizeObserver loop limit exceeded']) assert.equal(fehlerMelden(new Error(m), o), false)
  assert.equal(fehlerMelden(null), false)
  for (let i = 0; i < 30; i++) fehlerMelden(new Error('schleife ' + i), o)
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(an.length, 10); assert.equal(an[0].p_ort.split(' ')[0], '/kunden/:id'); assert.equal(an[0].p_geraet, 'iPhone, Safari')
  ab(); assert.equal(fehlerMelden(new Error('neu')), false)
  assert.equal(fehlerOrt({ stack: 'x\n at y (https://h/assets/index-AB.js:12:345)' }, '#/bank'), '/bank · index-AB.js:12:345')
  assert.equal(geraeteArt('Mozilla (Linux; Android 15) Chrome/1 Safari/1'), 'Android, Chrome')
  assert.ok(nachladeFehler(new TypeError('Failed to fetch dynamically imported module: x'))); assert.ok(!nachladeFehler(new TypeError('x is undefined')))
  assert.equal(heuteZuTun({ tag: '2026-01-01', appFehler: 2 })[0].text, '2 App-Fehler ansehen')
})
test('Passwort: Regeln, Link-Rückkehr, Meldungen', () => {
  assert.match(passwortPruefen('kurz', 'kurz'), /mindestens 12/); assert.match(passwortPruefen('aaaaaaaaaaaaa', 'aaaaaaaaaaaaa'), /einfach/)
  assert.match(passwortPruefen('chefchen-2026-ab', 'chefchen-2026-ab', 'chefchen@x.de'), /E-Mail/); assert.match(passwortPruefen('blauer-hund-tanzt', 'x'), /verschieden/)
  assert.equal(passwortPruefen('blauer-hund-tanzt', 'blauer-hund-tanzt', 'a@b.de'), null)
  assert.equal(linkErgebnis('#access_token=x&type=recovery'), 'neu'); assert.equal(linkErgebnis('#error=access_denied&error_code=otp_expired'), 'abgelaufen')
  assert.equal(linkErgebnis('#/kunden?type=recovery'), null); assert.equal(linkErgebnis(''), null)
  assert.match(passwortFehler('New password should be different from the old password.'), /anderes/)
})

test('Langsamer Start: nur auffällige Zeiten, in Stufen', async () => {
  const an = []; fehlerVergessen(); const aus = fehlerSenden((w) => { an.push(w) })
  assert.deepEqual([4000, 16000, 17000, 45000, 3600000].map((ms) => startMelden(ms)), [false, true, false, true, false])
  await Promise.resolve(); aus()
  assert.match(an[0].p_text, /über 15 Sekunden/); assert.equal(an[0].p_ort, '/')
})
