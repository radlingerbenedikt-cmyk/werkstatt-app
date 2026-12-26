// Nachgebautes Supabase für die Praxistests: echte PostgreSQL-Datenbank (PGlite) mit allen Migrationen,
// dieselben Rollen und Rechte, Anmeldung mit Token, Vorprüfung jeder Anfrage und Dateiablage.
// Liefert zugleich die gebaute App aus. Nur für Tests, hört nur auf diesem Rechner.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { frischeDatenbank } from '../../scripts/pglite-db.mjs'
import { headersLesen } from '../../scripts/sicherheitsheader.mjs'
import { ladeMeta, rpc, tabelle } from '../../src/demo/postgrest-sql.js'

/** Diese Adresse steckt im Build (npm run build:praxis) und wird beim Ausliefern durch die lokale ersetzt */
export const PLATZHALTER = 'https://praxis-nachbau.supabase.co'

const ANMELDETABELLEN = `
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz default now(),
  updated_at timestamptz default now(), refreshed_at timestamp, not_after timestamptz, user_agent text, ip inet, aal text);
`
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png' }
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url')

/** Sechsstelliger Code einer Code-App (RFC 6238) */
export function code2fa(geheim, zeit = Date.now()) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...geheim].map((c) => abc.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const z = Buffer.alloc(8); z.writeBigUInt64BE(BigInt(Math.floor(zeit / 30000)))
  const h = createHmac('sha1', key).update(z).digest(), o = h[19] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}

export async function nachbauStarten({ port = 4189, ordner = 'dist-praxis' } = {}) {
  const db = await frischeDatenbank({ vorab: ANMELDETABELLEN })
  const meta = await ladeMeta(db)
  const geheim = randomBytes(32)
  const konten = new Map(), refresh = new Map(), faktoren = new Map(), dateien = new Map(), mails = []
  const protokoll = []       // jede abgelehnte Anfrage: { pfad, status, meldung }
  const steuerung = { anmeldungVor: 0, dateiFehler: false }
  const wurzel = path.resolve(ordner)
  const kopf = headersLesen(ersetzen(fs.readFileSync(path.join(wurzel, '_headers'), 'utf8')))

  function ersetzen(t) { return t.replaceAll(PLATZHALTER, `http://localhost:${port}`).replaceAll('wss://praxis-nachbau.supabase.co', `ws://localhost:${port}`) }

  const signieren = (c) => { const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(c)}`; return `${t}.${createHmac('sha256', geheim).update(t).digest('base64url')}` }
  function lesen(token) {
    const [k, c, s] = String(token || '').split('.')
    if (!s) return null
    const soll = createHmac('sha256', geheim).update(`${k}.${c}`).digest(), ist = Buffer.from(s, 'base64url')
    if (soll.length !== ist.length || !timingSafeEqual(soll, ist)) return null
    const claims = JSON.parse(Buffer.from(c, 'base64url'))
    return claims.exp * 1000 > Date.now() ? claims : null
  }
  const nutzer = (k) => ({ id: k.id, aud: 'authenticated', role: 'authenticated', email: k.email, created_at: k.angelegt, last_sign_in_at: k.zuletzt, app_metadata: {}, user_metadata: {},
    factors: [...faktoren.values()].filter((f) => f.user === k.id).map((f) => ({ id: f.id, factor_type: 'totp', status: f.status, friendly_name: f.name, created_at: k.angelegt, updated_at: k.angelegt })) })
  function ausstellen(k, sid, amr, aal) {
    const jetzt = Math.floor(Date.now() / 1000), rt = randomUUID()
    refresh.set(rt, { k, sid, amr, aal })
    return { access_token: signieren({ sub: k.id, role: 'authenticated', aud: 'authenticated', email: k.email, session_id: sid, aal, amr, iat: jetzt, exp: jetzt + 3600 }),
      token_type: 'bearer', expires_in: 3600, expires_at: jetzt + 3600, refresh_token: rt, user: nutzer(k) }
  }

  async function auth(req, u, body, claims) {
    const p = u.pathname.slice('/auth/v1'.length), jetzt = () => Math.floor(Date.now() / 1000) - steuerung.anmeldungVor
    if (p === '/token' && u.searchParams.get('grant_type') === 'password') {
      const k = konten.get(body.email)
      if (!k || k.passwort !== body.password) return [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }]
      const sid = randomUUID()
      k.zuletzt = new Date().toISOString()
      await db.query('update auth.users set last_sign_in_at = now() where id = $1', [k.id])
      await db.query("insert into auth.sessions (id, user_id, user_agent, ip, aal) values ($1, $2, $3, '127.0.0.1', 'aal1')", [sid, k.id, req.headers['user-agent']])
      return [200, ausstellen(k, sid, [{ method: 'password', timestamp: jetzt() }], 'aal1')]
    }
    if (p === '/token') {
      const r = refresh.get(body.refresh_token)
      const lebt = r && (await db.query('select 1 from auth.sessions where id = $1', [r.sid])).rows.length
      return lebt ? [200, ausstellen(r.k, r.sid, r.amr, r.aal)] : [400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }]
    }
    if (p === '/recover') { mails.push({ an: body.email, ziel: u.searchParams.get('redirect_to'), konto: konten.has(body.email) }); return [200, {}] }
    if (p === '/settings') return [200, { disable_signup: true, external: { anonymous_users: false, email: true } }]
    const k = claims && [...konten.values()].find((x) => x.id === claims.sub)
    if (!k) return [401, { code: 401, error_code: 'no_authorization', msg: 'This endpoint requires a Bearer token' }]
    if (p === '/user' && req.method === 'PUT') {
      if (body.password === k.passwort) return [422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' }]
      k.passwort = body.password; return [200, nutzer(k)]
    }
    if (p === '/user') {
      const da = (await db.query('select id from auth.mfa_factors')).rows.map((x) => x.id)   // 107 entfernt Faktoren in der Datenbank
      for (const id of faktoren.keys()) if (!da.includes(id)) faktoren.delete(id)
      return [200, nutzer(k)]
    }
    if (p === '/logout') {
      const s = u.searchParams.get('scope') || 'global'
      await db.query(`delete from auth.sessions where user_id = $1 and ${s === 'local' ? 'id = $2' : s === 'others' ? 'id <> $2' : '$2::uuid is not null'}`, [k.id, claims.session_id])
      return [204]
    }
    if (p === '/factors' && req.method === 'POST') {
      const id = randomUUID(), g = [...randomBytes(32)].map((x) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[x & 31]).join('')
      faktoren.set(id, { id, user: k.id, geheim: g, status: 'unverified', name: body.friendly_name })
      await db.query("insert into auth.mfa_factors (id, user_id, status) values ($1, $2, 'unverified')", [id, k.id])
      return [200, { id, type: 'totp', friendly_name: body.friendly_name, totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"/>', secret: g, uri: `otpauth://totp/x?secret=${g}` } }]
    }
    const m = /^\/factors\/([0-9a-f-]{36})(\/challenge|\/verify)?$/.exec(p), f = m && faktoren.get(m[1])
    if (!f || f.user !== k.id) return [404, { code: 404, error_code: 'mfa_factor_not_found', msg: 'Factor not found' }]
    if (req.method === 'DELETE') { faktoren.delete(f.id); await db.query('delete from auth.mfa_factors where id = $1', [f.id]); return [200, { id: f.id }] }
    if (m[2] === '/challenge') return [200, { id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }]
    if (![-30000, 0, 30000].some((d) => code2fa(f.geheim, Date.now() + d) === body.code)) return [422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }]
    f.status = 'verified'
    await db.query("update auth.mfa_factors set status = 'verified' where id = $1", [f.id])
    await db.query("update auth.sessions set aal = 'aal2' where id = $1", [claims.session_id])
    return [200, ausstellen(k, claims.session_id, [...claims.amr, { method: 'totp', timestamp: jetzt() }], 'aal2')]
  }

  /** Wie PostgREST: eigene Transaktion, Rolle aus dem Token, Vorprüfung vor jeder Anfrage */
  const alsRolle = (claims, pfad, f) => db.transaction(async (tx) => {
    const rolle = claims?.role || 'anon'
    if (!['anon', 'authenticated'].includes(rolle)) throw new Error('Rolle')
    await tx.query("select set_config('request.jwt.claims', $1, true), set_config('request.path', $2, true)", [JSON.stringify(claims || { role: 'anon' }), pfad])
    await tx.exec(`set local role ${rolle}`)
    if (pfad.startsWith('/')) await tx.query('select werkstatt_intern.zugang_pruefen()')
    return f(tx)
  })
  async function rest(req, u, body, claims) {
    if (req.url.length > 8000) return [414, { message: 'Request-URI Too Large' }]
    const pfad = u.pathname.slice('/rest/v1'.length)
    try {
      if (pfad.startsWith('/rpc/') && !meta.funcs[pfad.slice(5)]) return [404, { code: 'PGRST202', message: `Could not find the function public.${pfad.slice(5)}` }]
      const r = await alsRolle(claims, pfad, (tx) => (pfad.startsWith('/rpc/') ? rpc(tx, meta, pfad.slice(5), body) : tabelle(tx, meta, req.method, pfad.slice(1), u.searchParams, new Headers(req.headers), body)))
      let inhalt = r.body ? await r.json() : undefined
      // Wie Supabase: höchstens „Max rows“ Zeilen, ohne Fehlermeldung
      if (req.method === 'GET' && Array.isArray(inhalt)) {
        inhalt = inhalt.slice(0, steuerung.maxZeilen || 1000)
        const ab = Number(u.searchParams.get('offset') || 0)
        return [r.status, inhalt, { 'Content-Range': inhalt.length ? `${ab}-${ab + inhalt.length - 1}/*` : '*/*' }]
      }
      const zahl = r.headers.get('content-range')
      return zahl ? [r.status, inhalt, { 'Content-Range': zahl }] : [r.status, inhalt]
    } catch (e) {
      const status = e.code === '42501' ? (claims ? 403 : 401) : ['23503', '23505'].includes(e.code) ? 409 : 400
      return [status, { code: e.code || 'XX000', message: e.message, details: e.detail || null, hint: e.hint || null }]
    }
  }

  async function ablage(req, u, roh, claims) {
    const m = /^\/storage\/v1\/object\/(?:authenticated\/)?([a-z]+)\/(.+)$/.exec(decodeURIComponent(u.pathname))
    const nein = (s, message) => [s === 409 || s === 413 || s === 415 || s === 403 ? 400 : s, { statusCode: String(s), error: 'Fehler', message }]
    if (!m) return nein(404, 'Not found')
    const [, bucket, name] = m, voll = `${bucket}/${name}`
    if (steuerung.dateiFehler) return nein(500, 'Ablage gestört')
    try {
      if (bucket === 'list') {
        // Wie Supabase: eine Ebene, Ordner ohne id
        const o = JSON.parse(roh.toString('utf8')), vor = o.prefix ? o.prefix.replace(/\/*$/, '/') : ''
        const { rows } = await alsRolle(claims, 'ablage', (tx) => tx.query('select id, name, created_at, metadata from storage.objects where bucket_id = $1 and starts_with(name, $2) order by name', [name, vor]))
        const ebene = new Map()
        for (const r of rows) { const rest = r.name.slice(vor.length), ordner = rest.includes('/'); const n = rest.split('/')[0]; if (!ebene.has(n)) ebene.set(n, ordner ? { name: n, id: null, metadata: null } : { ...r, name: n }) }
        return [200, [...ebene.values()].slice(o.offset || 0, (o.offset || 0) + (o.limit || 100))]
      }
      if (req.method === 'GET') {
        const { rows } = await alsRolle(claims, 'ablage', (tx) => tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name]))
        return rows.length ? [200, dateien.get(voll)] : nein(404, 'Object not found')
      }
      if (req.method !== 'POST') return nein(403, 'new row violates row-level security policy')
      let typ = req.headers['content-type'], inhalt = roh
      if (typ?.startsWith('multipart/')) {
        const f = [...(await new Response(roh, { headers: { 'content-type': typ } }).formData()).values()].find((x) => typeof x !== 'string')
        typ = f.type; inhalt = Buffer.from(await f.arrayBuffer())
      }
      const b = (await db.query('select * from storage.buckets where id = $1', [bucket])).rows[0]
      if (!b) return nein(404, 'Bucket not found')
      if (b.allowed_mime_types && !b.allowed_mime_types.includes(typ)) return nein(415, `mime type ${typ} is not supported`)
      if (b.file_size_limit && inhalt.length > Number(b.file_size_limit)) return nein(413, 'The object exceeded the maximum allowed size')
      if (dateien.has(voll)) return nein(409, 'The resource already exists')
      await alsRolle(claims, 'ablage', (tx) => tx.query('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [bucket, name, JSON.stringify({ size: inhalt.length, mimetype: typ })]))
      dateien.set(voll, { typ, inhalt })
      return [200, { Key: voll, Id: randomUUID(), path: name }]
    } catch (e) { return nein(e.code === '42501' ? 403 : 500, e.message) }
  }

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x')
    try {
      const teile = []
      for await (const t of req) teile.push(t)
      const roh = Buffer.concat(teile), dienst = /^\/(auth|rest|storage|functions)\/v1\//.exec(u.pathname)?.[1]
      if (!dienst) {
        const datei = path.join(wurzel, decodeURIComponent(u.pathname) === '/' ? 'index.html' : decodeURIComponent(u.pathname))
        if (!datei.startsWith(wurzel + path.sep) || !fs.existsSync(datei) || fs.statSync(datei).isDirectory()) return res.writeHead(404, kopf).end()
        const endung = path.extname(datei), inhalt = fs.readFileSync(datei)
        res.writeHead(200, { ...kopf, 'Content-Type': TYPEN[endung] || 'application/octet-stream' })
        return res.end(['.html', '.js'].includes(endung) ? ersetzen(inhalt.toString('utf8')) : inhalt)
      }
      const token = (req.headers.authorization || '').replace(/^Bearer /, ''), anon = !token || token === req.headers.apikey
      const claims = anon ? null : lesen(token)
      let antwort
      if (!anon && !claims) antwort = [401, { code: 'PGRST301', message: 'JWT expired or invalid' }]
      else if (dienst === 'storage') antwort = await ablage(req, u, roh, claims)
      else if (dienst === 'functions') return req.socket.destroy()   // nicht eingerichtet: Supabase beantwortet die Voranfrage mit 404, der Browser bricht ab
      else {
        const body = roh.length ? JSON.parse(roh.toString('utf8')) : undefined
        antwort = await (dienst === 'auth' ? auth : rest)(req, u, body, claims)
      }
      const [status, inhalt, zusatz] = antwort
      if (status >= 400) protokoll.push({ pfad: `${req.method} ${u.pathname}`, status, meldung: inhalt?.message || inhalt?.msg })
      if (Buffer.isBuffer(inhalt?.inhalt)) return res.writeHead(status, { 'Content-Type': inhalt.typ }).end(inhalt.inhalt)
      res.writeHead(status, { 'Content-Type': 'application/json', ...zusatz }).end(inhalt === undefined ? '' : JSON.stringify(inhalt))
    } catch (e) {
      protokoll.push({ pfad: u.pathname, status: 500, meldung: e.message })
      res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: e.message }))
    }
  })
  await new Promise((ok, nein) => { server.once('error', nein); server.listen(port, '127.0.0.1', ok) })

  return {
    db, dateien, protokoll, steuerung, mails,
    /** Adresse, auf die der Link in der „Passwort vergessen“-Mail am Ende führt */
    async passwortLink({ an, ziel }) {
      const k = konten.get(an), sid = randomUUID()
      await db.query("insert into auth.sessions (id, user_id, user_agent, ip, aal) values ($1, $2, 'Link', '127.0.0.1', 'aal1')", [sid, k.id])
      const t = ausstellen(k, sid, [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }], 'aal1')
      return `${ziel}#access_token=${t.access_token}&expires_at=${t.expires_at}&expires_in=3600&refresh_token=${t.refresh_token}&token_type=bearer&type=recovery`
    },
    adresse: `http://localhost:${port}`,
    /** Wie in Supabase unter Authentication → Add user */
    async kontoAnlegen(email, passwort) {
      const id = randomUUID()
      konten.set(email, { id, email, passwort, angelegt: new Date().toISOString() })
      await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
      return id
    },
    sql: async (text, werte) => (await db.query(text, werte)).rows,
    async beenden() { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); await db.close() },
  }
}
