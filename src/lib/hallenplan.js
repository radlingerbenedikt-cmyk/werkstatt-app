// A planned assignment is not proof of physical occupancy.
export function hallenplan(plaetze = [], auftraege = []) {
  const aktiv = plaetze.filter(p => p.aktiv !== false)
  const ids = new Set(aktiv.map(p => p.id))
  const arbeit = auftraege.filter(a => a.status === 'in_arbeit')
  return {
    plaetze: aktiv.map(p => {
      const laufend = arbeit.filter(a => a.buehne_id === p.id)
      return { ...p, laufend, status: laufend.length > 1 ? 'konflikt' : laufend.length ? 'belegt' : 'ohne_arbeit' }
    }),
    ohnePlatz: arbeit.filter(a => !ids.has(a.buehne_id)),
    wartend: auftraege.filter(a => a.status === 'angenommen' && a.unterschrieben_am),
    fertig: auftraege.filter(a => a.status === 'fertig'),
  }
}
