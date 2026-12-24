// Fragen mehrere Teile einer Seite gleichzeitig dasselbe, geht nur eine Anfrage hinaus. Alle bekommen die Antwort, jeder seine eigene Kopie.
// Gemerkt wird nichts: Ist die Antwort da, fragt der Nächste wieder frisch.
const laufend = new Map()
export async function gemeinsam(schluessel, holen) {
  if (!laufend.has(schluessel)) {
    const p = Promise.resolve().then(holen)
    laufend.set(schluessel, p)
    const fertig = () => laufend.delete(schluessel)
    p.then(fertig, fertig)
  }
  return structuredClone(await laufend.get(schluessel))
}
