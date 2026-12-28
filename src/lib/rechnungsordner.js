// Ausgangsrechnungen in Ordner ablegen (dieser Computer, Google Drive). Reine Logik mit Ordner-Griffen des Browsers, testbar.
// Grundsatz: nur Fehlendes schreiben, nie überschreiben, nie löschen.
export const ZIELE = [['lokal', 'Dieser Computer'], ['drive', 'Google Drive']]

/** Rechnungsnummer als Dateiname: ohne Schrägstriche und Sonderzeichen, die Windows oder Drive nicht mögen */
export const dateiname = (nr) => String(nr || '').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '')
/** 2026 / 2026-12 / RE-2026-0001.pdf */
export function ablageOrt(r) {
  const name = dateiname(r.rechnungsnr), tag = String(r.rechnungsdatum || '')
  if (!name || !/^\d{4}-\d{2}-\d{2}/.test(tag)) throw new Error('Rechnung ohne Nummer oder Datum.')
  return { ordner: [tag.slice(0, 4), tag.slice(0, 7)], pdf: `${name}.pdf`, xml: `${name}_xrechnung.xml` }
}

/** Alle Zeilen holen, auch wenn der Server je Abfrage nur einen Teil liefert. holen(von, bis) → Zeilen in fester Reihenfolge */
export async function seitenweise(holen, groesse = 1000) {
  const l = []
  for (;;) { const teil = await holen(l.length, l.length + groesse - 1); if (!teil.length) return l; l.push(...teil) }
}

const unter = async (wurzel, teile, anlegen) => { let d = wurzel; for (const t of teile) d = await d.getDirectoryHandle(t, { create: !!anlegen }); return d }
/** Dateien eines Monatsordners mit Größe. Leere Dateien zählen als fehlend: Da ist beim Schreiben etwas abgebrochen */
async function inhalt(wurzel, teile) {
  let d
  try { d = await unter(wurzel, teile) } catch (e) { if (e?.name === 'NotFoundError') return new Set(); throw e }
  const da = new Set()
  for await (const [name, h] of d.entries()) if (h.kind === 'file' && (await h.getFile()).size > 0) da.add(name)
  return da
}
const lesen = async (d, name) => new Uint8Array(await (await (await d.getFileHandle(name)).getFile()).arrayBuffer())
const gleich = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
async function schreiben(d, name, bytes) {
  const h = await d.getFileHandle(name, { create: true }), w = await h.createWritable()
  try { await w.write(bytes); await w.close() } catch (e) { await w.abort?.().catch(() => {}); throw e }
  if (!gleich(await lesen(d, name), bytes)) throw new Error('Datei wurde nicht vollständig geschrieben.')
}
/** Ordner weg, Recht entzogen, Platte voll: Dann hilft es nicht, es mit der nächsten Rechnung noch einmal zu versuchen */
export const ordnerKaputt = (e) => ['NotAllowedError', 'NotFoundError', 'QuotaExceededError', 'NoModificationAllowedError', 'InvalidStateError'].includes(e?.name)
export const ordnerFehler = (e) => ({ NotAllowedError: 'Der Zugriff auf den Ordner ist nicht erlaubt.', NotFoundError: 'Der Ordner ist nicht mehr da. Bitte neu wählen.', QuotaExceededError: 'Der Speicher ist voll.', NoModificationAllowedError: 'Der Ordner ist schreibgeschützt oder gerade gesperrt.' }[e?.name] || String(e?.message || e || 'Unbekannter Fehler').slice(0, 200))

/**
 * Alle Rechnungen mit allen Ordnern abgleichen.
 * ziele: [{ key, wurzel }], belege(r) → { pdf: Uint8Array, xml: Uint8Array | null }, ohneXml: Set der Rechnungen, für die es keine E-Rechnung geben kann.
 * gruendlich: vorhandene PDFs auch Byte für Byte mit dem abgelegten Original vergleichen (die E-Rechnung entsteht je App-Stand neu, da wäre ein Vergleich irreführend). Ergebnis je Ziel: { neu, da, abweichend, fehler }
 */
export async function abgleich({ ziele, rechnungen, belege, ohneXml = new Set(), gruendlich = false, fortschritt = () => {} }) {
  const erg = Object.fromEntries(ziele.map((z) => [z.key, { neu: 0, da: 0, abweichend: [], fehler: [], kaputt: null }])), ordner = new Map()
  const holen = async (z, o) => { const k = `${z.key}/${o.join('/')}`; if (!ordner.has(k)) ordner.set(k, await inhalt(z.wurzel, o)); return ordner.get(k) }
  let nr = 0
  for (const r of rechnungen) {
    fortschritt(++nr, rechnungen.length)
    let ort; try { ort = ablageOrt(r) } catch (e) { for (const z of ziele) erg[z.key].fehler.push({ nr: r.rechnungsnr || '?', text: e.message }); continue }
    const offen = []
    for (const z of ziele) {
      const x = erg[z.key]; if (x.kaputt) continue
      try {
        const da = await holen(z, ort.ordner), pdf = da.has(ort.pdf), xml = da.has(ort.xml)
        if (gruendlich || !pdf || (!xml && !ohneXml.has(r.id))) offen.push({ z, x, da, pdf, xml }); else x.da++
      } catch (e) { x.kaputt = ordnerFehler(e) }
    }
    if (!offen.length) continue
    let b; try { b = await belege(r) } catch (e) { for (const { x } of offen) x.fehler.push({ nr: r.rechnungsnr, text: ordnerFehler(e) }); continue }
    if (b.xml) ohneXml.delete(r.id); else ohneXml.add(r.id)
    for (const { z, x, da, pdf, xml } of offen) {
      try {
        const d = await unter(z.wurzel, ort.ordner, true); let neu = false
        for (const [name, bytes, gibt] of [[ort.pdf, b.pdf, pdf], [ort.xml, b.xml, xml]]) {
          if (!bytes) continue
          if (!gibt) { await schreiben(d, name, bytes); da.add(name); neu = true } else if (gruendlich && name === ort.pdf && !gleich(await lesen(d, name), bytes)) x.abweichend.push(name)
        }
        if (neu) x.neu++; else x.da++
      } catch (e) { if (ordnerKaputt(e)) x.kaputt = ordnerFehler(e); else x.fehler.push({ nr: r.rechnungsnr, text: ordnerFehler(e) }) }
    }
  }
  return erg
}
