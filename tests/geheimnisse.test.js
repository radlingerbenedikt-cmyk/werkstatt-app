// Das Repo ist öffentlich: Hier darf nie ein echter Schlüssel landen. Dazu: feste Versionen in der CI.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const rolle = (jwt) => { try { return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).role } catch { return null } }
const MUSTER = [
  ['Anthropic', /sk-ant-[A-Za-z0-9_-]{20,}/], ['Supabase geheim', /sb_secret_[A-Za-z0-9_-]{16,}/], ['Supabase Zugang', /sbp_[a-f0-9]{30,}/],
  ['Resend', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{12,}/], ['GitHub', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/], ['AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google', /\bAIza[0-9A-Za-z_-]{35}\b/], ['Privater Schlüssel', /-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/=]{20,}/],
  ['Gmail-App-Passwort', /(SMTP|IMAP)_PASS=["']?(?!abcd efgh ijkl mnop)[a-z]{4} ?[a-z]{4} ?[a-z]{4} ?[a-z]{4}\b/], ['Datenbank-Adresse mit Passwort', /postgres(ql)?:\/\/[^\s:/]+:(?!\[|<|\*|passwort|password)[^\s@]{6,}@/i],
]
const funde = (text) => [
  ...MUSTER.filter(([, m]) => m.test(text)).map(([n]) => n),
  ...(text.match(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g) || []).filter((j) => rolle(j) === 'service_role').map(() => 'Supabase service_role'),
]

test('Keine echten Schlüssel im Repo', () => {
  const dateien = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((d) => d && fs.existsSync(d) && fs.statSync(d).size < 5e6)
  assert.ok(dateien.length > 200)
  assert.deepEqual(dateien.filter((d) => /(^|\/)\.env(\.|$)/.test(d) && !/example|beispiel|demo/.test(d)), [], '.env gehört nicht ins Repo')
  const treffer = dateien.flatMap((d) => funde(fs.readFileSync(d, 'utf8')).map((n) => `${d}: ${n}`))   // nur Fundstelle, nie den Schlüssel ausgeben
  assert.deepEqual(treffer, [])
})

test('Die Suche erkennt Schlüssel wirklich', () => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const jwt = (role) => `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ role, iss: 'supabase' })}.${'x'.repeat(20)}`
  assert.deepEqual(funde(jwt('service_role')), ['Supabase service_role'])
  assert.deepEqual(funde(jwt('anon')), [])
  assert.deepEqual(funde('sk-' + 'ant-api03-' + 'a'.repeat(30)), ['Anthropic'])
  assert.deepEqual(funde('SMTP_PASS=' + 'qwer tzui opas dfgh'), ['Gmail-App-Passwort'])
})

test('CI: nur feste Prüfsummen und ausdrücklich begrenzte Rechte', () => {
  for (const f of fs.readdirSync('.github/workflows')) {
    const s = fs.readFileSync(`.github/workflows/${f}`, 'utf8')
    for (const [, u] of s.matchAll(/uses:\s*(\S+)/g)) assert.match(u, /@[0-9a-f]{40}$/, `${f}: ${u}`)
    assert.match(s, /^permissions:\n  contents: read$/m, f)
  }
})
test('Jeder GitHub-Ablauf hat eine Zeitgrenze, ein hängender hält die Demo nicht auf', () => {
  const ordner = new URL('../.github/workflows/', import.meta.url)
  for (const d of fs.readdirSync(ordner)) {
    const s = fs.readFileSync(new URL(d, ordner), 'utf8')
    assert.equal((s.match(/^    timeout-minutes: \d+$/gm) || []).length, (s.match(/^    runs-on:/gm) || []).length, d)
  }
  assert.match(fs.readFileSync(new URL('demo.yml', ordner), 'utf8'), /cancel-in-progress: true/)
})
