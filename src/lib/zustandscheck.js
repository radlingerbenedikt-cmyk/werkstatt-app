export const PRUEFPUNKTE = ['Bremsen vorne','Bremsen hinten','Reifen vorne links','Reifen vorne rechts','Reifen hinten links','Reifen hinten rechts','Beleuchtung','Lenkung und Fahrwerk','Flüssigkeiten / Undichtigkeiten','Karosserie']
export const ZUSTAENDE = ['Nicht geprüft','Unauffällig','Wartung empfohlen','Dringend prüfen']
export function zustandsbericht(punkte = {}) {
  const zeilen = PRUEFPUNKTE.map(name => {
    const p = punkte[name] || {}
    const status = ZUSTAENDE.includes(p.status) ? p.status : ZUSTAENDE[0]
    const profil = p.profil == null || String(p.profil).trim() === '' ? null : Number(p.profil)
    if (name.startsWith('Reifen') && profil !== null && (!Number.isFinite(profil) || profil < 0 || profil > 30)) throw new Error('Profiltiefe muss zwischen 0 und 30 mm liegen')
    return `${name}: ${status}${name.startsWith('Reifen') && profil !== null ? ` · ${profil} mm` : ''}${p.notiz?.trim() ? ` · ${p.notiz.trim()}` : ''}`
  })
  return ['Fahrzeugzustandsbericht – Entwurf', ...zeilen, 'Sicht-/Funktionscheck nach dokumentiertem Prüfumfang; keine HU oder Reparaturfreigabe.'].join('\n')
}
