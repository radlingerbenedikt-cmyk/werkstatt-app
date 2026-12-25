import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ANGEBOTE, BEREICHE, EXTRAS, PUNKTE, anlaesse, angeboteFertig, angebotsliste, befundText, bruttoAus, geaendertePunkte, nettoAus, profilStufe } from '../src/lib/durchsicht.js'
import { gueltig, HALTBAR } from '../src/lib/entwurf.js'

test('Jeder Prüfpunkt steht genau einmal im Rundgang und hat ein Piktogramm', () => {
  const alle = BEREICHE.flatMap((b) => b.punkte)
  assert.deepEqual([...alle].sort(), Object.keys(PUNKTE).sort())
  const icons = fs.readFileSync('src/Piktogramm.jsx', 'utf8')
  const annahme = fs.readFileSync('src/Annahme.jsx', 'utf8')
  const warn = [...annahme.match(/WARN_ICONS = \{(.*?)\}/)[1].matchAll(/: '(\w+)'/g)].map((m) => m[1])
  assert.equal(warn.length, 10)
  for (const i of [...Object.values(PUNKTE), ...Object.values(EXTRAS)].map((x) => x.icon).concat(warn)) assert.match(icons, new RegExp(`^  ${i}: \\{ d:`, 'm'), i)
  for (const [k, a] of Object.entries(ANGEBOTE)) { assert.ok(a.name && a.arbeit && a.warum, k); assert.match(k, /^[a-z_]{2,40}$/) }
})

test('Profiltiefe: rot unter 2,5 mm, im Winter strenger', () => {
  assert.deepEqual(['1,5', '2,4', '2,5', '2,9', '3', '3,9', '4', '', 'x', '99'].map((m) => profilStufe(m, 7)), ['jetzt', 'jetzt', 'bald', 'bald', 'ok', 'ok', 'ok', null, null, null])
  assert.deepEqual(['3,9', '4'].map((m) => profilStufe(m, 12)), ['bald', 'ok'])
})

test('Angebote entstehen nur aus Angekreuztem, Dringendes zuerst, Reifen achsweise', () => {
  assert.deepEqual(angebotsliste({}, []), [])
  assert.deepEqual(angebotsliste({ oel: { s: 'ok' }, klima: { notiz: 'x' } }), [])
  const l = angebotsliste({ oel: { s: 'bald' }, reifen_vl: { s: 'bald', mm: '3,1' }, reifen_vr: { s: 'jetzt', mm: '1,4', foto: 'f1' }, reifen_hl: { s: 'ok' }, bremse_vorn: { s: 'jetzt', notiz: 'Riefen' } }, ['waesche', 'oel_liter', 'waesche'])
  assert.deepEqual(l.map((a) => [a.key, a.stufe]), [['reifen_vorn', 'jetzt'], ['bremse_vorn', 'jetzt'], ['oel', 'bald'], ['waesche', 'extra'], ['oel_liter', 'extra']])
  assert.equal(l[0].befund, 'Profil 1.4 mm.'.replace('.', ','))
  assert.equal(l[0].foto, 'f1')
  assert.equal(l[1].befund, 'Riefen')
  assert.equal(angebotsliste({ klima: { s: 'bald' } }, ['klima']).length, 1, 'nicht doppelt anbieten')
})

test('Ohne Antwort bleibt ein Angebot offen; „Ja“ braucht einen Preis', () => {
  const l = angebotsliste({ oel: { s: 'bald' } }, ['waesche'])
  assert.deepEqual(angeboteFertig(l, {}, 19).map((a) => [a.antwort, a.netto]), [['offen', null], ['offen', null]])
  assert.throws(() => angeboteFertig(l, { oel: { antwort: 'ja' } }, 19), /fehlt der Preis/)
  assert.throws(() => angeboteFertig(l, { oel: { antwort: 'nein', brutto: '0' } }, 19), /über 0/)
  const [a] = angeboteFertig(l, { oel: { id: 'x', antwort: 'ja', brutto: '119,00', text: 'Ölwechsel 5W-30' } }, 19)
  assert.deepEqual([a.id, a.netto, a.text], ['x', 100, 'Ölwechsel 5W-30'])
  for (const b of [9.9, 10, 19.99, 40, 129, 389]) assert.equal(bruttoAus(nettoAus(b, 19), 19), b)
})

test('Vorschläge nennen nur, was in den eigenen Daten steht', () => {
  const jetzt = new Date('2026-10-15T10:00:00Z')
  const fz = { erstzulassung: '2018-01-01', naechste_hu: '2026-11-30' }
  const kennt = (o) => anlaesse({ fz, jetzt, ...o }).map((v) => v.key)
  assert.deepEqual(kennt({ reifen: [{ saison: 'winter' }] }), ['hu', 'raeder', 'klima', 'bremsfluessigkeit'])
  assert.deepEqual(kennt({ reifen: [{ saison: 'sommer' }], auftraege: [{ annahme_am: '2026-01-10', status: 'abgerechnet', auftragsposition: [{ bezeichnung: 'Klimaservice' }, { bezeichnung: 'Bremsflüssigkeit wechseln' }] }] }), ['hu'])
  assert.deepEqual(kennt({ auftraege: [{ annahme_am: '2023-01-10', status: 'abgerechnet', auftragsposition: [{ bezeichnung: 'Klimaservice' }] }, { annahme_am: '2026-01-10', status: 'storniert', auftragsposition: [{ bezeichnung: 'Bremsflüssigkeit' }] }] }), ['hu', 'klima', 'bremsfluessigkeit'])
  assert.deepEqual(anlaesse({ fz: { erstzulassung: '2025-01-01' }, jetzt }), [])
  assert.deepEqual(anlaesse({ fz: {}, jetzt }), [], 'ohne Erstzulassung keine Behauptung')
  const letzte = { erstellt_am: '2026-03-12T09:00:00Z', angebote: [{ punkt: 'batterie', text: 'Batterie erneuern', antwort: 'nein', stufe: 'bald' }, { punkt: 'oel', text: 'Ölwechsel', antwort: 'ja', stufe: 'bald' }, { punkt: 'waesche', text: 'Wäsche', antwort: 'nein', stufe: 'extra' }] }
  assert.deepEqual(anlaesse({ fz: {}, letzte, jetzt }), [{ key: 'batterie', grund: 'Am 12.03.2026 empfohlen, bei uns noch nicht gemacht' }])
  assert.deepEqual(anlaesse({ fz: {}, letzte, jetzt, auftraege: [{ annahme_am: '2026-04-01', status: 'abgerechnet', auftragsposition: [{ bezeichnung: 'Batterie erneuern (freigegeben am 01.04.2026)' }] }] }), [])
})

test('Texte fürs Protokoll', () => {
  assert.equal(befundText('reifen_vl', { mm: '3.1' }), 'Reifen vorn links 3,1 mm')
  assert.equal(befundText('batterie', { notiz: ' 11,8 V ' }), 'Batterie: 11,8 V')
})

test('Zwei Handys: gesendet werden nur Änderungen, Entferntes als null', () => {
  const vorher = { oel: { s: 'ok' }, klima: { s: 'bald' }, batterie: { s: 'jetzt' } }
  assert.deepEqual(geaendertePunkte(vorher, { oel: { s: 'ok' }, klima: { s: 'jetzt' }, riemen: { s: 'ok' } }), { klima: { s: 'jetzt' }, riemen: { s: 'ok' }, batterie: null })
  assert.deepEqual(geaendertePunkte(vorher, vorher), {})
})

test('Angefangener Check-in: nur eigenes Konto, höchstens 24 Stunden', () => {
  const e = { owner: 'a', zeit: 1e12 }
  assert.equal(gueltig(e, 'a', 1e12 + 1000), true)
  assert.equal(gueltig(e, 'b', 1e12 + 1000), false)
  assert.equal(gueltig({ zeit: 1e12 }, undefined, 1e12), false)
  assert.equal(gueltig(e, 'a', 1e12 + HALTBAR), false)
  assert.equal(gueltig(e, 'a', 1e12 - 3600000), false, 'Uhr verstellt')
})
