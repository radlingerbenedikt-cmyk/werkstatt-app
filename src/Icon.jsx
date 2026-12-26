import { useEffect, useState } from 'react'
import { aufTheme, nurDunkel, themeWahl } from './lib/theme'
import { themaSanft } from './lib/optik'

/** Schlichte Linien-Symbole (24×24), Farbe = Textfarbe */
const P = {
  glocke: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  ticket: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2',
  griff: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  handy: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  chat: 'M4 5h16v11H9l-5 4z',
  checkin: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 14l2.5 2.5 4.5-5',
  auftrag: 'M14.5 6.5a4 4 0 0 0-5.4 5.1L3.5 17.2a1.8 1.8 0 0 0 2.5 2.5l5.6-5.6a4 4 0 0 0 5.1-5.4l-2.4 2.4-2.2-.4-.4-2.2z',
  rechnung: 'M6 2h9l4 4v16H6zM15 2v4h4M9 11h7M9 15h7M9 19h4',
  mahnung: 'M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0',
  herz: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  bank: 'M3 9l9-5 9 5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18',
  reifen: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v5M12 16v5M3 12h5M16 12h5',
  koop: 'M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 2.2-5 5-5s5 2 5 5M12 20c0-3 2.2-5 5-5s5 2 5 5',
  hu: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6zM9 12l2 2 4-4',
  kalk: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  kunden: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.5a4 4 0 0 1 0 7M18 14c2.4.6 4 3 4 7',
  artikel: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  paket: 'M20 12l-8 8-9-9V3h8zM7.5 7.5h.01',
  inventur: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  lkw: 'M2 6h12v10H2zM14 10h4l3 3v3h-7M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  posteingang: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  lieferant: 'M3 21V10l5-3v3l5-3v3l5-3v14zM7 17h2M12 17h2M17 17h1',
  steuer: 'M6 2h12v20H6zM9 6h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15v3M9 18h.01M12 18h.01',
  import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
  einstellungen: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  sonne: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  mond: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  auto: 'M3 4h18v12H3zM8 20h8M12 16v4',
  abmelden: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  suche: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  plan: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M7 14h4M13 14h4M7 18h4',
  bestellung: 'M3 4h2l2 12h11l2-8H6M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  kamera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 9.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  telefon: 'M6 3h4l1.5 5-2.5 2a12 12 0 0 0 5 5l2-2.500 5 1.500v4a2 2 0 0 1-2 2C11 20 4 13 4 5a2 2 0 0 1 2-2z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  mikro: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  schluessel: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l9-9M16 7l3 3',
  funk: 'M2 9a15 15 0 0 1 20 0M5.500 13a10 10 0 0 1 13 0M9 16.500a5 5 0 0 1 6 0M12 20h.01',
  uhr: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  pkw: 'M3 17v-5l2-1 2-5h10l2 5 2 1v5zM5 17v2M19 17v2M5 11h14M7 14h.01M17 14h.01',
  barcode: 'M3 5v14M6.500 5v14M10 5v14M12 5v14M15.500 5v14M18 5v14M21 5v14',
  klammer: 'M20 11l-8.500 8.500a5 5 0 0 1-7-7L13 4a3.300 3.300 0 0 1 4.700 4.700l-8.500 8.500a1.600 1.600 0 0 1-2.300-2.300L14.500 7.500',
  fenster: 'M3 4h12v9H3zM9 13v7h12v-9h-6',
  auge: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  mehr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
}

export default function Icon({ name, size = 18, ...rest }) {
  const d = P[name]
  if (!d) return null
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={d} />
    </svg>
  )
}

/** Umschalter Hell / Auto / Dunkel */
export function ThemeSchalter({ kompakt, flaeche }) {
  const [w, setW] = useState(themeWahl())
  const [fest, setFest] = useState(nurDunkel())
  useEffect(() => aufTheme((x) => { setW(x); setFest(nurDunkel()) }), [])
  if (fest) return kompakt ? null : <small className="theme-fest">Dieses Aussehen ist immer dunkel.</small>
  const opt = [['hell', 'sonne', 'Hell'], ['auto', 'auto', 'Automatisch'], ['dunkel', 'mond', 'Dunkel']]
  return (
    <div className={`theme-schalter ${kompakt ? 'kompakt' : ''} ${flaeche ? 'hell-flaeche' : ''}`} role="radiogroup" aria-label="Darstellung">
      {opt.map(([k, ic, l]) => (
        <button key={k} type="button" role="radio" aria-checked={w === k} className={w === k ? 'an' : ''} onClick={(e) => themaSanft(k, e.currentTarget)} title={l}>
          <Icon name={ic} size={16} />{!kompakt && <span>{l}</span>}
        </button>
      ))}
    </div>
  )
}
