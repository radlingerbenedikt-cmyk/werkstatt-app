// Stempeluhr: reine Logik, testbar. Ein Stempel = { id, auftrag_id, start, ende, person, eigen }
const STUNDE = 3600000
export const minuten = (z, jetzt) => Math.max(0, ((z.ende ? new Date(z.ende) : jetzt) - new Date(z.start)) / 60000)
/** Läuft länger, als ein Arbeitstag dauert: wohl vergessen auszustempeln */
export const vergessen = (z, jetzt) => !z.ende && jetzt - new Date(z.start) > 10 * STUNDE

export const laufende = (liste) => liste.filter((z) => !z.ende)

/** Wer arbeitet gerade an diesem Auto? Ohne Namen (kein Chef) steht nur, dass jemand dran ist */
export function werIstDran(liste, auftragId, name) {
  const l = laufende(liste).filter((z) => z.auftrag_id === auftragId)
  if (!l.length) return null
  const namen = [...new Set(l.map((z) => (z.eigen ? 'Du' : z.person ? name(z.person) : 'ein Kollege')))].sort((a, b) => (b === 'Du') - (a === 'Du') || a.localeCompare(b))
  return namen.length === 1 && namen[0] === 'Du' ? 'Du arbeitest gerade daran' : `Gerade dran: ${namen.join(', ')}`
}

/** Je Mitarbeiter: Minuten heute und woran gerade; wer gerade arbeitet, steht oben */
export function jePerson(liste, jetzt) {
  const m = new Map()
  for (const z of liste) {
    const k = z.person || '?'
    const p = m.get(k) || { person: k, eigen: z.eigen, minuten: 0, laeuft: null }
    p.minuten += minuten(z, jetzt)
    if (!z.ende) p.laeuft = z
    m.set(k, p)
  }
  return [...m.values()].sort((a, b) => !!b.laeuft - !!a.laeuft || a.person.localeCompare(b.person))
}

/** „17:30“ am Tag des Einstempelns als Zeitpunkt. ausLokal wandelt „2026-12-23T17:30“ in der Zeitzone der Werkstatt um */
export function feierabend(z, eingabe, { ausLokal, lokalInput }, jetzt = Date.now()) {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(eingabe || '')
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('Bitte eine Uhrzeit eingeben, z. B. 17:30')
  const t = new Date(ausLokal(`${lokalInput(z.start).slice(0, 10)}T${m[1].padStart(2, '0')}:${m[2]}`))
  if (t <= new Date(z.start)) throw new Error('Das liegt vor dem Einstempeln')
  if (t > jetzt) throw new Error('Das liegt in der Zukunft')
  return t.toISOString()
}

/** Zeiten eines Auftrags je Tag zusammengefasst, neuester Tag zuerst. tagVon: Zeitpunkt → „2026-12-25“ */
export function jeTag(zeiten, jetzt, tagVon) {
  const m = new Map()
  for (const z of zeiten) {
    const k = tagVon(z.start), t = m.get(k) || { tag: k, minuten: 0, laeuft: false, zeiten: [] }
    t.minuten += minuten(z, jetzt); t.laeuft ||= !z.ende; t.zeiten.push(z)
    m.set(k, t)
  }
  return [...m.values()].sort((a, b) => b.tag.localeCompare(a.tag))
}

/** Zeiten je Arbeit: [{ name, minuten }], die längste zuerst; ohne Zuordnung am Ende. Leer, solange nichts zugeordnet ist */
export function jeArbeit(zeiten, jetzt) {
  if (!zeiten.some((z) => z.arbeit)) return []
  const m = new Map()
  for (const z of zeiten) m.set(z.arbeit || '', (m.get(z.arbeit || '') || 0) + minuten(z, jetzt))
  return [...m].map(([name, min]) => ({ name: name || 'Ganzer Auftrag', minuten: min, ohne: !name })).sort((a, b) => a.ohne - b.ohne || b.minuten - a.minuten)
}

/** Startet „In Arbeit“ am Auftrag gleich die eigene Uhr? Pro Gerät abschaltbar, denn im Büro arbeitet meist jemand anderes am Auto */
const MIT = 'werkstatt-uhr-mit-status'
export const uhrLaeuftMit = () => { try { return localStorage.getItem(MIT) !== '0' } catch { return true } }
export const setUhrLaeuftMit = (an) => { try { localStorage.setItem(MIT, an ? '1' : '0') } catch { /* Speicher gesperrt */ } }
