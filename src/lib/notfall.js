/** Eingabe wie auf dem Ausdruck zeigen: ABCD-EFGH-JKLM-NPQR */
export const codeFormen = (s) => (String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16).match(/.{1,4}/g) || []).join('-')
export const codeVoll = (s) => codeFormen(s).length === 19

/** Antwort von notfall_code_nutzen in Worten */
export function nutzenText(r) {
  if (r?.ok) return `Angemeldet. ${r.uebrig === 1 ? 'Noch 1 Notfall-Code' : `Noch ${r.uebrig} Notfall-Codes`} übrig. Bitte gleich die Code-App neu einrichten.`
  return {
    falsch: r?.uebrig > 0 ? `Der Code stimmt nicht oder wurde schon benutzt. Noch ${r.uebrig} ${r.uebrig === 1 ? 'Versuch' : 'Versuche'}.` : 'Der Code stimmt nicht. Zu viele Versuche: bitte eine Stunde warten.',
    pause: 'Zu viele falsche Versuche. Bitte eine Stunde warten.',
    anmelden: 'Deine Passwort-Eingabe ist zu lange her. Bitte abmelden, neu anmelden und den Code dann eingeben.',
  }[r?.grund] || 'Das hat nicht geklappt. Bitte neu anmelden.'
}
