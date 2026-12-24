import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gueltig, STUFEN, stufeVon } from '../src/lib/optik-werte.js'
import { ALT_VORGABE, altGueltig, altToene, ROHR } from '../src/lib/rohrfarbe.js'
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
test('Altes Programm: jede Röhrenfarbe ist lesbar, ein- und mehrfarbig, hell und dunkel', () => {
  for (const farbe of [...ROHR.map(([f]) => f), '#000000', '#ffffff', '#0000ff', '#ff0000', '#808080', '#ffee00']) for (const bunt of [false, true]) {
    for (const [thema, t] of Object.entries(altToene({ farbe, bunt }))) {
      const ok = (a, b) => assert.ok(kontrast(t[a], t[b]) >= 4.5, `${farbe} ${bunt ? 'bunt' : 'einfarbig'} ${thema}: ${a} auf ${b} ${kontrast(t[a], t[b]).toFixed(2)}`)
      for (const g of ['bg', 'surface', 'surface-2', 'surface-3', 'input-bg', 'accent-soft']) for (const s of ['text', 'muted', 'betrag', 'hell']) ok(s, g)
      for (const k of ['ok', 'err', 'warn', 'info']) for (const g of ['bg', 'surface-3', `${k}-soft`]) ok(`${k}-text`, g)
      ok('on-accent', 'accent'); ok('on-accent', 'accent-hover'); ok('side-text', 'side'); ok('side-text', 'side-2')
    }
  }
})
test('Altes Programm: Vorgabe in skins.css entspricht der Rechnung, Unsinn im Speicher schadet nicht', () => {
  const css = lies('src/skins.css')
  for (const [t, w] of Object.entries(altToene())) {
    const block = css.split(`:root[data-skin='terminal'][data-theme='${t}'] {`)[1].split('}')[0]
    for (const [k, v] of Object.entries(w)) assert.ok(block.includes(`--${k}: ${v};`), `${t} ${k}`)
  }
  for (const x of [null, 5, 'x', [], { farbe: 'url(x)', bunt: 'ja', roehre: 0 }]) assert.deepEqual(altGueltig(x), ALT_VORGABE)
})
test('Altes Programm: jede Regel hängt am Design, kein anderes ändert sich', () => {
  const css = lies('src/altes-programm.css').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of css.matchAll(/([^{};]+)\{/g)) { const s = m[1].trim(); assert.ok(s.startsWith('@media') || s.includes("[data-skin='terminal']") || /^\.(btn\.rohr|rohr-probe)/.test(s), s) }
})
test('Kundenseiten ohne eigenes Aussehen: gleiche Regel in index.html und theme.js', () => {
  const regel = (f) => lies(f).match(/\/\^#\\\/\(freigabe.*?\$\)\//)[0]
  assert.equal(regel('index.html'), regel('src/lib/theme.js'))
})
