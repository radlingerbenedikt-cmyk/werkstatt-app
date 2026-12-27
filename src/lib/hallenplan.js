// A planned assignment is not proof of physical occupancy.
/** Zwei Aufträge am selben Auto sind trotzdem ein Auto: der erste steht da, die anderen zählen mit */
export function jeAuto(auftraege = []) {
  const da = new Map()
  for (const a of auftraege) {
    const k = a.fahrzeug_id || a.id || a, x = da.get(k)
    if (x) x.weitere++
    else da.set(k, { ...a, weitere: 0 })
  }
  return [...da.values()]
}

export function hallenplan(plaetze = [], auftraege = []) {
  const aktiv = plaetze.filter(p => p.aktiv !== false)
  const ids = new Set(aktiv.map(p => p.id))
  const arbeit = auftraege.filter(a => a.status === 'in_arbeit')
  return {
    plaetze: aktiv.map(p => {
      const laufend = jeAuto(arbeit.filter(a => a.buehne_id === p.id))
      return { ...p, laufend, status: laufend.length > 1 ? 'konflikt' : laufend.length ? 'belegt' : 'ohne_arbeit' }
    }),
    ohnePlatz: arbeit.filter(a => !ids.has(a.buehne_id)),
    wartend: auftraege.filter(a => a.status === 'angenommen' && a.unterschrieben_am),
    fertig: auftraege.filter(a => a.status === 'fertig'),
  }
}
