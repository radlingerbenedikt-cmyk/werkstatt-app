export const KAMPAGNEN = {
  oel: { label: 'Ölwechsel-Freitag', monate: 0, reifen: 'egal', betreff: 'Ölwechsel-Freitag – {firma}', text: 'Am Freitag bieten wir Ölwechsel nach Terminvereinbarung an. Fragen Sie uns nach einem fahrzeugspezifischen Angebot.' },
  reifen: { label: 'Saisonaler Reifenwechsel', monate: 0, reifen: 'mit', betreff: 'Reifenwechsel – {firma}', text: 'Vereinbaren Sie bei Bedarf Ihren nächsten Reifenwechseltermin.' },
  service: { label: 'Service / Reaktivierung', monate: 12, reifen: 'egal', betreff: 'Service für Ihr Fahrzeug – {firma}', text: 'Falls eine Wartung ansteht, vereinbaren Sie gerne einen Termin mit uns.' },
}
export function kampagnenVorlage(key) {
  const k = KAMPAGNEN[key]
  return k ? { betreff: k.betreff, text: `{anrede}\n\n${k.text}\n\n{signatur}{abmelden}` } : null
}
export function kampagnenEmpfaenger(rows) {
  const seen = new Set()
  return rows.filter(r => {
    const email = String(r.email || '').trim().toLowerCase()
    if (!r.kunde_id || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) return false
    seen.add(email); return true
  })
}
