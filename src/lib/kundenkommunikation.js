// Entwürfe sind keine Versandnachweise. Keine externe Aktion in diesem Modul.
export function nachrichtPruefen({ an, betreff, text }) {
  const empfaenger = String(an ?? '').trim()
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(empfaenger)) throw new Error('Eine gültige einzelne E-Mail-Adresse eingeben')
  if (!String(betreff ?? '').trim() || /[\r\n]/.test(betreff)) throw new Error('Gültigen Betreff eingeben')
  if (!String(text ?? '').trim()) throw new Error('Nachricht darf nicht leer sein')
  return empfaenger
}
export function kontaktEntwurf(art, { kennzeichen, firma } = {}) {
  const auto = kennzeichen ? `Ihr Fahrzeug (${kennzeichen})` : 'Ihr Fahrzeug'
  const texte = {
    eingang: `${auto} ist bei uns eingetroffen. Wir melden uns bei Rückfragen.`,
    rueckfrage: `Zu ${kennzeichen ? `Ihrem Fahrzeug (${kennzeichen})` : 'Ihrem Fahrzeug'} benötigen wir eine Rücksprache. Bitte melden Sie sich bei uns.`,
    abholung: `${auto} ist abholbereit. Bitte stimmen Sie die Abholung mit uns ab.`,
  }
  if (!Object.hasOwn(texte, art)) throw new Error('Unbekannte Nachrichtenvorlage')
  return `Guten Tag,\n\n${texte[art]}\n\nViele Grüße${firma ? `\n${firma}` : ''}`
}
