import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SKINS, skinVon } from '../src/lib/skins.js'

const lies = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const css = lies('src/skins.css'), basis = lies('src/styles.css')

test('Unbekannter Skin ergibt den Standard', () => {
  for (const x of [null, undefined, '', 'gibtsnicht', '__proto__']) assert.equal(skinVon(x).key, SKINS[0].key)
  assert.equal(skinVon('carbon').key, 'carbon')
})
test('Jeder Skin hat Farben, und die Vorschau zeigt die echten', () => {
  assert.equal(new Set(SKINS.map((s) => s.key)).size, SKINS.length)
  for (const s of SKINS) {
    const block = s.key === 'orange' ? basis.slice(basis.indexOf(':root {'))
      : css.split(`:root[data-skin='${s.key}'][data-theme='${s.nurDunkel ? 'dark' : 'light'}'] {`)[1]
    assert.ok(block, `${s.key} fehlt in skins.css`)
    const wert = (n) => block.match(new RegExp(`--${n}: (#[0-9a-f]{6});`))[1]
    assert.deepEqual([wert('side'), wert('bg'), wert('accent')], [s.leiste, s.grund, s.akzent], s.key)
    if (s.key !== 'orange') assert.ok(css.includes(`[data-skin='${s.key}'][data-theme='dark']`), `${s.key} hat keine dunkle Fassung`)
  }
})
test('index.html beginnt mit demselben Standard wie die App', () => {
  assert.equal(SKINS[0].key, 'nachtschicht')
  assert.equal(lies('index.html').match(/getItem\('werkstatt-skin'\) \|\| '(\w+)'/)[1], SKINS[0].key)
})
test('index.html kennt dieselben immer dunklen Skins (kein helles Aufblitzen)', () => {
  const liste = lies('index.html').match(/\[([^\]]+)\]\.includes\(s\)/)[1].match(/\w+/g)
  assert.deepEqual(liste, SKINS.filter((s) => s.nurDunkel).map((s) => s.key))
})
