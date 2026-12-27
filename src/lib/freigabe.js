import { bicFehler, emailFehler, ibanFehler, ustIdFehler } from './gueltig.js'
// Nur Konfigurationsprüfung, keine rechtliche oder technische Freigabe.
/** Eingetragen, aber falsch: gilt auch für alte Werte, die vor der Prüfung gespeichert wurden */
const FALSCH = [['iban', 'IBAN', ibanFehler], ['bic', 'BIC', bicFehler], ['ust_id', 'USt-IdNr.', ustIdFehler], ['email', 'E-Mail', emailFehler]]
/** Was so nicht auf eine Rechnung darf: Überweisungen gingen ins Leere, die USt-IdNr. ist Pflichtangabe */
export const rechnungsAngabenFalsch = (f) => FALSCH.slice(0, 3).filter(([k, , fn]) => fn(f?.[k])).map(([, name]) => name)

export function einrichtungsCheck(f = {}) {
  const text = k => typeof f[k] === 'string' && f[k].trim().length > 0
  const zahl = (k,min,max) => f[k] != null && String(f[k]).trim() !== '' && Number.isFinite(Number(f[k])) && Number(f[k]) >= min && Number(f[k]) <= max
  return [
    { name:'Firmenname', ok:text('name') },
    { name:'Anschrift', ok:text('strasse') && /^\d{5}$/.test(String(f.plz || '').trim()) && text('ort') },
    { name:'Steuerkennung', ok:text('steuernummer') || text('ust_id') },
    { name:'Kontakt', ok:text('telefon') || text('email') },
    { name:'Stundensatz', ok:zahl('stundensatz_netto',0.01,10000) },
    { name:'Umsatzsteuer-Einstellung', ok:zahl('standard_ust',0,30) },
    { name:'Zahlungsziel', ok:zahl('standard_zahlungsziel_tage',0,365) },
    ...FALSCH.filter(([k, , fn]) => fn(f[k])).map(([, name]) => ({ name, ok:false, falsch:true })),
  ]
}

/** Eigene Angaben, ohne die eine Rechnung nicht gültig ist (§ 14 UStG). Nach dem Festschreiben lassen sie sich nicht mehr ergänzen. */
export function rechnungsAngabenFehlen(f) {
  const text = (k) => String(f?.[k] ?? '').trim().length > 0
  return [
    !text('name') && 'Firmenname',
    !text('strasse') && 'Straße',
    !(text('plz') && text('ort')) && 'PLZ und Ort',
    !(text('steuernummer') || text('ust_id')) && 'Steuernummer oder USt-IdNr.',
  ].filter(Boolean)
}
