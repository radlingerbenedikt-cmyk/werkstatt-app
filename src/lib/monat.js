// Monatsgrenzen als reiner Text („2026-12“, „2026-12-31“), ohne die Uhrzone des Geräts. Vorher rechnete die App Mitternacht am Gerät in
// deutsche Zeit um: In Griechenland oder der Türkei endete der Dezember dann am 30., und die Rechnungen vom 31. fehlten im Export.
const z2 = (n) => String(n).padStart(2, '0')
const teile = (t) => t.split('-').map(Number)
const tageIm = (j, m) => new Date(Date.UTC(j, m, 0)).getUTCDate()

/** „2028-02“ → „2028-02-29“ */
export const monatsende = (monat) => { const [j, m] = teile(monat); return `${j}-${z2(m)}-${z2(tageIm(j, m))}` }
/** „2026-12“, −1 → „2026-11“ */
export const monatPlus = (monat, n) => { const [j, m] = teile(monat), x = j * 12 + m - 1 + n; return `${Math.floor(x / 12)}-${z2(((x % 12) + 12) % 12 + 1)}` }
/** Gleicher Tag n Monate später, gibt es ihn dort nicht, der letzte des Monats: „2028-02-29“, 24 → „2030-02-28“ */
export const datumPlusMonate = (iso, n) => {
  const ziel = monatPlus(iso.slice(0, 7), n), [j, m] = teile(ziel)
  return `${ziel}-${z2(Math.min(Number(iso.slice(8, 10)), tageIm(j, m)))}`
}
