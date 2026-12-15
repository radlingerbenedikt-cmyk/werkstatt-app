/**
 * GiroCode (EPC-QR, European Payments Council) – Kunde scannt mit der Banking-App,
 * Empfänger, IBAN, Betrag und Rechnungsnummer sind sofort ausgefüllt.
 */
import QRCode from 'qrcode'

const sauber = (s, max) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max)

/** Text nach EPC069-12 (Version 002, UTF-8). null, wenn etwas Wichtiges fehlt. */
export function girocodeText({ name, iban, bic, betrag, zweck }) {
  const ib = String(iban || '').replace(/\s+/g, '').toUpperCase()
  if (!name || !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(ib)) return null
  const b = Math.round(Number(betrag) * 100) / 100
  if (!(b >= 0.01 && b <= 999999999.99)) return null
  return [
    'BCD', '002', '1', 'SCT',
    sauber(bic, 11).replace(/\s+/g, ''),
    sauber(name, 70),
    ib,
    'EUR' + b.toFixed(2),
    '',               // Zweck-Code
    '',               // strukturierte Referenz
    sauber(zweck, 140),
  ].join('\n')
}

/** Daten aus einer Rechnung (rechnungsDaten) – nur für offene Rechnungen sinnvoll */
export function girocodeFuerRechnung(d, offen = d.brutto) {
  if (d.typ === 'storno' || !d.nr || !(offen > 0)) return null
  return girocodeText({ name: d.F?.name, iban: d.F?.iban, bic: d.F?.bic, betrag: offen, zweck: `${d.nr} ${d.K?.kundennr || ''}`.trim() })
}

/** Module als Bool-Matrix (für Vektor-Zeichnung im PDF) */
export function qrMatrix(text) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const d = qr.modules.data
  return { n, an: (x, y) => !!d[y * n + x] }
}

/** Als Bild für die Oberfläche */
export function qrDataUrl(text) {
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: 220 })
}
