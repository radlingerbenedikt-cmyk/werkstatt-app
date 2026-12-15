// Nur Konfigurationsprüfung, keine rechtliche oder technische Freigabe.
export function einrichtungsCheck(f = {}) {
  const text = k => typeof f[k] === 'string' && f[k].trim().length > 0
  const zahl = (k,min,max) => f[k] != null && String(f[k]).trim() !== '' && Number.isFinite(Number(f[k])) && Number(f[k]) >= min && Number(f[k]) <= max
  return [
    { name:'Firmenname', ok:text('name') },
    { name:'Anschrift', ok:text('strasse') && /^\d{5}$/.test(String(f.plz || '').trim()) && text('ort') },
    { name:'Steuerkennung', ok:text('steuernummer') || text('ust_id') },
    { name:'Kontakt', ok:text('telefon') || text('email') },
    { name:'Stundensatz', ok:zahl('stundensatz_netto',0.01,10000) },
    { name:'Umsatzsteuer-Einstellung', ok:zahl('standard_ust',0,100) },
    { name:'Zahlungsziel', ok:zahl('standard_zahlungsziel_tage',0,365) },
  ]
}
