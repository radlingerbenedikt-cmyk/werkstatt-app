// Läuft absichtlich in einer fremden Uhrzone: Ein Handy im Urlaub oder ein falsch eingestellter PC darf nichts verschieben
process.env.TZ = 'America/Los_Angeles'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
const { zeitText, uhr, isoDatum } = await import('../src/lib/format.js')
const { amTag, ausgabeHinweise, rueckgabeLesen } = await import('../src/lib/leihwagen.js')
const { plusTage, tagStart, zeitAmTag } = await import('../src/lib/kalender.js')

test('Anzeigen sind immer Werkstattzeit, reine Tage bleiben der Tag', () => {
  assert.equal(new Date('2026-07-01T00:00').getUTCHours(), 7, 'fremde Uhrzone ist wirklich aktiv')
  assert.equal(uhr('2026-07-01T22:30:00Z'), '00:30')
  assert.equal(zeitText('2026-07-01T22:30:00Z', { day: 'numeric', month: 'numeric' }), '2.7.')
  assert.equal(zeitText('2026-03-01', { day: 'numeric', month: 'numeric' }), '1.3.')
})
test('Belegung: Tage der Zeitumstellung sind 23 und 25 Stunden lang und überlappen nicht', () => {
  for (const [tag, std] of [['2026-03-29', 23], ['2026-10-25', 25]]) {
    const a = tagStart(tag + 'T12:00:00Z'), b = plusTage(a, 1)
    assert.equal((b - a) / 3600e3, std)
    const letzte = { leihwagen_id: 'w', status: 'reserviert', von: new Date(b - 1800e3).toISOString(), bis: new Date(+b + 3600e3).toISOString() }
    assert.equal(amTag([letzte], 'w', a).length, 1); assert.equal(amTag([letzte], 'w', b).length, 1)
    assert.equal(amTag([{ ...letzte, von: b.toISOString() }], 'w', a).length, 0, 'beginnt erst am nächsten Tag')
    assert.equal(uhr(zeitAmTag(a, 8 * 60)), '08:00')
  }
})
test('Verlängern: Werkstattzeit, ohne Uhrzeit 17 Uhr, unmögliche Angaben werden abgelehnt', () => {
  assert.equal(rueckgabeLesen('1.7.2026 9:05'), '2026-07-01T07:05:00.000Z')
  assert.equal(rueckgabeLesen('24.12.2026'), '2026-12-24T16:00:00.000Z')
  assert.equal(rueckgabeLesen('29.02.2028'), '2028-02-29T16:00:00.000Z')
  for (const t of ['31.02.2026', '29.02.2026', '12.13.2026', '1.7.2026 24:00', '1.7.2026 9:75']) assert.throws(() => rueckgabeLesen(t), /gibt es nicht/, t)
  assert.throws(() => rueckgabeLesen('morgen'), /TT\.MM\.JJJJ/)
})
test('Ausgabe: HU und 18. Geburtstag zählen nach dem Kalendertag der Werkstatt', () => {
  const wagen = { vermietfahrzeug: true, versicherung: 'x', naechste_hu: '2026-07-02' }
  const v = { art: 'leihe', von: '2026-07-01T08:00:00Z', bis: '2026-07-02T21:00:00Z' }
  assert.deepEqual(ausgabeHinweise(wagen, v), [])
  assert.equal(ausgabeHinweise(wagen, { ...v, bis: '2026-07-02T22:30:00Z' }).length, 1)
  const kind = { ...v, fahrer_geburtsdatum: '2008-07-02' }
  assert.equal(ausgabeHinweise(wagen, kind, new Date('2026-07-01T21:30:00Z')).length, 1)
  assert.equal(ausgabeHinweise(wagen, kind, new Date('2026-07-01T22:30:00Z')).length, 0)
  assert.equal(isoDatum(new Date('2026-07-01T22:30:00Z')), '2026-07-02')
})
test('Seiten zeigen Zeitpunkte nie in der Uhrzone des Geräts', () => {
  const lauf = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'demo' ? [] : lauf(path.join(d, e.name))) : /\.jsx$/.test(e.name) ? [path.join(d, e.name)] : []))
  const falsch = lauf('src').filter((f) => /toLocaleTimeString\((?![^)]*timeZone)|toDateString\(|\.setHours\(|new Date\([a-zA-Z_.]+(_am|start|termin|abholung)\)\.toLocale\w*\((?![^)]*timeZone)/.test(fs.readFileSync(f, 'utf8')))
  assert.deepEqual(falsch, [])
})
