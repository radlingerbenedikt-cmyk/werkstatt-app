export function dezimal(v) {
  const s = String(v ?? '').trim().replace(',', '.')
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
export function pruefeDiktat(p) {
  const menge = dezimal(p.menge), preis = dezimal(p.preis)
  const fehler = []
  if (!String(p.bezeichnung ?? '').trim()) fehler.push('Bezeichnung fehlt')
  if (!String(p.einheit ?? '').trim()) fehler.push('Einheit fehlt')
  if (menge === null || menge <= 0) fehler.push('Menge muss positiv sein')
  if (preis === null) fehler.push('Preis fehlt oder ist ungültig')
  if (preis === 0 && !p.nullpreis) fehler.push('Nullpreis ausdrücklich bestätigen')
  if (p.artikel && !p.artikelBestaetigt) fehler.push('Artikelzuordnung bestätigen')
  return { menge, preis, fehler }
}
