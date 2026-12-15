// Erzeugt die Rechte-Liste für supabase/migrations/055_rechte_ausdruecklich.sql.
// Quelle: Testdatenbank mit dem früheren Supabase-Standard ('alt') nach den Migrationen bis 054 –
// genau der Stand, mit dem die App jahrelang lief (inkl. aller bewussten Sperren, z. B. GoBD).
// Aufruf: node scripts/rechte-erzeugen.mjs > /tmp/rechte.sql
import { frischeDatenbank } from './pglite-db.mjs'

export const ROLLEN = ['anon', 'authenticated', 'service_role']

/** Tatsächlich wirksame Rechte aller Objekte in public (für Erzeugung und Vergleich) */
export async function rechteStand(db) {
  await db.exec('set search_path = pg_catalog')   // Funktionsnamen vollständig mit Schema ausgeben
  const r = await db.query(`
    with rollen(rolle) as (select unnest($1::text[])),
    rel as (
      select c.oid, c.relkind, format('public.%I', c.relname) as name from pg_class c
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v','m','S')),
    tab as (
      select 'tabelle' art, r.name, ro.rolle, p.priv
        from rel r cross join rollen ro
        cross join unnest(case when r.relkind = 'S' then array['USAGE','SELECT','UPDATE']
                               else array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] end) p(priv)
       where case when r.relkind = 'S' then has_sequence_privilege(ro.rolle, r.oid, p.priv)
                  else has_table_privilege(ro.rolle, r.oid, p.priv) end),
    spalte as (
      select 'spalte' art, r.name || format('(%I)', a.attname) name, ro.rolle, p.priv
        from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
        cross join rollen ro cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) p(priv)
       where r.relkind <> 'S' and has_column_privilege(ro.rolle, r.oid, a.attnum, p.priv)
         and not has_table_privilege(ro.rolle, r.oid, p.priv)),
    fn as (
      select 'funktion' art, p.oid::regprocedure::text name, ro.rolle, 'EXECUTE' priv
        from pg_proc p cross join rollen ro
       where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
         and has_function_privilege(ro.rolle, p.oid, 'EXECUTE'))
    select * from tab union all select * from spalte union all select * from fn
    order by 1, 2, 3, 4`, [ROLLEN])
  await db.exec('reset search_path')
  return r.rows
}

/** Rechte, die über die API nie gebraucht werden: nur service_role behält sie */
export const NIE_FUER_API = ['TRUNCATE', 'TRIGGER', 'REFERENCES']

export function grantsAus(stand) {
  const gruppen = new Map()
  for (const z of stand) {
    if (z.rolle !== 'service_role' && NIE_FUER_API.includes(z.priv)) continue
    const k = `${z.art}|${z.name}|${z.rolle}`
    if (!gruppen.has(k)) gruppen.set(k, { ...z, privs: [] })
    gruppen.get(k).privs.push(z.priv)
  }
  const zeilen = []
  for (const g of gruppen.values()) {
    if (g.art === 'funktion') zeilen.push(`grant execute on function ${g.name} to ${g.rolle};`)
    else if (g.art === 'tabelle') zeilen.push(`grant ${g.privs.join(', ').toLowerCase()} on ${g.name} to ${g.rolle};`)
    else {
      const [, tab, spalte] = /^(.*)\((.*)\)$/.exec(g.name)
      zeilen.push(`grant ${g.privs.map((p) => `${p.toLowerCase()} (${spalte})`).join(', ')} on ${tab} to ${g.rolle};`)
    }
  }
  return zeilen
}

if (process.argv[1]?.endsWith('rechte-erzeugen.mjs')) {
  const db = await frischeDatenbank({ bis: '054_zzz', rechte: 'alt' })
  const zeilen = grantsAus(await rechteStand(db))
  console.log(zeilen.map((z) => '  ' + z).join('\n'))
  console.error(`${zeilen.length} Rechte-Zeilen`)
  await db.close()
}
