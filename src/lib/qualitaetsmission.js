export const QUALITAETSZIELE = [
  { id: 'check', text: 'Fahrzeugzustand vor Arbeitsbeginn dokumentiert', punkte: 20 },
  { id: 'freigabe', text: 'Zusatzarbeit erst nach Kundenfreigabe begonnen', punkte: 30 },
  { id: 'zeit', text: 'Arbeitszeit dem Auftrag zugeordnet', punkte: 20 },
  { id: 'uebergabe', text: 'Fertigmeldung und Übergabe festgehalten', punkte: 30 },
]

const IDS = new Set(QUALITAETSZIELE.map((ziel) => ziel.id))

export function ladeQualitaetsstand(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key) || '[]')
    return Array.isArray(value) ? [...new Set(value.filter((id) => IDS.has(id)))] : []
  } catch {
    return []
  }
}

export function schalteQualitaetsziel(stand, id) {
  if (!IDS.has(id)) return [...stand]
  return stand.includes(id) ? stand.filter((eintrag) => eintrag !== id) : [...stand, id]
}
