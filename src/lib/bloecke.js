// Große Listen blockweise speichern, so dass ein zweiter Versuch nach einem Abbruch dort weitermacht, wo der erste aufgehört hat.

/**
 * liste: Einträge, die sich ihren Stand merken (id, gespeichert). db = { vorhandene(ids) → [id], einfuegen(zeilen) }.
 * Die Kennung vergibt die App vorher: So erkennt der zweite Versuch auch einen Block, der ankam, dessen Antwort aber verloren ging.
 */
export async function blockweise(liste, zeile, db, { block = 100, fortschritt = () => {}, neueId = () => crypto.randomUUID() } = {}) {
  const offen = liste.filter((x) => !x.gespeichert)
  for (let i = 0; i < offen.length; i += block) {
    fortschritt(i, offen.length)
    const teil = offen.slice(i, i + block)
    const da = new Set(teil.some((x) => x.versucht) ? await db.vorhandene(teil.map((x) => x.id)) : [])
    for (const x of teil) { x.id ??= neueId(); x.versucht = true }
    const fehlt = teil.filter((x) => !da.has(x.id))
    if (fehlt.length) await db.einfuegen(fehlt.map((x) => ({ ...zeile(x), id: x.id })))
    for (const x of teil) x.gespeichert = true
  }
  return liste.filter((x) => x.gespeichert).length
}

/** Bestand auf den Wert der Datei bringen: Es zählt der Bestand von jetzt, ein zweiter Versuch bucht deshalb nichts doppelt. */
export const bestandsDifferenz = (ziel, jetzt) => Math.round((Number(ziel) - Number(jetzt || 0)) * 1000) / 1000
