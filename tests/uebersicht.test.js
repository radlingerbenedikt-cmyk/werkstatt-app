import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heuteZuTun } from '../src/lib/heuteZuTun.js'
import { RUNDGANG, RUNDGANG_KEY, leseSchritt, merkeSchritt } from '../src/lib/rundgang.js'

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const gibtRoute = (ziel) => app.includes(`path="${ziel.split('?')[0]}"`)

test('Nichts zu tun ergibt eine leere Liste', () => assert.deepEqual(heuteZuTun({ tag: '2026-12-21' }), []))

test('Aufgaben: Einzahl, Mehrzahl, nur heutige Termine, Dringendes zuerst', () => {
  const l = heuteZuTun({
    tag: '2026-12-21', anfragen: [{}], mahn: [{ naechste_stufe: 1 }, { naechste_stufe: null }], ueberfaellig: [{}, {}],
    skonto: [{ tage_rest: -1 }, { tage_rest: 8 }],
    auftraege: [{ status: 'angenommen', termin: '2026-12-21T09:00:00+01:00' }, { status: 'angenommen', termin: '2026-12-22T09:00:00+01:00' }, { status: 'fertig' }, { status: 'fertig' }],
  })
  assert.deepEqual(l.map((x) => x.text), ['1 Terminanfrage bestätigen', '1 Mahnung verschicken', '1 Fahrzeug heute annehmen', '2 Fahrzeuge abholbereit'])
  assert.deepEqual(l.map((x) => x.ton), ['dringend', 'dringend', 'normal', 'normal'])
})

test('Alle Ziele von Aufgaben und Rundgang gibt es als Seite', () => {
  const alle = heuteZuTun({ tag: '2026-12-21', anfragen: [1], mahn: [{ naechste_stufe: 1 }], skonto: [{ tage_rest: 0 }], bank: [1], nachbestellen: [1], hu: [1], altteile: 1, erinnerungen: 1, sicherungFaellig: true, nachtsicherung: 'Die Nachtsicherung läuft nicht.',
    auftraege: [{ status: 'fertig' }, { status: 'angenommen', termin: '2026-12-21T09:00:00+01:00' }] })
  assert.equal(alle.length, 12)
  for (const x of [...alle, ...RUNDGANG]) assert.ok(gibtRoute(x.ziel), x.ziel)
})

test('Rundgang: Stand merken, Unsinn und gesperrter Speicher starten keinen Rundgang', () => {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
  assert.equal(leseSchritt(s), null)
  merkeSchritt(s, 2); assert.equal(leseSchritt(s), 2)
  merkeSchritt(s, null); assert.equal(leseSchritt(s), null)
  for (const v of ['99', '-1', 'x', '1.5', '']) { m.set(RUNDGANG_KEY, v); assert.equal(leseSchritt(s), null, v) }
  assert.equal(leseSchritt({ getItem() { throw Error() } }), null)
  assert.doesNotThrow(() => merkeSchritt({ setItem() { throw Error() } }, 1))
})
