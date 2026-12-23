export const normKz = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '')
const normFin = (s) => String(s || '').toUpperCase().replace(/\s/g, '')

/**
 * Aktive Fahrzeuge zu FIN oder Kennzeichen. Die FIN entscheidet; ein Kennzeichen kann bei Vorbesitzer und neuem Halter stehen
 * oder an ein anderes Auto gewandert sein. `eindeutig` ist nur gesetzt, wenn genau ein Fahrzeug infrage kommt.
 */
export function fahrzeugFinden(liste, { fin, kennzeichen }) {
  const f = normFin(fin), k = normKz(kennzeichen)
  const aktive = (liste || []).filter((x) => x.aktiv !== false)
  const perFin = f.length === 17 ? aktive.filter((x) => normFin(x.fin) === f) : []
  const perKz = k ? aktive.filter((x) => normKz(x.kennzeichen) === k) : []
  const treffer = [...new Set([...perFin, ...perKz])]
  const passend = perFin.length ? perFin : perKz.filter((x) => !(f.length === 17 && x.fin))   // andere FIN = anderes Auto
  return { treffer, perFin, eindeutig: passend.length === 1 ? passend[0] : null }
}

/** Datenübernahme: Ein Fahrzeug, das einem anderen Kunden gehört, wird nie überschrieben. */
export function importTreffer(liste, f, kundeId) {
  const gleich = (v) => (f.fin && normFin(v.fin) === normFin(f.fin)) || (f.kennzeichen && normKz(v.kennzeichen) === normKz(f.kennzeichen))
  const alle = (liste || []).filter(gleich)
  const eigenes = kundeId ? alle.find((v) => v.kunde_id === kundeId) : null
  const fremd = eigenes ? null : alle.find((v) => v.aktiv !== false)
  return { vorhanden: eigenes || fremd || null, fremd: !!fremd }
}
