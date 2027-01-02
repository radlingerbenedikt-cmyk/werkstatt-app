/**
 * Auszahlung vom Kartenterminal: Der Anbieter überweist mehrere Kartenzahlungen in einer Summe und zieht oft gleich die Gebühr ab.
 * Die Kunden haben dann schon bezahlt. Wer die Summe einer Rechnung zuordnet, bucht doppelt. Gilt für jedes Terminal.
 */
const ANBIETER = /\b(sumup|zettle|izettle|payone|bs ?payone|nexi|concardis|telecash|first ?data|fiserv|vr ?payment|card ?process|worldline|ingenico|adyen|mollie|stripe|elavon|six payment|hobex|unzer|flatpay|mypos|viva(wallet|\.com)?|teya|rapyd|shift4|kartenumsatz|kartenabrechnung|girocard[- ]?(umsatz|abrechnung)|terminalabrechnung)\b/i
const MAX_GEBUEHR = 0.035, TAGE = 10
const c = (n) => Math.round(Number(n) * 100), tage = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000

export const istKartenauszahlung = (u) => Number(u.betrag) > 0 && ANBIETER.test(`${u.gegenpartei || ''} ${u.verwendungszweck || ''}`)
/** Zahlungen, die schon einer Auszahlung zugeordnet sind. Stehen in der Notiz des Umsatzes */
export const vergebene = (umsaetze) => new Set(umsaetze.filter((u) => u.status === 'ignoriert').flatMap((u) => (u.notiz?.match(/^Kartenauszahlung\b.*\[Zahlung ([\d, ]+)\]/)?.[1] || '').split(',').map(Number).filter(Boolean)))

/** → null = keine Auszahlung, sonst { passend: [{ zahlungen, summe, gebuehr }] }, der kürzeste Zeitraum zuerst */
export function kartenauszahlung(u, zahlungen, weg = new Set()) {
  if (!istKartenauszahlung(u)) return null
  const l = zahlungen.filter((z) => z.art === 'karte' && !weg.has(z.id) && tage(z.datum, u.buchungsdatum) >= 0 && tage(z.datum, u.buchungsdatum) <= TAGE)
  const tag = [...new Set(l.map((z) => z.datum))].sort(), gruppen = l.map((z) => [z])
  for (let i = 0; i < tag.length; i++) for (let j = i; j < tag.length; j++) gruppen.push(l.filter((z) => z.datum >= tag[i] && z.datum <= tag[j]))
  const passend = new Map()
  for (const g of gruppen) {
    const summe = g.reduce((s, z) => s + c(z.betrag), 0), gebuehr = summe - c(u.betrag)
    if (summe > 0 && gebuehr >= 0 && gebuehr <= Math.round(summe * MAX_GEBUEHR)) passend.set(g.map((z) => z.id).sort((a, b) => a - b).join(), { zahlungen: g, summe: summe / 100, gebuehr: gebuehr / 100 })
  }
  return { passend: [...passend.values()].sort((a, b) => a.zahlungen.length - b.zahlungen.length || a.gebuehr - b.gebuehr) }
}
