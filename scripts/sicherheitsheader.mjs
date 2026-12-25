// Erzeugt beim Build dist/_headers (Netlify, Cloudflare Pages) mit Sicherheits-Headern.
// Die Content-Security-Policy erlaubt Verbindungen nur zur eigenen Supabase-Adresse
// und Inline-Skripte nur per SHA-256-Hash.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export function inlineSkripte(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).filter((s) => s.trim())
}

export function cspFuer({ supabaseUrl, skripte = [] }) {
  const hashes = skripte.map((s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`)
  let verbindung = ["'self'"]
  if (supabaseUrl) {
    const u = new URL(supabaseUrl)
    verbindung.push(u.origin, `wss://${u.host}`)
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`.trim(),
    "worker-src 'self' blob:",
    `connect-src ${verbindung.join(' ')}`,
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    // Browser nimmt HTML und Skriptadressen nur über src/lib/fremdcode.js an
    "require-trusted-types-for 'script'",
    'trusted-types default',
  ].join('; ')
}

/**
 * Zweite Ebene: dieselben Regeln stehen auch in der Seite selbst. Damit gelten sie auch bei einem Hoster, der _headers nicht auswertet.
 * frame-ancestors kennt nur der Header; diese Angabe ignorieren Browser im <meta>.
 */
export function mitCsp(html, { supabaseUrl }) {
  const csp = cspFuer({ supabaseUrl, skripte: inlineSkripte(html) }).split('; ').filter((r) => !r.startsWith('frame-ancestors')).join('; ')
  const marke = /<head[^>]*>/i
  if (!marke.test(html)) throw new Error('index.html ohne <head>')
  if (/http-equiv="Content-Security-Policy"/i.test(html)) return html
  return html.replace(marke, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`)
}

export function headersDatei({ supabaseUrl, html }) {
  return [
    '/*',
    `  Content-Security-Policy: ${cspFuer({ supabaseUrl, skripte: inlineSkripte(html) })}`,
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Cross-Origin-Resource-Policy: same-origin',
    '  X-Permitted-Cross-Domain-Policies: none',
    '  X-Robots-Tag: noindex, nofollow',   // interne App: nicht in Suchmaschinen
    '  Strict-Transport-Security: max-age=31536000',   // ein Jahr nur noch verschlüsselt
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',   // Dateinamen enthalten eine Prüfsumme
    '/sw.js',
    '  Cache-Control: no-cache',
    '/index.html',
    '  Cache-Control: no-cache',
    '',
  ].join('\n')
}

/** Vite-Plugin: schreibt _headers nach dem Build neben index.html */
export function sicherheitsheader({ supabaseUrl }) {
  let outDir
  return {
    name: 'werkstatt-sicherheitsheader',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir) },
    closeBundle() {
      if (!fs.existsSync(path.join(outDir, 'index.html'))) return   // Bau schon vorher gescheitert: dessen Meldung nicht verdecken
      const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
      fs.writeFileSync(path.join(outDir, 'index.html'), mitCsp(html, { supabaseUrl }))
      fs.writeFileSync(path.join(outDir, '_headers'), headersDatei({ supabaseUrl, html }))
    },
  }
}

/** Liest die Header für "/*" aus einer _headers-Datei (für den Testserver) */
export function headersLesen(text) {
  const out = {}
  let aktiv = false
  for (const zeile of text.split('\n')) {
    if (/^\S/.test(zeile)) { aktiv = zeile.trim() === '/*'; continue }
    const m = /^\s+([^:]+):\s*(.*)$/.exec(zeile)
    if (aktiv && m) out[m[1]] = m[2]
  }
  return out
}
