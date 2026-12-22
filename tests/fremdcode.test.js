import test from 'node:test'
import assert from 'node:assert/strict'
import { nurXmlLesen, skriptAdresse } from '../src/lib/fremdcode.js'
import { cspFuer } from '../scripts/sicherheitsheader.mjs'
import { zeitenText, zugangAuswerten } from '../src/lib/zugang.js'

test('Skripte nur aus der eigenen App', () => {
  const b = 'https://app.example/x/index.html'
  assert.equal(skriptAdresse('./assets/pdf.worker.js', b), './assets/pdf.worker.js')
  for (const u of ['https://boese.example/a.js', '//boese.example/a.js', 'data:text/javascript,alert(1)', 'blob:https://app.example/1', 'javascript:alert(1)', 'http://app.example/a.js']) assert.throws(() => skriptAdresse(u, b), TypeError, u)
})
test('Text wird nie zu HTML, nur XML darf gelesen werden', () => {
  assert.equal(nurXmlLesen('<a/>', 'TrustedHTML', 'DOMParser parseFromString'), '<a/>')
  assert.throws(() => nurXmlLesen('<img onerror=x>', 'TrustedHTML', 'Element innerHTML'), TypeError)
  assert.match(cspFuer({ supabaseUrl: null }), /require-trusted-types-for 'script'; trusted-types default$/)
})
test('Notsperre und Zugangszeiten in der Anzeige', () => {
  const z = (o) => zugangAuswerten({ data: { freigeschaltet: false, sitzung: 'ok', zwei_faktor: 'ok', ...o } })
  assert.deepEqual([z({ sperre: 'notsperre' }), z({ sperre: 'zeit' }), z({ sperre: null }), z({ sperre: 'zeit', sitzung: 'beendet' })], ['notsperre', 'zeit', 'gesperrt', 'beendet'])
  assert.equal(zeitenText({ zeit_von: '07:00', zeit_bis: '18:00', zeit_tage: [5, 1] }), 'Mo, Fr von 07:00 bis 18:00 Uhr')
  assert.equal(zeitenText({}), 'jederzeit')
})
