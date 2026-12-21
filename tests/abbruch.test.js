import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const dateien = fs.readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((d) => d.endsWith('.jsx'))

test('abgebrochene Rückfrage meldet keinen Erfolg (return false)', () => {
  const falsch = []
  for (const d of dateien) {
    const zeilen = fs.readFileSync(new URL(`../src/${d}`, import.meta.url), 'utf8').split('\n')
    zeilen.forEach((z, i) => {
      if (/if ?\(.*dialog\.confirm\(/.test(z) && /\)\s*return\s*(;|$)/.test(z)) falsch.push(`${d}:${i + 1}`)
      if (/dialog\.prompt\(/.test(z) && /if \(!\w+\) return$/.test(z + (zeilen[i + 1] || '').trim().replace(/^/, ' '))) falsch.push(`${d}:${i + 1}`)
    })
  }
  assert.deepEqual(falsch, [])
  assert.match(fs.readFileSync(new URL('../src/ui.jsx', import.meta.url), 'utf8'), /okText && r !== false/)
})
