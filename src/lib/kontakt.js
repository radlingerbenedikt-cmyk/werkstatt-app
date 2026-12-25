// Wie ein Kunde erreicht werden will (mehrere Wege möglich) und die passenden Links.
export const KONTAKT = [['telefon', 'Anruf'], ['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['telegram', 'Telegram'], ['signal', 'Signal'], ['email', 'E-Mail']]
const ALLE = KONTAKT.map(([k]) => k)

/** auftrag.kontakt_weg: „telefon“ oder „whatsapp,sms“. Unbekanntes fällt weg. */
export const kontaktListe = (wert) => { const da = String(wert || '').split(','); return ALLE.filter((k) => da.includes(k)) }
export const kontaktText = (wert) => kontaktListe(wert).map((w) => KONTAKT.find(([k]) => k === w)[1]).join(', ')
export function kontaktWechseln(wert, weg) {
  const l = kontaktListe(wert)
  return ALLE.filter((k) => (k === weg ? !l.includes(k) : l.includes(k))).join(',')
}

export const waNr = (t) => { const d = String(t || '').replace(/[^\d+]/g, ''); return d.startsWith('+') ? d.slice(1) : d.startsWith('00') ? d.slice(2) : d.startsWith('0') ? '49' + d.slice(1) : d }
const nr = (t) => { const s = String(t || '').replace(/[^\d+]/g, ''); return /\d{3}/.test(s) ? s : '' }
/** Handynummer zuerst, sonst Festnetz: WhatsApp geht auch mit einer Festnetznummer */
export const telNr = (K) => nr(K?.mobil) || nr(K?.telefon)
export function kontaktLinks(K, text = '') {
  const n = telNr(K), t = encodeURIComponent(text)
  // Telegram und Signal brauchen die Nummer mit Landesvorwahl; der Text wird zusätzlich kopiert, weil Signal keinen mitnimmt
  return n ? { telegram: `https://t.me/+${waNr(n)}${text ? `?text=${t}` : ''}`, signal: `https://signal.me/#p/+${waNr(n)}`, telefon: `tel:${n}`, whatsapp: `https://wa.me/${waNr(n)}${text ? `?text=${t}` : ''}`, sms: `sms:${n}${text ? `?&body=${t}` : ''}` } : {}
}
/** Diese Wege öffnen eine Seite, die auch am Computer im Browser geht */
export const IM_BROWSER = ['whatsapp', 'telegram', 'signal']
