// Kurzbefehle mit Ziffern: reine Regeln, testbar. Nur Wege, nichts davon ändert etwas.
export const KURZBEFEHLE = [
  { taste: '1', name: 'Übersicht', ziel: '/' },
  { taste: '2', name: 'Aufträge', ziel: '/auftraege' },
  { taste: '3', name: 'Terminplan', ziel: '/plan' },
  { taste: '4', name: 'Suchen', suche: true },
  { taste: '5', name: 'Neuer Auftrag', ziel: '/auftraege?neu=1' },
  { taste: '6', name: 'Check-in', ziel: '/checkin' },
  { taste: '7', name: 'Kunden', ziel: '/kunden' },
  { taste: '8', name: 'Rechnungen', ziel: '/rechnungen' },
  { taste: '9', name: 'Optik', ziel: '/einstellungen?b=geraet' },
]

/** So lange muss es vor und nach der Ziffer still sein */
export const RUHE = 250

/**
 * Nur eine einzelne Ziffer zählt. Handscanner und wer versehentlich „250“ neben das Feld tippt,
 * drücken mehrere Tasten kurz nacheinander: dann passiert nichts.
 * taste(e.key, Zeit, darf) bei jedem Tastendruck, los(ziffer) kommt nach der Ruhezeit.
 */
export function ziffernWaechter(los, { ruhe = RUHE, warten = setTimeout, vergessen = clearTimeout } = {}) {
  let uhr = null, letzte = -Infinity
  const stopp = () => { vergessen(uhr); uhr = null }
  return {
    stopp,
    taste(key, zeit, darf = true) {
      const still = zeit - letzte > ruhe
      if (key.length === 1) letzte = zeit   // Esc und Pfeile sind kein Tippen: danach darf die Ziffer sofort kommen
      stopp()
      if (darf && still && /^[1-9]$/.test(key)) uhr = warten(() => { uhr = null; los(key) }, ruhe)
    },
  }
}
