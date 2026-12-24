// Was haben Kleinigkeiten und Mehraufwand gebracht? Gezählt wird, was auf festgeschriebenen Rechnungen steht. Reine Logik, testbar.
const norm = (t) => String(t || '').trim().toLowerCase()
const cent = (n) => Math.round(n * 100) / 100

/** Texte, unter denen eine Karte auf der Rechnung steht: Map Text → Karte. Mit Festpreis steht dort „Name – Beschreibung“ (paket_einfuegen) */
export function kartenTexte(pakete) {
  const zu = new Map(), doppelt = new Set(['arbeitszeit', 'position'])
  const texte = (p) => (p.festpreis_netto != null ? [p.name, p.beschreibung ? `${p.name} – ${p.beschreibung}` : null] : [p.name, ...(p.paket_position || []).map((x) => x.bezeichnung)]).filter(Boolean)
  for (const p of pakete) if ((p.gruppe || 'arbeit') === 'arbeit') texte(p).forEach((t) => doppelt.add(norm(t)))   // auch normale Arbeit: nicht mitzählen
  for (const p of pakete) if (['erschwernis', 'kleinigkeit'].includes(p.gruppe)) for (const t of texte(p)) if (!doppelt.has(norm(t)) && !zu.has(t.trim())) zu.set(t.trim(), p)
  return zu
}

/** Die letzten n Monate als „JJJJ-MM“, der laufende zuerst */
export function letzteMonate(heute, n) {
  const [j, m] = heute.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => { const x = j * 12 + m - 1 - i; return `${Math.floor(x / 12)}-${String(x % 12 + 1).padStart(2, '0')}` })
}

/**
 * positionen: [{ bezeichnung, menge, einheit, betrag_netto, rechnung_id }], rechnungen: [{ id, typ, rechnungsdatum }]
 * Eine Stornorechnung hat negative Mengen und Beträge und hebt ihre Rechnung damit auf.
 */
export function zusatzErtrag(pakete, positionen, rechnungen, monate) {
  const zu = kartenTexte(pakete), re = new Map(rechnungen.map((r) => [r.id, r]))
  const leer = () => ({ kleinigkeit: 0, erschwernis: 0, summe: 0, stunden: 0, belege: 0, mit: 0, karten: new Map(), ids: new Set() })
  const aus = new Map(monate.map((m) => [m, leer()]))
  const zahl = (r) => (r.typ === 'storno' ? -1 : 1), monat = (r) => aus.get(String(r.rechnungsdatum).slice(0, 7))
  for (const r of re.values()) { const m = monat(r); if (m) m.belege += zahl(r) }
  for (const p of positionen) {
    const karte = zu.get(String(p.bezeichnung).trim()), r = re.get(p.rechnung_id), m = r && monat(r)
    if (!karte || !m) continue
    const betrag = Number(p.betrag_netto) || 0
    m[karte.gruppe] += betrag; m.summe += betrag
    if (/^(std|h)$/i.test(p.einheit || '')) m.stunden += Number(p.menge) || 0
    if (!m.ids.has(r.id)) { m.ids.add(r.id); m.mit += zahl(r) }
    const k = m.karten.get(karte.id) || { id: karte.id, nr: karte.nr, name: karte.name, gruppe: karte.gruppe, summe: 0, belege: 0, ids: new Set() }
    k.summe += betrag
    if (!k.ids.has(r.id)) { k.ids.add(r.id); k.belege += zahl(r) }
    m.karten.set(karte.id, k)
  }
  return monate.map((monat) => {
    const { ids, karten, ...m } = aus.get(monat)
    return { monat, ...m, kleinigkeit: cent(m.kleinigkeit), erschwernis: cent(m.erschwernis), summe: cent(m.summe), stunden: cent(m.stunden),
      karten: [...karten.values()].map(({ ids: _, ...k }) => ({ ...k, summe: cent(k.summe) })).filter((k) => k.belege || k.summe).sort((a, b) => b.summe - a.summe || a.name.localeCompare(b.name, 'de')) }
  })
}
