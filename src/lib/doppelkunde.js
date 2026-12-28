// Gibt es diesen Kunden schon? Reine Logik, testbar.
const klein = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
/** Nummer ohne Ländervorwahl und Zeichen: +49 171 / 0049171 / 0171 sind dieselbe */
export const nummerKern = (s) => { const z = String(s ?? '').replace(/^\s*\+/, '00').replace(/\D/g, '').replace(/^00(49|43|41)?0?|^0/, ''); return z.length >= 6 ? z : '' }

/** Kunden aus der Liste, die derselbe sein können: [{ kunde, grund }] */
export function gleicheKunden(liste, f) {
  const name = klein(`${f.vorname || ''} ${f.nachname || ''}`), voll = !!(klein(f.vorname) && klein(f.nachname)), firma = klein(f.firmenname), mail = klein(f.email)
  const nummern = new Set([nummerKern(f.telefon), nummerKern(f.mobil)].filter(Boolean))
  return liste.flatMap((k) => {
    const grund = [
      nummern.size && [k.telefon, k.mobil].some((n) => nummern.has(nummerKern(n))) && 'gleiche Telefonnummer', mail && klein(k.email) === mail && 'gleiche E-Mail',
      ((voll && klein(`${k.vorname || ''} ${k.nachname || ''}`) === name) || (firma && klein(k.firmenname) === firma)) && 'gleicher Name',
    ].filter(Boolean)
    return grund.length ? [{ kunde: k, grund: grund.join(', ') }] : []
  })
}
