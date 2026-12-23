/**
 * Eine Störung darf nie wie „nichts vorhanden“ aussehen. Nur wenn es die Tabelle oder Funktion in der Datenbank
 * noch gar nicht gibt (Migration fehlt), ist ein leerer Ersatz richtig.
 */
export const gibtEsNicht = (e) => /PGRST20[25]|does not exist|schema cache/i.test(`${e?.code || ''} ${e?.message || ''}`)

/** Wichtige Angabe: bei einer Störung Fehler zeigen, Ersatz nur wenn die Migration fehlt */
export const falls = (abfrage, ersatz) => abfrage.catch((e) => { if (gibtEsNicht(e)) return ersatz; throw e })

/** Nebenangabe: Die Seite geht auch ohne, muss aber sagen, was fehlt. Liefert [holen, fehlt] */
export function mitLuecken() {
  const fehlt = []
  return [(abfrage, ersatz, name) => abfrage.catch((e) => { if (!gibtEsNicht(e) && !fehlt.includes(name)) fehlt.push(name); return ersatz }), fehlt]
}
