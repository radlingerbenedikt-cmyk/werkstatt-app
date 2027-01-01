/** Ansicht je Rolle. Ändert nur, was zuerst zu sehen ist. Gesperrt wird damit nichts, das machen allein die Rechte */
export const ROLLEN = {
  chef: { name: 'Chef', unten: ['/', '/halle', '/plan', '/rechnungen'], zu: [], start: 'standard', zweite: 'auswertung' },
  annahme: { name: 'Annahme', unten: ['/', '/checkin', '/plan', '/auftraege'], zu: ['Lager & Einkauf', 'Büro'], start: 'standard', zweite: 'auswertung' },
  werkstatt: { name: 'Werkstatt', unten: ['/', '/halle', '/stempeluhr', '/scannen'], zu: ['Büro'], start: 'mechaniker' },
  buero: { name: 'Büro', unten: ['/', '/rechnungen', '/bank', '/plan'], zu: ['Werkstatt'], start: 'buero', zweite: 'auswertung' },
}
/** Ohne eigene Wahl aus den Rechten. Unbekannte Rechte (Demo, offline) heißen: alles zeigen */
export const rolleAusRechten = (darf) => (darf('chef') ? 'chef' : darf('bank') ? 'buero' : darf('rechnungen') ? 'annahme' : 'werkstatt')
export const rolleFuer = (darf, stand) => (Object.hasOwn(ROLLEN, stand?.rolle || '') ? stand.rolle : rolleAusRechten(darf))
