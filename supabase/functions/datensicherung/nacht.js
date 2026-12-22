/**
 * Nachtsicherung in kleinen Schritten.
 *
 * Supabase beendet eine Funktion nach 2 Sekunden Rechenzeit oder 256 MB Speicher, ohne dass sie noch etwas melden kann.
 * Deshalb macht jeder Aufruf nur ein Stück und merkt sich den Stand in der Datenbank (Migration 076). Der Zeitplan ruft nachts
 * alle zwei Minuten auf. Bricht ein Aufruf ab, macht der nächste dort weiter, mit kleineren Stücken.
 *
 * Ablage je Nacht: saetze/<Zeitpunkt>/0001.wbak … und zuletzt inhalt.wbak. Erst damit gilt der Satz als vollständig.
 * Fotos und Belege liegen einmal unter anlagen/ und belege/, benannt nach ihrer Prüfsumme.
 */
import { MIN_PASSWORT, bloecke, geheimschluessel, packen, sha256 } from './kern.js'
import { s3 } from '../_shared/s3.js'

/** Speicher außer Haus aus den Secrets. Unvollständig oder ohne Passwort geht nichts hinaus, dafür kommt eine Meldung. */
export function ausserHaus(env, passwort) {
  const namen = ['ADRESSE', 'BUCKET', 'ID', 'SCHLUESSEL'].map((n) => 'SICHERUNG_S3_' + n)
  const fehlt = namen.filter((n) => !env(n))
  if (fehlt.length === namen.length) return {}
  if (fehlt.length) return { externFehler: `Kopie außer Haus: ${fehlt.join(', ')} fehlt.` }
  if ((passwort || '').length < MIN_PASSWORT) return { externFehler: `Kopie außer Haus: SICHERUNG_PASSWORT braucht mindestens ${MIN_PASSWORT} Zeichen. Unverschlüsselt geht nichts hinaus.` }
  const [adresse, bucket, id, geheim] = namen.map(env)
  try { return { extern: s3({ adresse, bucket, id, geheim, region: env('SICHERUNG_S3_REGION') }) } } catch (e) { return { externFehler: `Kopie außer Haus: ${e.message}` } }
}

let gemerkt = null   // Der Schlüssel kostet Rechenzeit: für den nächsten Aufruf derselben Instanz behalten
async function schluesselFuer(passwort, salz) {
  if (!passwort) return null
  if (gemerkt?.passwort !== passwort || gemerkt.salz !== salz) gemerkt = { passwort, salz, s: geheimschluessel(passwort, Uint8Array.from(salz.match(/../g), (x) => parseInt(x, 16))) }
  return gemerkt.s
}

/**
 * Ein Aufruf. schritt: Datenbankfunktion sicherung_nacht; intern/extern: { schreiben(name, bytes) }, intern auch loeschen(namen).
 * @param {{ schritt: (name: string, p?: Record<string, any>) => Promise<any>, intern: any, extern?: any, externFehler?: string | null,
 *   belegLaden: (name: string) => Promise<Uint8Array>, passwort?: string | null, tage?: number, neu?: boolean, menge?: number, sekunden?: number }} o
 */
export async function nachtlauf({ schritt, intern, extern = null, externFehler = null, belegLaden, passwort = null, tage = 90, neu = false, menge = 4e6, sekunden = 50 }) {
  const ende = Date.now() + sekunden * 1000
  const lauf = await schritt('holen', { extern: !!(extern || externFehler), neu })
  if (!lauf.id) return { ok: !lauf.fehler, fertig: false, ...lauf }   // fertig, gerade in Arbeit oder nach vielen Abbrüchen aufgegeben
  const s = { phase: 'erfassen', runden: 0, anlauf: 1, teile: [], zahl: {}, ohne: [], aussen: !!extern, warnung: externFehler, ...lauf.stand }
  const schluessel = await schluesselFuer(passwort, lauf.salz)
  const anlagenZiel = extern || externFehler ? 'extern' : 'intern'
  let rest = menge / 2 ** (lauf.versuche - 1)   // Rechenaufwand, gemessen in Bytes; nach jedem Abbruch halb so viel
  let satz

  const speichern = (mehr = {}) => schritt('speichern', { id: lauf.id, stand: s, ...mehr })
  const ablegen = async (name, inhalt, ziele, dicht = false) => {
    const bytes = await packen(inhalt, schluessel, dicht)
    for (const z of ziele) {
      try { await (z === 'extern' ? extern : intern).schreiben(`${name}.wbak`, bytes) } catch (e) { throw Object.assign(e, { extern: z === 'extern' }) }
    }
    return bytes
  }
  const teil = async (name, inhalt) => {
    const bytes = await ablegen(`${s.ordner}/${name}`, inhalt, s.aussen ? ['intern', 'extern'] : ['intern'])
    return { name, bytes: bytes.length, sha256: await sha256(bytes) }
  }

  // Jede Phase liefert ihren Aufwand und schaltet am Ende auf die nächste
  const phasen = {
    async erfassen() {
      if (!await schritt('erfassen', { bytes: 10e6 }) || ++s.runden > 500) s.phase = 'daten'
      return 0
    },
    async daten() {
      const seite = await schritt('seite', { ab: s.ab || null, seit: s.seit || null, bytes: Math.round(Math.min(Math.max(rest, 25e4), 2e6)) })
      // Während der Sicherung wurde gearbeitet: Zusammengehöriges könnte auseinandergerissen sein, also noch einmal von vorn
      if (seite.geaendert && s.anlauf < 3) Object.assign(s, { anlauf: s.anlauf + 1, ab: null, seit: null, ordner: null, teile: [], zahl: {} })
      else {
        s.seit ||= seite.jetzt
        s.ordner ||= `saetze/${seite.jetzt.slice(0, 19).replaceAll(':', '')}-${lauf.id}-${s.anlauf}`
        s.teile.push(await teil(String(s.teile.length + 1).padStart(4, '0'), seite.text))
        for (const b of bloecke(seite.text)) s.zahl[b.tabelle] = (s.zahl[b.tabelle] || 0) + b.zeilen.length
        s.ab = seite.weiter
        s.geaendert = !!seite.geaendert
        if (!s.ab) s.phase = 'verzeichnis'
      }
      return seite.text.length
    },
    async verzeichnis() {
      const { '~belege': belege = 0, ...zahl } = s.zahl
      const tabellen = Object.entries(zahl).map(([name, datensaetze]) => ({ name, datensaetze }))
      const datensaetze = tabellen.reduce((n, t) => n + t.datensaetze, 0)
      const m = await teil('inhalt', JSON.stringify({ format: 'werkstatt-sicherung', version: 3, art: 'automatisch', ordner: s.ordner, erstellt_am: s.seit, firma: lauf.firma, geaendert: s.geaendert, tabellen, datensaetze, belege, teile: s.teile }))
      satz = { datei: s.ordner, bytes: s.teile.reduce((n, t) => n + t.bytes, m.bytes), tabellen: tabellen.length, datensaetze, sha256: m.sha256, verschluesselt: !!schluessel, ausser_haus: s.aussen }
      Object.assign(s, { phase: 'anlagen', teile: [], zahl: {} })
      return 0
    },
    async anlagen() {
      if (anlagenZiel === 'extern' && !s.aussen) { s.phase = 'aufraeumen'; return 0 }
      if (!s.ziel) {
        s.ziel = await sha256([anlagenZiel === 'extern' && extern.ort, schluessel?.kennung].join())
        await schritt('ziel', { ziel: anlagenZiel, kennung: s.ziel })
      }
      let n = 0
      const liste = await schritt('anlagen', { ziel: anlagenZiel, bytes: Math.round(Math.min(Math.max(rest * 4, 25e4), 2e6)) })
      for (const a of liste) {
        await ablegen(a.objekt, a.inhalt, [anlagenZiel], /^(data:|[\w+/]{100})/.test(a.inhalt))   // Bilder und Base64 lassen sich kaum verkleinern
        n += a.inhalt.length
      }
      if (liste.length) await schritt('erledigt', { ziel: anlagenZiel, objekte: liste.map((a) => a.objekt) })
      const belege = liste.length || anlagenZiel === 'intern' ? [] : await schritt('belege', { ohne: s.ohne })
      for (const b of belege) {
        let inhalt
        try { inhalt = await belegLaden(b.name) } catch { s.ohne.push(b.objekt); continue }   // ein kaputter Beleg hält die anderen nicht auf
        await ablegen(b.objekt, inhalt, ['extern'], true)
        await schritt('erledigt', { ziel: 'extern', objekte: [b.objekt] })
        n += inhalt.length
        if (n > rest * 4) break
      }
      if (!liste.length && !belege.length) {
        if (s.ohne.length) s.warnung ||= `${s.ohne.length} Belege ließen sich nicht lesen und fehlen in der Kopie außer Haus.`
        s.phase = 'aufraeumen'
      }
      return n / 4   // ohne Verkleinern viel weniger Rechenarbeit
    },
    async aufraeumen() {
      const weg = await schritt('aufraeumen', { tage, ziel: anlagenZiel })
      if (weg.length) await intern.loeschen(weg)
      s.phase = 'fertig'
      return 0
    },
  }

  try {
    while (s.phase !== 'fertig' && rest > 0 && Date.now() < ende) {
      satz = null
      rest -= await phasen[s.phase]()
      await speichern(satz ? { satz } : {})
    }
    const fertig = s.phase === 'fertig'
    if (fertig && s.warnung) await schritt('fehler', { id: lauf.id, text: s.warnung, sofort: true })
    await speichern({ frei: true, fertig, ...(fertig && !s.warnung && { fehler: null }) })
    return { ok: true, fertig, phase: s.phase, ausser_haus: s.aussen, ...(s.warnung && { fehler: s.warnung }) }
  } catch (e) {
    // Der Speicher außer Haus streikt dauerhaft: Die Sicherung bei Supabase soll trotzdem fertig werden
    if (e.extern && lauf.versuche >= 3) {
      Object.assign(s, { aussen: false, warnung: `Kopie außer Haus: ${e.message}` })
      await speichern({ frei: true })
      await schritt('fehler', { id: lauf.id, text: s.warnung, sofort: true })
    } else await schritt('fehler', { id: lauf.id, text: e.message || String(e) })
    throw e
  }
}
