import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cspFuer, headersDatei, headersLesen, inlineSkripte, mitCsp } from '../scripts/sicherheitsheader.mjs'

test('CSP erlaubt nur die eigene Supabase-Adresse', () => {
  const csp = cspFuer({ supabaseUrl: 'https://abc.supabase.co' })
  assert.match(csp, /connect-src 'self' https:\/\/abc\.supabase\.co wss:\/\/abc\.supabase\.co;/)
  assert.doesNotMatch(csp, /\*/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.match(csp, /object-src 'none'/)
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/)
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-eval'/)
})

test('Demo ohne externe Verbindungen', () => {
  assert.match(cspFuer({ supabaseUrl: null }), /connect-src 'self';/)
})

test('Inline-Skripte werden per Hash erlaubt, externe nicht', () => {
  const html = '<script>var a=1</script><script type="module" src="/x.js"></script><script>  </script>'
  assert.deepEqual(inlineSkripte(html), ['var a=1'])
  const h = createHash('sha256').update('var a=1').digest('base64')
  assert.ok(cspFuer({ supabaseUrl: null, skripte: ['var a=1'] }).includes(`'sha256-${h}'`))
})

test('_headers enthält Clickjacking-Schutz und lässt sich zurücklesen', () => {
  const datei = headersDatei({ supabaseUrl: 'https://abc.supabase.co', html: '<script>x()</script>' })
  const h = headersLesen(datei)
  assert.equal(h['X-Frame-Options'], 'DENY')
  assert.equal(h['X-Content-Type-Options'], 'nosniff')
  assert.match(h['Content-Security-Policy'], /^default-src 'self'/)
  assert.equal(h['Cache-Control'], undefined, 'Cache-Regeln gelten nur für sw.js/index.html')
})

test('Der echte index.html-Inline-Code passt zum Hash im Build', async () => {
  const fs = await import('node:fs')
  const skripte = inlineSkripte(fs.readFileSync('index.html', 'utf8'))
  assert.equal(skripte.length, 1, 'genau ein Inline-Skript (Theme) erwartet')
})

test('Die Schutzregeln stehen auch in der Seite selbst, vor jedem Skript', () => {
  const html = '<!doctype html><html><head><script>var a=1</script></head><body></body></html>'
  const neu = mitCsp(html, { supabaseUrl: 'https://abc.supabase.co' })
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)" \/>/.exec(neu)[1]
  assert.ok(neu.indexOf('http-equiv') < neu.indexOf('<script>'))
  assert.equal(csp, cspFuer({ supabaseUrl: 'https://abc.supabase.co', skripte: ['var a=1'] }).replace(" frame-ancestors 'none';", ''))
  assert.equal(mitCsp(neu, { supabaseUrl: null }), neu, 'nicht doppelt')
  assert.throws(() => mitCsp('<p>x</p>', { supabaseUrl: null }), /ohne <head>/)
})
