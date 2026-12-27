import { adresseOk, icsLesen } from './ics.js'

const TAG = 86400000
export const GROESSTE = 8 * 1024 * 1024

/** Antwort lesen und abbrechen, sobald sie zu groß wird */
async function begrenzt(antwort) {
  const teile = [], leser = antwort.body?.getReader()
  if (!leser) return ''
  for (let n = 0; ;) {
    const { done, value } = await leser.read()
    if (done) break
    n += value.length
    if (n > GROESSTE) { await leser.cancel().catch(() => {}); throw new Error('Der Kalender ist zu groß.') }
    teile.push(value)
  }
  return new Blob(teile).text()
}

/** Ein Kalender → Termine. Die Adresse ist geheim: Sie steht in keiner Fehlermeldung */
export async function einKalender(adresse, holen, jetzt = Date.now(), frist = 20000) {
  if (!adresseOk(adresse)) throw new Error('Die Adresse ist keine iCal-Adresse von Google.')
  let a
  // Umleitungen folgt der Server nicht: Sonst ließe er sich an andere Adressen schicken
  try { a = await holen(adresse, { redirect: 'manual', signal: AbortSignal.timeout(frist), headers: { accept: 'text/calendar' } }) } catch { throw new Error('Google antwortet gerade nicht.') }
  if (!a.ok) { await a.body?.cancel().catch(() => {}); throw new Error([403, 404].includes(a.status) ? 'Google kennt diese Adresse nicht (mehr). Bitte die Privatadresse neu kopieren.' : `Google meldet einen Fehler (${a.status}).`) }
  let t
  try { t = await begrenzt(a) } catch (e) { throw /zu groß/.test(e.message) ? e : new Error('Die Verbindung zu Google ist abgebrochen.') }
  return icsLesen(t, jetzt - 45 * TAG, jetzt + 400 * TAG, { jetzt })
}

/** Alle fälligen Kalender. Einer, der nicht geht, hält die anderen nicht auf */
export async function abrufenAlle({ db, holen, jetzt }) {
  const { data, error } = await db.rpc('kalender_faellig', { p_sekunden: 60 })
  if (error) throw new Error(error.message)
  const l = await Promise.all((data || []).map(async (k) => {
    let termine = null, fehler = null
    try { termine = await einKalender(k.adresse, holen, jetzt) } catch (e) { fehler = String(e?.message || e) }
    const r = await db.rpc('kalender_ablegen', { p_quelle: k.id, p_termine: termine, p_fehler: fehler })
    // Auch ein Fehler beim Speichern muss sichtbar sein, sonst sieht ein alter Stand aus wie ein frischer
    if (r.error && !fehler) { console.error('kalender_ablegen', r.error.code || ''); await db.rpc('kalender_ablegen', { p_quelle: k.id, p_termine: null, p_fehler: 'Die Termine ließen sich nicht speichern. Es gilt der letzte Stand.' }) }
    return { ok: !fehler && !r.error, anzahl: r.data || 0 }
  }))
  return { kalender: l.length, termine: l.reduce((s, x) => s + x.anzahl, 0), fehler: l.filter((x) => !x.ok).length }
}
