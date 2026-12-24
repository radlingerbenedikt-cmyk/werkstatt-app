import { aufrunden } from './aufrunden.js'
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100
export function aktionKalkulation(e) {
  const keys = ['minuten','raster','plaetze','anzahl','preis','material','arbeit','ust','fixkosten']
  if (keys.some(k => e[k] === '' || e[k] == null || !Number.isFinite(Number(e[k])) || Number(e[k]) < 0)) return null
  const { minuten, raster, plaetze, anzahl, preis, material, arbeit, ust, fixkosten } = Object.fromEntries(keys.map(k => [k, Number(e[k])]))
  if (!minuten || !raster || !plaetze || !arbeit || !Number.isInteger(plaetze) || !Number.isInteger(anzahl) || ust > 100) return null
  const kapazitaet = Math.floor(minuten / Math.max(raster, arbeit)) * plaetze
  const netto = r2(preis / (1 + ust / 100))
  const db = r2(netto - material)
  const gesamt = r2(db * anzahl)
  return { kapazitaet, auslastung: kapazitaet ? anzahl / kapazitaet * 100 : null, brutto: r2(preis * anzahl), netto: r2(netto * anzahl), material: r2(material * anzahl), db: gesamt, rest: r2(gesamt - fixkosten), proStunde: r2(gesamt / (minuten / 60)), breakEven: db > 0 ? aufrunden(fixkosten / db) : null, ueberbucht: anzahl > kapazitaet }
}
