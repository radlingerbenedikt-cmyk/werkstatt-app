/** Frei geordnete Seiten und Menü. Gespeichert wird nur, was abweicht: { z, ansicht: 'kurz' | 'voll', rolle: 'chef' …, menue: { gruppen: { Name: [Pfade] }, weg: [Pfade], unten: [Pfade] }, seiten: { auftrag: [{ id, g, weg }] } } */
const texte = (l) => (Array.isArray(l) ? [...new Set(l.filter((x) => typeof x === 'string' && x.length <= 60))].slice(0, 80) : [])
const objekt = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {})
export const leer = () => ({ z: 0, menue: null, seiten: {} })

export function normalisieren(s) {
  const m = s?.menue && objekt(s.menue), seiten = Object.entries(objekt(s?.seiten)).filter(([, l]) => Array.isArray(l)).slice(0, 40)
  return {
    z: Number(s?.z) || 0,
    ...(['kurz', 'voll'].includes(s?.ansicht) ? { ansicht: s.ansicht } : {}),
    ...(/^[a-z]{3,12}$/.test(s?.rolle || '') ? { rolle: s.rolle } : {}),
    menue: m ? { gruppen: Object.fromEntries(Object.entries(objekt(m.gruppen)).slice(0, 20).map(([k, l]) => [k.slice(0, 40), texte(l)])), weg: texte(m.weg), unten: texte(m.unten).slice(0, 4) } : null,
    seiten: Object.fromEntries(seiten.map(([k, l]) => { const da = new Set(); return [k.slice(0, 40), l.filter((x) => typeof x?.id === 'string' && x.id.length <= 60 && !da.has(x.id) && da.add(x.id)).slice(0, 60)
      .map((x) => ({ id: x.id, ...(x.g === 6 || x.g === 12 ? { g: x.g } : {}), ...(x.weg === true ? { weg: true } : {}) }))] })),
  }
}

/** Standardliste in die eigene Reihenfolge bringen. Neues (nach einem Update) kommt hinter seinen Vorgänger, Weggefallenes fällt weg */
export function anwenden(standard, eigen) {
  if (!eigen?.length) return standard.map((x) => ({ ...x, weg: false }))
  const von = new Map(standard.map((x) => [x.id, x]))
  const l = eigen.filter((x) => von.has(x.id)).map((x) => { const s = von.get(x.id); return { ...s, g: x.g || s.g, weg: !!x.weg && !s.fest } })
  standard.forEach((s, i) => {
    if (l.some((x) => x.id === s.id)) return
    const davor = standard.slice(0, i).reverse().find((v) => l.some((x) => x.id === v.id))
    l.splice(davor ? l.findIndex((x) => x.id === davor.id) + 1 : 0, 0, { ...s, weg: false })
  })
  return l
}
export const merkbar = (l) => l.map(({ id, g, weg }) => ({ id, ...(g ? { g } : {}), ...(weg ? { weg: true } : {}) }))

/** Einen Eintrag vor oder hinter einen anderen setzen; ziel null = ans Ende */
export function versetzen(l, id, ziel, nach = false) {
  const x = l.find((y) => y.id === id)
  if (!x || id === ziel) return l
  const r = l.filter((y) => y.id !== id), i = r.findIndex((y) => y.id === ziel)
  r.splice(i < 0 ? r.length : i + (nach ? 1 : 0), 0, x)
  return r
}
/** Einen sichtbaren Platz vor oder zurück; Ausgeblendetes zählt dabei nicht mit */
export function schritt(l, id, delta) {
  const s = l.filter((x) => !x.weg), n = s[s.findIndex((x) => x.id === id) + delta]
  return n && s.some((x) => x.id === id) ? versetzen(l, id, n.id, delta > 0) : l
}

const FEST = ['/einstellungen', '/']     // sonst käme man hier nicht mehr her
/** Menü nach eigener Ordnung. alles: Ausgeblendetes mit „weg“ behalten, zum Bearbeiten */
export function menueOrdnen(nav, m, alles = false) {
  if (!m) return nav
  const links = new Map(nav.flatMap((g) => g.links.map((l) => [l[0], l]))), vergeben = new Set()
  const weg = new Set(m.weg.filter((p) => !FEST.includes(p)))
  const gruppen = nav.map((g) => ({ ...g, links: (m.gruppen[g.gruppe || ''] || []).filter((p) => links.has(p) && !vergeben.has(p) && vergeben.add(p)).map((p) => links.get(p)) }))
  nav.forEach((g, i) => g.links.forEach((l) => { if (!vergeben.has(l[0])) { vergeben.add(l[0]); gruppen[i].links.push(l) } }))
  return alles ? gruppen : gruppen.map((g) => ({ ...g, links: g.links.filter(([p]) => !weg.has(p)) })).filter((g) => g.links.length)
}
/** Übersichtliches Menü? Wer sein Menü schon selbst geordnet hat, behält es, bis er umstellt */
export const menueKurz = (s) => (s?.ansicht ? s.ansicht === 'kurz' : !s?.menue)
export const menueFest = (p) => FEST.includes(p)
