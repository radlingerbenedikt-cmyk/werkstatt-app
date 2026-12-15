// Read-only comparison of one receipt/invoice record against one selected order.
export function pruefeRechnung(bestellung, beleg) {
  const gruppen = new Map()
  for (const [seite, liste] of [['soll', bestellung], ['ist', beleg]]) {
    for (const p of liste) {
      const id = p.artikel_id
      const m = Number(p.menge), e = Number(p.ek_netto)
      if (!id || !Number.isFinite(m) || m <= 0 || p.ek_netto == null || p.ek_netto === '' || !Number.isFinite(e) || e < 0) throw new Error('Unvollständige oder ungültige Artikelposition')
      const g = gruppen.get(id) || { id, name: p.bezeichnung || p.artikel?.bezeichnung || id, soll: 0, ist: 0, sollwert: 0, istwert: 0 }
      g[seite] += m; g[seite+'wert'] += m*e; gruppen.set(id,g)
    }
  }
  return [...gruppen.values()].map(g => {
    const sollpreis = g.soll ? g.sollwert/g.soll : null
    const istpreis = g.ist ? g.istwert/g.ist : null
    const preisabweichung = sollpreis != null && istpreis != null ? Math.round((istpreis-sollpreis)*g.ist*100)/100 : null
    const mengenabweichung = Math.round((g.ist-g.soll)*1000)/1000
    return {...g, sollpreis, istpreis, preisabweichung, mengenabweichung, auffaellig: mengenabweichung !== 0 || preisabweichung !== 0}
  })
}
