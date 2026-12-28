// Text der Terminerinnerung: einer für App und Server
const ZONE = 'Europe/Berlin'
const anrede = (k) => {
  if (!k.firmenname && k.nachname && /^herr$/i.test(k.anrede || '')) return `Hallo Herr ${k.nachname},`
  if (!k.firmenname && k.nachname && /^frau$/i.test(k.anrede || '')) return `Hallo Frau ${k.nachname},`
  const n = [k.vorname, k.nachname].filter(Boolean).join(' ')
  return n ? `Hallo ${n},` : 'Guten Tag,'
}
export function terminText(z, firma, unterschrift) {
  const tag = new Date(z.termin).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONE })
  const zeit = new Date(z.termin).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: ZONE })
  const auto = z.kennzeichen ? ` mit Ihrem Fahrzeug ${z.kennzeichen}` : ''
  const gruss = unterschrift ?? ['Viele Grüße', firma?.name, [firma?.strasse, [firma?.plz, firma?.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '), firma?.telefon && `Tel. ${firma.telefon}`].filter(Boolean).join('\n')
  return {
    betreff: `Ihr Termin am ${tag} um ${zeit} Uhr`,
    text: `${anrede(z)}\n\nwir erwarten Sie am ${tag} um ${zeit} Uhr${auto}. Bitte denken Sie an den Fahrzeugschein.\n\nPasst der Termin nicht mehr? Dann geben Sie uns bitte kurz Bescheid${firma?.telefon ? `: ${firma.telefon}` : ''}.\n\n${gruss}`,
  }
}
