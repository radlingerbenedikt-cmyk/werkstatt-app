// Gewählte Datei prüfen, bevor irgendetwas damit passiert: leer, zu groß, falsche Sorte. Meldungen sagen, was zu tun ist.

const MB = 1024 * 1024
export const GRENZE = { tabelle: 20 * MB, konto: 20 * MB, erechnung: 20 * MB, beleg: 10 * MB }
const groesse = (n) => `${(n / MB).toFixed(1).replace('.', ',')} MB`

/** Was steckt wirklich drin? Die Endung im Namen kann falsch sein. */
export function sorte(b) {
  const ist = (...x) => x.every((v, i) => b[i] === v)
  if (ist(0x25, 0x50, 0x44, 0x46)) return 'pdf'
  if (ist(0x50, 0x4b, 0x03, 0x04)) return 'zip'                       // auch .xlsx und .ods
  if (ist(0xd0, 0xcf, 0x11, 0xe0)) return 'xls'
  if (ist(0xff, 0xd8, 0xff) || ist(0x89, 0x50, 0x4e, 0x47) || ist(0x47, 0x49, 0x46, 0x38)) return 'bild'
  if (ist(0xff, 0xfe) || ist(0xfe, 0xff)) return 'text'               // UTF-16, z. B. „Unicode-Text“ aus Excel
  return b.subarray(0, 4096).includes(0) ? 'unbekannt' : 'text'
}

const EXCEL = 'Das ist eine Excel-Datei oder ein ZIP. Bitte in Excel „Speichern unter“ → „CSV (Trennzeichen-getrennt)“ wählen und die CSV nehmen.'
const FALSCH = {
  tabelle: { zip: EXCEL, xls: EXCEL, pdf: 'Das ist ein PDF. Hier wird eine CSV-Tabelle gebraucht.', bild: 'Das ist ein Bild. Hier wird eine CSV-Tabelle gebraucht.' },
  konto: {
    zip: 'Das ist eine ZIP- oder Excel-Datei. Ein ZIP von der Bank bitte erst entpacken und die XML-Datei darin wählen.',
    xls: EXCEL, pdf: 'Das ist ein PDF. Bitte im Online-Banking den Kontoauszug als CAMT (XML) oder CSV herunterladen.', bild: 'Das ist ein Bild. Gebraucht wird der Kontoauszug als CAMT (XML) oder CSV.',
  },
  erechnung: { zip: 'Das ist eine ZIP- oder Excel-Datei. Bitte erst entpacken und die XML oder das PDF darin wählen.', xls: 'Das ist eine Excel-Datei. Gebraucht wird die E-Rechnung als XML oder PDF.', bild: 'Das ist ein Bild. Gebraucht wird die E-Rechnung als XML oder PDF.' },
  beleg: { zip: 'Das ist eine ZIP- oder Excel-Datei. Gebraucht wird ein PDF oder ein Foto.', xls: 'Das ist eine Excel-Datei. Gebraucht wird ein PDF oder ein Foto.', text: 'Die Datei ist kein PDF und kein Foto.' },
}

/** Datei → Bytes, oder ein Fehler mit klarer Ansage. zweck: tabelle | konto | erechnung | beleg */
export async function dateiLesen(datei, zweck) {
  if (!datei.size) throw new Error('Die Datei ist leer. Bitte noch einmal herunterladen oder exportieren.')
  if (datei.size > GRENZE[zweck]) throw new Error(`Die Datei ist zu groß (${groesse(datei.size)}, erlaubt sind ${GRENZE[zweck] / MB} MB). Bitte in kleinere Teile aufteilen.`)
  let bytes
  try { bytes = new Uint8Array(await datei.arrayBuffer()) } catch {
    throw new Error('Die Datei ließ sich nicht öffnen. Liegt sie noch in der Cloud oder wurde sie verschoben? Bitte neu auswählen.')
  }
  const s = sorte(bytes)
  if (FALSCH[zweck][s]) throw new Error(FALSCH[zweck][s])
  if (s === 'unbekannt' && zweck !== 'beleg') throw new Error('Die Datei ist beschädigt oder hat ein Format, das hier nicht passt.')
  return bytes
}
