/**
 * Neuen Eintrag anlegen, ohne dass ein zweiter Versuch ihn verdoppelt.
 * Reißt das Netz ab, nachdem die Datenbank gespeichert hat, sieht das am Gerät wie ein Fehler aus. Darum vergibt die App die
 * Kennung selbst und behält sie bis zum Erfolg: Der nächste Versuch findet den Eintrag und übernimmt nur, was inzwischen anders eingegeben ist.
 * db = { finden(id), einfuegen(werte), aendern(id, werte) }
 */
export function neuAnleger(db, kennung = () => crypto.randomUUID()) {
  let id = null
  const anlegen = async (werte) => {
    const nochmal = id !== null
    id ??= kennung()
    const da = nochmal && await db.finden(id)
    const r = da ? await db.aendern(id, werte) : await db.einfuegen({ id, ...werte })
    id = null
    return r
  }
  anlegen.laeuft = () => id !== null   // ein Versuch ist schon hinausgegangen und kann angekommen sein
  return anlegen
}
