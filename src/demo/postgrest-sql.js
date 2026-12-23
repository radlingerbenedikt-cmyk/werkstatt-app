// Übersetzt die PostgREST-Anfragen der App in SQL. Genutzt von der Demo (pgrest.js) und vom
// nachgebauten Supabase für die Praxistests (tests/praxis/supabase-nachbau.mjs).

const NAME = /^[a-z_][a-z0-9_]*$/
const id = (n) => {
  if (!NAME.test(n)) throw new Error(`Ungültiger Name: ${n}`)
  return `"${n}"`
}

export async function ladeMeta(db) {
  const fks = (await db.query(`
    select c.conrelid::regclass::text as von, c.confrelid::regclass::text as nach, a.attname as spalte
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace`)).rows
  const funcs = Object.fromEntries((await db.query(`
    select p.proname, p.proretset, t.typtype
      from pg_proc p join pg_type t on t.oid = p.prorettype
     where p.pronamespace = 'public'::regnamespace`)).rows.map((f) => [f.proname, f]))
  return { fks, funcs }
}

/** Abfrage mit Zeitmessung – langsame Abfragen in der Konsole melden */
async function zeitQuery(db, sql, params) {
  const t0 = performance.now()
  const r = await db.query(sql, params)
  const ms = performance.now() - t0
  if (ms > 400) console.warn(`[demo] langsame Abfrage ${Math.round(ms)} ms:`, sql.slice(0, 300))
  return r
}

/* ---------- PostgREST-Syntax → SQL ---------- */

function splitTop(s) {
  const out = []
  let tiefe = 0
  let quote = false
  let akt = ''
  for (const c of s) {
    if (c === '"') quote = !quote
    if (!quote && c === '(') tiefe++
    if (!quote && c === ')') tiefe--
    if (!quote && tiefe === 0 && c === ',') { out.push(akt.trim()); akt = ''; continue }
    akt += c
  }
  if (akt.trim()) out.push(akt.trim())
  return out
}

const unquote = (v) => (v.length >= 2 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v)

function bedingung(alias, spalte, ausdruck, params) {
  let neg = false
  let e = ausdruck
  if (e.startsWith('not.')) { neg = true; e = e.slice(4) }
  const punkt = e.indexOf('.')
  const op = e.slice(0, punkt)
  const wert = e.slice(punkt + 1)
  const col = `${alias}.${id(spalte)}`
  const p = (v) => { params.push(v); return `$${params.length}` }
  let sql
  switch (op) {
    case 'eq': sql = `${col} = ${p(unquote(wert))}`; break
    case 'neq': sql = `${col} <> ${p(unquote(wert))}`; break
    case 'gt': sql = `${col} > ${p(unquote(wert))}`; break
    case 'gte': sql = `${col} >= ${p(unquote(wert))}`; break
    case 'lt': sql = `${col} < ${p(unquote(wert))}`; break
    case 'lte': sql = `${col} <= ${p(unquote(wert))}`; break
    case 'like': sql = `${col}::text like ${p(unquote(wert).replace(/\*/g, '%'))}`; break
    case 'ilike': sql = `${col}::text ilike ${p(unquote(wert).replace(/\*/g, '%'))}`; break
    case 'is': {
      const w = wert.toLowerCase()
      if (!['null', 'true', 'false'].includes(w)) throw new Error('is: ' + wert)
      sql = `${col} is ${w}`
      break
    }
    case 'in': {
      const liste = splitTop(wert.replace(/^\(/, '').replace(/\)$/, '')).map(unquote)
      sql = `${col}::text = any(${p(liste)}::text[])`
      break
    }
    default: throw new Error(`Filter "${op}" im Demo nicht unterstützt`)
  }
  return neg ? `not (${sql})` : sql
}

function where(alias, params, sp) {
  const teile = []
  for (const [k, v] of sp.entries()) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue
    if (k === 'or') {
      const innen = v.replace(/^\(/, '').replace(/\)$/, '')
      const oder = splitTop(innen).map((t) => {
        const i = t.indexOf('.')
        return bedingung(alias, t.slice(0, i), t.slice(i + 1), params)
      })
      teile.push(`(${oder.join(' or ')})`)
    } else {
      teile.push(bedingung(alias, k, v, params))
    }
  }
  return teile.length ? `where ${teile.join(' and ')}` : ''
}

function spalten(alias, liste) {
  return liste.map((c) => (c === '*' ? `${alias}.*` : `${alias}.${id(c)}`)).join(', ')
}

/** select-Parameter inkl. Einbettung (kunde(*), positionen(menge, preis)) */
function selectListe(meta, tabelle, alias, select) {
  const teile = splitTop(select || '*')
  const out = []
  for (const t of teile) {
    const m = t.match(/^([a-z_][a-z0-9_]*)\((.*)\)$/)
    if (!m) { out.push(t === '*' ? `${alias}.*` : `${alias}.${id(t)}`); continue }
    const [, ziel, innen] = m
    const cols = spalten('e0', splitTop(innen || '*'))
    const zuEins = meta.fks.find((f) => f.von === tabelle && f.nach === ziel)
    const zuViele = meta.fks.find((f) => f.von === ziel && f.nach === tabelle)
    if (zuEins) {
      out.push(`(select row_to_json(e) from (select ${cols} from ${id(ziel)} e0 where e0.id = ${alias}.${id(zuEins.spalte)}) e) as ${id(ziel)}`)
    } else if (zuViele) {
      out.push(`(select coalesce(json_agg(e), '[]'::json) from (select ${cols} from ${id(ziel)} e0 where e0.${id(zuViele.spalte)} = ${alias}.id) e) as ${id(ziel)}`)
    } else {
      throw new Error(`Keine Beziehung ${tabelle} → ${ziel}`)
    }
  }
  return out.join(', ')
}

function orderBy(alias, order) {
  if (!order) return ''
  return 'order by ' + order.split(',').map((o) => {
    const [col, ...mods] = o.split('.')
    let s = `${alias}.${id(col)}`
    if (mods.includes('desc')) s += ' desc'
    if (mods.includes('asc')) s += ' asc'
    if (mods.includes('nullsfirst')) s += ' nulls first'
    if (mods.includes('nullslast')) s += ' nulls last'
    return s
  }).join(', ')
}

export const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

// Listen aus Text/Zahlen → PostgreSQL-Array (text[]), alles andere Objektartige → JSON
const sqlWert = (v) => {
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object')) return v
  return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
}

export async function tabelle(db, meta, method, tab, sp, headers, body) {
  const params = []
  const einzeln = (headers.get('accept') || '').includes('vnd.pgrst.object')
  const mitRueckgabe = (headers.get('prefer') || '').includes('return=representation')
  const sel = (quelle) => `select coalesce(json_agg(r), '[]'::json) as j from (select ${selectListe(meta, tab, 't', sp.get('select'))} from ${quelle} t ${method === 'GET' ? where('t', params, sp) : ''} ${method === 'GET' ? orderBy('t', sp.get('order')) : ''} ${sp.get('limit') ? 'limit ' + Number(sp.get('limit')) : ''} ${sp.get('offset') ? 'offset ' + Number(sp.get('offset')) : ''}) r`

  let sql
  if (method === 'GET') {
    sql = sel(id(tab))
  } else if (method === 'POST') {
    const zeilen = Array.isArray(body) ? body : [body]
    const cols = [...new Set(zeilen.flatMap((z) => Object.keys(z)))]
    const values = zeilen.map((z) => '(' + cols.map((c) => {
      if (!(c in z)) return 'default'
      params.push(sqlWert(z[c]))
      return `$${params.length}`
    }).join(', ') + ')').join(', ')
    sql = `with x as (insert into ${id(tab)} (${cols.map(id).join(', ')}) values ${values} returning *) ${sel('x')}`
  } else if (method === 'PATCH') {
    const sets = Object.entries(body).map(([k, v]) => { params.push(sqlWert(v)); return `${id(k)} = $${params.length}` })
    sql = `with x as (update ${id(tab)} as t set ${sets.join(', ')} ${where('t', params, sp)} returning t.*) ${sel('x')}`
  } else if (method === 'DELETE') {
    sql = `with x as (delete from ${id(tab)} as t ${where('t', params, sp)} returning t.*) ${sel('x')}`
  } else {
    throw new Error('Methode ' + method)
  }

  const rows = (await zeitQuery(db, sql, params)).rows[0].j
  if (method !== 'GET' && !mitRueckgabe) {
    const antwort = json(method === 'POST' ? 201 : 204)
    if ((headers.get('prefer') || '').includes('count=exact')) antwort.headers.set('content-range', `*/${rows.length}`)
    return antwort
  }
  if (einzeln) {
    if (rows.length !== 1) {
      return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `${rows.length} rows`, hint: null })
    }
    return json(200, rows[0])
  }
  return json(method === 'POST' ? 201 : 200, rows)
}

export async function rpc(db, meta, name, args) {
  const f = meta.funcs[name]
  if (!f) throw new Error(`Funktion ${name} existiert nicht`)
  const params = []
  const argSql = Object.entries(args || {}).map(([k, v]) => { params.push(sqlWert(v)); return `${id(k)} => $${params.length}` }).join(', ')
  const aufruf = `${id(name)}(${argSql})`
  let sql
  if (f.proretset) sql = `select coalesce(json_agg(x), '[]'::json) as j from ${aufruf} x`
  else if (f.typtype === 'c') sql = `select row_to_json(x) as j from ${aufruf} x`
  else sql = `select to_json(${aufruf}) as j`
  const r = (await zeitQuery(db, sql, params)).rows[0].j
  return json(200, r)
}

