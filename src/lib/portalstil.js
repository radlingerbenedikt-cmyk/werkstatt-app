/** Ansichten des Kundenportals. Der Inhalt ist überall derselbe, nur Aufbau und Aussehen wechseln */
export const PORTAL_STILE = [
  ['klassisch', 'Klassisch', 'Alles untereinander, Abschnitte zum Aufklappen'],
  ['kacheln', 'Kacheln', 'Wie eine App: große Kacheln nebeneinander'],
  ['schlicht', 'Schlicht', 'Nur Stand, Termin, Nachricht und Rechnungen. Der Rest unter „Mehr“'],
  ['markant', 'Markant', 'Farbiger Kopf mit deinem Firmennamen, der Stand des Autos groß'],
]
export const portalStil = (s) => (PORTAL_STILE.some(([k]) => k === s) ? s : 'klassisch')
/** „?ansicht=kacheln“ am Link: zum Ausprobieren, ohne die Einstellung zu ändern */
export const stilAusLink = (hash) => { const a = new URLSearchParams(String(hash || '').split('?')[1] || '').get('ansicht'); return PORTAL_STILE.some(([k]) => k === a) ? a : null }
