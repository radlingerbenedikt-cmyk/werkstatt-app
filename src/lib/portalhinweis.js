// Kundenportal: Hinweis im Browser des Kunden, solange der Tab offen ist.

/** Nachrichten der Werkstatt, die seit dem letzten Blick dazugekommen sind. bekannt = null: erster Aufruf, nichts melden */
export const neueVonWerkstatt = (liste, bekannt) => (bekannt ? liste.filter((n) => n.von === 'werkstatt' && !bekannt.has(n.id)) : [])

/** Kann und darf dieser Browser Hinweise zeigen? 'geht' | 'fragen' | 'nein' */
export function hinweisStand(N = globalThis.Notification) {
  if (typeof N === 'undefined' || N.permission === 'denied') return 'nein'
  return N.permission === 'granted' ? 'geht' : 'fragen'
}
