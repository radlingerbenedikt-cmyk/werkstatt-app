import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// Die Demo kennt keine Datenbankrechte: Ein Löschknopf ohne Recht (Migration 072) fiele sonst erst im Betrieb auf.
test('Die App löscht nur in Tabellen, für die es ein Löschrecht gibt', () => {
  const sql = fs.readFileSync('supabase/migrations/072_loeschrechte_kontoalarm.sql', 'utf8')
  const erlaubt = new Set([...sql.match(/relname not in \(([^)]+)\)/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]))
  assert.equal(erlaubt.size, 13)
  // Später dazugekommen, mit eigenem Recht in der jeweiligen Migration
  assert.match(fs.readFileSync('supabase/migrations/108_werkstatt_einrichten.sql', 'utf8'), /grant select, insert, update, delete on werkstatt_mitarbeiter to authenticated/); erlaubt.add('werkstatt_mitarbeiter')
  const dateien = fs.readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !f.startsWith('demo'))
  let n = 0
  for (const f of dateien) {
    const text = fs.readFileSync(path.join('src', f), 'utf8')
    for (const m of text.matchAll(/\.from\(\s*([^)]+?)\s*\)\s*\.delete\(/g)) {
      n++
      const tabellen = m[1] === 'table' ? [...'auftragsposition,rechnungsposition'.split(',')] : [m[1].replace(/['"]/g, '')]
      for (const t of tabellen) assert.ok(erlaubt.has(t), `${f}: kein Löschrecht auf ${t}`)
    }
    assert.equal((text.match(/\.delete\(\)/g) || []).length, [...text.matchAll(/\.from\(\s*([^)]+?)\s*\)\s*\.delete\(\)/g)].length, `${f}: Löschbefehl nicht erkannt`)
  }
  assert.ok(n >= 12)
})
