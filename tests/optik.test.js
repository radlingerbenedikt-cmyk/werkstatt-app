import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gueltig, STUFEN, stufeVon } from '../src/lib/optik-werte.js'
import { farbeGueltig, firmenToene, FIRMA_STANDARD, kontrast } from '../src/lib/firmenfarbe.js'
const lies = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')

test('Optik: Vorgabe ist Dezent, Unsinn im Speicher schadet nicht', () => {
  assert.equal(stufeVon(gueltig(null)), 'dezent')
  for (const x of ['x', 5, [], { bewegung: 'ja', tempo: 'toString' }]) assert.deepEqual(gueltig(x), gueltig(null))
  for (const s of Object.keys(STUFEN)) assert.equal(stufeVon(gueltig(STUFEN[s])), s)
  assert.equal(stufeVon(gueltig({ verlauf: true })), null, 'eigene Mischung')
})
test('Firmenfarbe: jede Farbe ergibt lesbare Töne, hell wie dunkel', () => {
  for (const f of ['#ffffff', '#000000', '#ffee00', '#00ff00', '#0000ff', '#ff0000', '#808080', '#7a4fb5', '#ffc0cb', '#123456']) {
    const { light: h, dark: d } = firmenToene(f)
    assert.ok(kontrast(h.accent, h['on-accent']) >= 4.5, `${f} Knopf hell`)
    assert.ok(kontrast(d.accent, d['on-accent']) >= 4.5, `${f} Knopf dunkel`)
    assert.ok(kontrast(h['accent-text'], '#ffffff') >= 4.5 && kontrast(h['accent-text'], h['accent-soft']) >= 4.5, `${f} Schrift hell`)
    assert.ok(kontrast(d['accent-text'], '#161a20') >= 4.5 && kontrast(d['accent-text'], d['accent-soft']) >= 4.5, `${f} Schrift dunkel`)
    assert.ok(kontrast('#a9b2bd', h['side-2']) >= 4.5 && kontrast('#a9b2bd', d['side-2']) >= 4.5, `${f} Menü`)
  }
  for (const x of [null, '', 'rot', '#fff', '#12345g', 'url(x)']) assert.equal(farbeGueltig(x), FIRMA_STANDARD)
})
test('Firmenfarbe: Vorgabe in skins.css entspricht der Rechnung', () => {
  const css = lies('src/skins.css')
  for (const [t, w] of Object.entries(firmenToene())) {
    const block = css.split(`:root[data-skin='firma'][data-theme='${t}'] {`)[1].split('}')[0]
    for (const [k, v] of Object.entries(w)) assert.ok(block.includes(`--${k}: ${v};`), `${t} ${k}`)
  }
})
test('Optik: Aus ist wirklich aus, jede Regel hängt an einem Schalter', () => {
  const css = lies('src/optik.css').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(!/^(\.modal|\.side|\.card|\.btn(?!\.halten)|body)\b/m.test(css))
})
