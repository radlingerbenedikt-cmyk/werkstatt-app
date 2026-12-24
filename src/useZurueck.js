// Zurück-Taste (Android) und Zurück-Wischen (iPhone) schließen zuerst das offene Fenster, statt die Seite zu verlassen.
//
// Beim Öffnen kommt ein Merker in den Verlauf: gleiche Adresse, gleicher Router-Schlüssel, dazu die Tiefe („fenster“).
// Beim Schließen bleibt er liegen. Ihn mit history.back() zu entfernen wäre gefährlich: Das läuft verzögert und würde
// einen Seitenwechsel direkt nach dem Speichern wieder rückgängig machen. Das nächste Fenster benutzt ihn weiter,
// und beim Zurückgehen ohne offenes Fenster wird er übersprungen. Ersetzt eine Seite beim Schließen ihre Adresse
// (Tickets: ?id=…), merkt sich der neue Eintrag in „darunter“, wie viele verbrauchte Einträge unter ihm liegen.
import { useEffect, useRef } from 'react'

const offen = []   // Schließen-Funktionen, das oberste Fenster steht hinten
const lage = () => { const s = window.history.state; return { ort: window.location.href, key: s?.key ?? '', tiefe: s?.fenster || 0, darunter: s?.darunter || 0, verbraucht: s?.verbraucht } }
let vorher = null

/** Was tun, wenn der Verlauf von „vor“ nach „nach“ gesprungen ist? */
export function schritt(vor, nach, anzahl) {
  // Eingetippte Adressen und Lesezeichen haben gar keinen Schlüssel: erst Schlüssel und Adresse zusammen sagen „dieselbe Seite“
  if (vor.key !== nach.key || vor.ort !== nach.ort) return vor.darunter && !vor.tiefe && vor.verbraucht === nach.key + nach.ort ? 'weiter' : null   // null: echter Seitenwechsel
  if (nach.tiefe >= vor.tiefe) return null   // vorwärts
  return anzahl > 0 ? 'schliessen' : 'weiter'
}

function merkerSetzen() {
  while (lage().tiefe < offen.length) window.history.pushState({ ...window.history.state, fenster: lage().tiefe + 1 }, '')
  vorher = lage()
}

if (typeof window !== 'undefined') {
  vorher = lage()
  // Seitenwechsel über Links lösen kein Ereignis aus: hier mitlesen, damit der Stand vor jedem Zurück bekannt ist
  for (const art of ['pushState', 'replaceState']) {
    const echt = window.history[art]
    window.history[art] = function (state, ...a) {
      const { tiefe, darunter, key, ort, verbraucht } = lage()
      const neu = art === 'replaceState' && tiefe + darunter && !state?.fenster ? { ...state, darunter: tiefe + darunter, verbraucht: tiefe ? key + ort : verbraucht } : state
      const r = echt.call(this, neu, ...a); vorher = lage(); return r
    }
  }
  // Läuft vor dem Router, weil dieses Modul früher geladen ist. Übersprungene Einträge bekommt er nicht zu sehen.
  window.addEventListener('popstate', (e) => {
    const vor = vorher, nach = vorher = lage(), was = schritt(vor, nach, offen.length)
    if (was === 'schliessen') {
      offen.at(-1).current()
      setTimeout(() => { if (offen.length > lage().tiefe) merkerSetzen() }, 300)   // das Fenster wollte offen bleiben
    } else if (was === 'weiter') { e.stopImmediatePropagation(); window.history.go(-1 - nach.tiefe - nach.darunter) }
  })
}

/** schliessen: wie das ✕ im Fenster, an: ob es gerade offen ist */
export function useZurueck(schliessen, an = true) {
  const ref = useRef(schliessen)
  ref.current = schliessen
  useEffect(() => {
    if (!an) return
    offen.push(ref); merkerSetzen()
    return () => { offen.splice(offen.indexOf(ref), 1) }
  }, [an])
}
