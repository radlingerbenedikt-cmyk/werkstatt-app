/** Piktogramme für Durchsicht und Warnleuchten (48×48, Linien in Textfarbe). k = Kreise [x, y, r], t = Text */
const SCHEIBE = 'M11 12h26l7 22H4z'
const OELKANNE = 'M5 21l8 2 4-5h12l3 4 12-5-11 14v6H14v-9l-8-3zM19 18v-4h8v4'
const BATTERIE = 'M6 16h36v22H6zM11 16v-5h6v5M31 16v-5h6v5M11 26h7M30 26h7M33.5 22.5v7'
const THERMO = 'M20 27V8a4 4 0 0 1 8 0v19M28 12h7M28 19h7M4 40c3.3-3 6.7-3 10 0s6.700 3 10 0 6.700-3 10 0 6.700 3 10 0'
const FLASCHE = 'M18 5h9v8l7 8v22H13V21l5-8z'
const WISCHER_FELD = 'M8 10h32v22H8z'
const P = {
  scheibe: { d: SCHEIBE + 'M27 17l-4 5 5 2-4 6M28 24l6-1M23 22l-5-2' },
  wischer: { d: SCHEIBE + 'M20 42l9-20M21 18l16 8' },
  wischer_hinten: { d: WISCHER_FELD + 'M24 40l-6-16M12 27l12-6' },
  licht_vorn: { d: 'M23 12c-10 0-16 5-16 12s6 12 16 12zM29 14h13M29 21h13M29 28h13M29 35h13' },
  licht_hinten: { d: 'M27 10h13v28H27zM27 24h13M20 15L8 12M20 24H6M20 33L8 36' },
  scheinwerfer: { d: 'M4 26c4-10 20-15 40-13l-4 17c-12 5-26 5-36-4zM10 40l3-4M20 42l2-4M30 42l1-4', k: [[29, 23, 6]] },
  karosserie: { d: 'M7 33H4v-8l8-3 6-9h15l7 9 4 2v9h-3M16 33h16M20 17l5 3-3 3 6 3', k: [[11.5, 33, 4.500], [36.5, 33, 4.500]] },
  reifen: { d: 'M15 5h18a3 3 0 0 1 3 3v32a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM24 5v38M12 12l7 4M12 21l7 4M12 30l7 4M36 12l-7 4M36 21l-7 4M36 30l-7 4' },
  oel: { d: OELKANNE + 'M43 26v5' },
  kuehlmittel: { d: THERMO, k: [[24, 30, 4.500]] },
  bremsfluessigkeit: { d: 'M10 11a19 19 0 0 0 0 26M38 11a19 19 0 0 1 0 26M24 16c3.500 4.500 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.500 5.500-10z', k: [[24, 24, 13]] },
  wischwasser: { d: 'M10 25h28l6 16H4zM24 34V12M24 12c-3-6-10-5-12 2M24 12c3-6 10-5 12 2' },
  batterie: { d: BATTERIE },
  riemen: { d: 'M7.500 24.500L29 8M23 39.500L42.500 20', k: [[15, 32, 10.500], [15, 32, 2], [35.500, 13.500, 8], [35.500, 13.500, 1.500]] },
  luftfilter: { d: 'M5 13h38v22H5zM9 30l4-12 4 12 4-12 4 12 4-12 4 12 4-12 2 6' },
  innenraumfilter: { d: 'M18 7h12v34H18zM18 14l12 4M18 22l12 4M18 30l12 4M4 17h9M4 24h9M4 31h9M35 24h9M40 20l4 4-4 4' },
  klima: { d: 'M24 5v38M7.500 14.500l33 19M40.500 14.500l-33 19M19 9l5 4 5-4M19 39l5-4 5 4M7 21l6-3-1-7M41 27l-6 3 1 7M41 21l-6-3 1-7M7 27l6 3-1 7' },
  verbandskasten: { d: 'M6 14h36v27H6zM17 14V8h14v6M24 20v15M16.500 27.500h15' },
  warndreieck: { d: 'M24 6l20 35H4zM24 19l8.500 15h-17z' },
  schluessel: { d: 'M22 24h21v8M34 24v6', k: [[13.500, 24, 8.500], [13.500, 24, 2]] },
  bremse: { d: 'M33 10a18 18 0 0 1 0 28l5 4a24 24 0 0 0 0-36z', k: [[20, 24, 15], [20, 24, 5], [20, 13.500, 1], [20, 34.500, 1], [9.500, 24, 1]] },
  stossdaempfer: { d: 'M24 3v6M14 9h20M15 9l18 5-18 5 18 5-18 5 18 5M14 34h20M19 34v7h10v-7M24 41v4' },
  lenkung: { d: 'M19 23L6.500 20M29 23l12.500-3M24 29v13', k: [[24, 24, 18], [24, 24, 5]] },
  manschette: { d: 'M3 24h8M37 24h8M11 12v24M17 15v18M23 17v14M29 19v10M35 20.500v7M11 12l24 8.500M11 36l24-8.500' },
  auspuff: { d: 'M3 20h9M3 28h9M12 15h20v18H12zM32 21h5M32 27h5M41 16c3 2 0 4 3 6M41 26c3 2 0 4 3 6' },
  oelverlust: { d: 'M5 15h38M10 15l3-8h22l3 8M24 20c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 43h30' },
  unterboden: { d: 'M6 22v-7l7-2 5-7h12l5 7 7 2v7zM13 22v4h22v-4M8 34l4-4 5 5 5-6 6 6 5-5 7 5M10 42h.01M18 41h.01M26 42h.01M34 41h.01' },
  raeder: { d: 'M24 6v13M24 29v13M42 24H29M19 24H6M36.700 11.300l-9.200 9.200M20.500 27.500l-9.200 9.200', k: [[24, 24, 19], [24, 24, 12], [24, 24, 4]] },
  hu: { d: 'M24 4l16 6v12c0 9-6 17-16 22C14 39 8 31 8 22V10zM16 23l6 6 11-12' },
  saisoncheck: { d: 'M24 4v5M24 39v5M4 24h5M39 24h5M10 10l3.500 3.500M34.500 34.500L38 38M10 38l3.500-3.500M34.500 13.500L38 10', k: [[24, 24, 9]] },
  waesche: { d: 'M8 41H5v-7l7-3 5-8h14l5 8 7 3v7h-3M16 41h16M13 5v6M24 4v6M35 5v6M18 13v4M30 13v4', k: [[12, 41, 3.500], [36, 41, 3.500]] },
  innenreinigung: { d: 'M14 5h8l3 20h12v9H15zM17 34v8M35 34v8M36 6v9M31.500 10.500h9' },
  versiegelung: { d: SCHEIBE + 'M18 17c2 3 3 4.200 3 6a3 3 0 0 1-6 0c0-1.800 1-3 3-6zM31 19c2 3 3 4.200 3 6a3 3 0 0 1-6 0c0-1.800 1-3 3-6zM6 41h36' },
  oel_liter: { d: FLASCHE + 'M23.500 22c3 4 4.500 6 4.500 8.500a4.500 4.500 0 0 1-9 0c0-2.500 1.500-4.500 4.500-8.500z' },
  // Warnleuchten
  motor: { d: 'M11 18h6l3-4h11l3 4h4l3 5v11h-5l-3 5H18l-4-5h-3zM5 21v12M11 27H5M20 8h12M26 8v6M41 28h3' },
  abs: { d: 'M9 11a19 19 0 0 0 0 26M39 11a19 19 0 0 1 0 26', k: [[24, 24, 14]], t: 'ABS' },
  airbag: { d: 'M14 18l3 14h12l5 10M17 32l-5 9M15 23l8 3', k: [[14, 11, 4.500], [32, 19, 8]] },
  oeldruck: { d: OELKANNE + 'M43 26v5' },
  bremswarnung: { d: 'M9 11a19 19 0 0 0 0 26M39 11a19 19 0 0 1 0 26M24 16v10M24 32v.01', k: [[24, 24, 14]] },
  reifendruck: { d: 'M15 6C5 14 6 28 14 37h20c8-9 9-23-1-31M11 43h26M15 37v6M21 37v6M27 37v6M33 37v6M24 13v11M24 30v.01' },
  esp: { d: 'M10 22v-6l5-2 3-7h12l3 7 5 2v6zM16 16h.01M32 16h.01M17 28c-6 4 4 6-2 10-3 2-2 4 0 6M33 28c-6 4 4 6-2 10-3 2-2 4 0 6' },
  service: { d: 'M30 8a10 10 0 0 0-13.500 12.500L6 31a5 5 0 0 0 7.500 7.500L24 28a10 10 0 0 0 12.500-13.500L30.500 20l-5.500-1-1-5z' },
}
export const PIKTOGRAMME = Object.keys(P)

export default function Piktogramm({ name, size = 44 }) {
  const p = P[name] || P.hu
  return (
    <svg className="piktogramm" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={p.d} />
      {p.k?.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
      {p.t && <text x="24" y="28.500" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor" stroke="none">{p.t}</text>}
    </svg>
  )
}
