// Eigene Etikettenvorlagen: gemeinsam in der Datenbank. Fehlt die Tabelle dort noch (Migration 100), merkt sie sich das Gerät.
import { vorlagenLesen } from './etiketten.js'

const gleich = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
const ohneTabelle = (e) => ['PGRST205', '42P01'].includes(e?.code)
const nachName = (l) => l.sort((a, b) => a.name.localeCompare(b.name, 'de'))

/** speicher: { lesen(), schreiben(liste) } auf diesem Gerät. → { gemeinsam, liste }, „hier: true“ = liegt nur auf diesem Gerät */
export async function vorlagenLaden(supabase, speicher) {
  const hier = vorlagenLesen(speicher.lesen()).map((v) => ({ ...v, hier: true }))
  const { data, error } = await supabase.from('etikett_vorlage').select('id, name, text, qr, format').eq('aktiv', true).order('name')
  if (ohneTabelle(error)) return { gemeinsam: false, liste: nachName(hier) }
  if (error) throw new Error(error.message)
  const da = data.flatMap((v) => vorlagenLesen([v]).map((x) => ({ ...x, id: v.id })))
  return { gemeinsam: true, liste: nachName([...da, ...hier.filter((h) => !da.some((v) => gleich(v.name, h.name)))]) }
}

const hierWeg = (speicher, name) => { const l = vorlagenLesen(speicher.lesen()), rest = l.filter((v) => !gleich(v.name, name)); if (rest.length < l.length) speicher.schreiben(rest) }

/** Gleicher Name wird überschrieben. Eine Vorlage, die nur hier lag, zieht dabei in die Datenbank um. */
export async function vorlageSichern(supabase, speicher, stand, { name, text, qr, format }) {
  const neu = { name, text, qr, format }
  if (!stand.gemeinsam) return speicher.schreiben(nachName([...vorlagenLesen(speicher.lesen()).filter((v) => !gleich(v.name, name)), neu]))
  const alt = stand.liste.find((v) => v.id && gleich(v.name, name))
  const { data, error } = alt ? await supabase.from('etikett_vorlage').update(neu).eq('id', alt.id).eq('aktiv', true).select('id') : await supabase.from('etikett_vorlage').insert(neu).select('id')
  if (error?.code === '23505') throw new Error(`Eine Vorlage „${name}“ hat gerade jemand anders angelegt. Bitte die Etiketten neu öffnen.`)
  if (error) throw new Error(error.message)
  if (!data.length) throw new Error('Diese Vorlage hat gerade jemand anders gelöscht. Bitte die Etiketten neu öffnen.')
  hierWeg(speicher, name)
}

export async function vorlageAusblenden(supabase, speicher, v) {
  if (v.id) {
    const { error } = await supabase.from('etikett_vorlage').update({ aktiv: false }).eq('id', v.id).select('id')
    if (error) throw new Error(error.message)
  }
  hierWeg(speicher, v.name)
}
