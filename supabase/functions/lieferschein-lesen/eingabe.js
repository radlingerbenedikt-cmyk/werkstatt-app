/**
 * Prüft die Anfrage an lieferschein-lesen – reine Logik ohne Deno (lokal testbar).
 * Der Browser begrenzt bereits auf PDF/Bild bis 10 MB; hier wird das serverseitig
 * durchgesetzt, damit niemand über die API beliebig große oder fremde Dateien an die
 * kostenpflichtige Claude-API schicken kann.
 */
export const MODI = ['lieferschein', 'beleg', 'hu', 'kennzeichen', 'fahrzeugschein', 'tacho', 'positionen']
export const TYPEN = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const MAX_DATEI_BYTES = 10 * 1024 * 1024
export const MAX_TEXT = 4000

export function pruefeEingabe(body) {
  if (!body || typeof body !== 'object') throw new Error('Ungültige Anfrage')
  const modus = body.modus ?? 'lieferschein'
  if (!MODI.includes(modus)) throw new Error('Unbekannter Modus')
  if (modus === 'positionen') {
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (!text) throw new Error('Kein Text übergeben')
    return { modus, block: { type: 'text', text: `Diktat: ${text.slice(0, MAX_TEXT)}` } }
  }
  const daten = typeof body.datei_base64 === 'string' ? body.datei_base64 : ''
  if (!daten) throw new Error('Keine Datei übergeben')
  const typ = String(body.media_type || '').toLowerCase()
  if (!TYPEN.includes(typ)) throw new Error('Nur PDF, JPEG, PNG, WebP oder GIF')
  if (Math.floor((daten.length * 3) / 4) > MAX_DATEI_BYTES) throw new Error('Datei zu groß (max. 10 MB)')
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(daten)) throw new Error('Datei ist nicht korrekt kodiert')
  const block = typ === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: typ, data: daten } }
    : { type: 'image', source: { type: 'base64', media_type: typ, data: daten } }
  return { modus, block }
}
