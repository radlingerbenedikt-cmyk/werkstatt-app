/**
 * Bringt eine Rechnung (Entwurf oder festgeschrieben) in ein einheitliches Format
 * für PDF und XRechnung. Festgeschriebene Rechnungen nutzen IMMER die Snapshots
 * und die in der Datenbank berechneten Summen.
 */
import { round2, steuerGruppen } from './steuer.js'
export { round2 }

export function rechnungsDaten(r, positionen, { firma, kunde, fahrzeug, original } = {}) {
  const fest = r.status === 'festgeschrieben'
  const F = fest ? (r.firma_snapshot || {}) : (firma || {})
  const K = fest ? (r.kunde_snapshot || {}) : (kunde || {})
  const FZ = fest ? (r.fahrzeug_snapshot || null) : (fahrzeug || null)
  const klein = fest ? !!r.kleinunternehmer : !!F.kleinunternehmer

  const pos = [...positionen]
    .sort((a, b) => a.pos - b.pos)
    .map((p) => {
      const menge = Number(p.menge)
      const preis = Number(p.einzelpreis_netto)
      const rabatt = Number(p.rabatt_prozent || 0)
      return {
        ...p,
        menge,
        preis,
        rabatt,
        satz: klein ? 0 : Number(p.ust_satz),
        art: klein ? null : p.ust_art || null,
        altteil: klein ? 0 : Number(p.altteil_netto || 0),
        netto: p.betrag_netto != null ? Number(p.betrag_netto) : round2(menge * preis * (1 - rabatt / 100)),
      }
    })

  let gruppen
  if (fest && r.ust_aufschluesselung) {
    gruppen = r.ust_aufschluesselung.map((g) => ({ satz: Number(g.ust_satz), art: g.art || null, altteil: Number(g.altteil || 0), netto: Number(g.netto), ust: Number(g.ust) }))
  } else {
    gruppen = steuerGruppen(positionen, { klein })
  }
  const netto = fest ? Number(r.summe_netto) : round2(gruppen.reduce((s, g) => s + g.netto, 0))
  const ust = fest ? Number(r.summe_ust) : round2(gruppen.reduce((s, g) => s + g.ust, 0))
  const brutto = fest ? Number(r.summe_brutto) : round2(netto + ust)

  return {
    fest,
    typ: r.typ,
    nr: r.rechnungsnr,
    datum: r.rechnungsdatum,
    leistungsdatum: r.leistungsdatum,
    bis: r.leistungszeitraum_bis,
    zahlungsziel: r.zahlungsziel,
    kopftext: r.kopftext,
    fusstext: r.fusstext,
    km: r.km_stand,
    festgeschrieben_am: r.festgeschrieben_am,
    storno_grund: r.storno_grund,
    original,
    F, K, FZ, klein, pos, gruppen, netto, ust, brutto,
  }
}
