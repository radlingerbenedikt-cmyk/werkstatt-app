// Kalender-Monate statt UTC-Zeitstempel: HU gilt bis Monatsende.
export function huStatus(value, heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })) {
  const monat = v => { const m = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(String(v ?? '')); return m ? Number(m[1])*12+Number(m[2]) : null }
  const a = monat(value), b = monat(heute)
  if (a === null || b === null) return 'unbekannt'
  return a < b ? 'ueberfaellig' : a-b <= 2 ? 'bald' : 'spaeter'
}
export function portalGarage(fahrzeuge, heute) {
  return (Array.isArray(fahrzeuge) ? fahrzeuge : []).map(f => ({
    kennzeichen: f.kennzeichen || 'Ohne Kennzeichen', fahrzeug: f.fahrzeug || 'Fahrzeug',
    km: f.km_stand != null && f.km_stand !== '' && Number.isFinite(Number(f.km_stand)) && Number(f.km_stand)>=0 ? Number(f.km_stand) : null,
    hu: huStatus(f.naechste_hu, heute), huMonat: huStatus(f.naechste_hu, heute) === 'unbekannt' ? null : `${f.naechste_hu.slice(5,7)}/${f.naechste_hu.slice(0,4)}`
  }))
}
