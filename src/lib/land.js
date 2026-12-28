/** Länder für die Kundenanschrift: [Kürzel, Name, Muster der Postleitzahl, Beschreibung] */
const N = (n) => new RegExp(`^\\d{${n}}$`)
const LAND = [
  ['DE', 'Deutschland', N(5), 'fünf Ziffern'], ['AT', 'Österreich', N(4), 'vier Ziffern'], ['CH', 'Schweiz', N(4), 'vier Ziffern'], ['LI', 'Liechtenstein', N(4), 'vier Ziffern'],
  ['IT', 'Italien', N(5), 'fünf Ziffern'], ['FR', 'Frankreich', N(5), 'fünf Ziffern'], ['LU', 'Luxemburg', N(4), 'vier Ziffern'], ['BE', 'Belgien', N(4), 'vier Ziffern'],
  ['NL', 'Niederlande', /^\d{4} ?[A-Z]{2}$/i, 'vier Ziffern und zwei Buchstaben'], ['DK', 'Dänemark', N(4), 'vier Ziffern'], ['PL', 'Polen', /^\d\d-?\d{3}$/, 'fünf Ziffern, z. B. 00-950'],
  ['CZ', 'Tschechien', /^\d{3} ?\d\d$/, 'fünf Ziffern'], ['SK', 'Slowakei', /^\d{3} ?\d\d$/, 'fünf Ziffern'], ['HU', 'Ungarn', N(4), 'vier Ziffern'], ['SI', 'Slowenien', N(4), 'vier Ziffern'],
  ['HR', 'Kroatien', N(5), 'fünf Ziffern'], ['RO', 'Rumänien', N(6), 'sechs Ziffern'], ['BG', 'Bulgarien', N(4), 'vier Ziffern'],
]
const finde = (k) => LAND.find(([x]) => x === k)
/** Auswahl fürs Formular. Ein übernommenes Kürzel, das hier fehlt, bleibt wählbar */
export const laender = (jetzt) => [...LAND.map(([value, label]) => ({ value, label })), ...(jetzt && !finde(jetzt) ? [{ value: jetzt, label: jetzt }] : [])]
/** Letzte Zeile der Anschrift: nur bei Adressen im Ausland, in Großbuchstaben wie bei der Post */
export const landZeile = (k) => (k && k !== 'DE' ? (finde(k)?.[1] || k).toUpperCase() : null)
export function plzFehler(v, land) {
  const p = String(v ?? '').trim(), l = finde(land || 'DE')
  if (!p || !l || l[2].test(p)) return ''
  return l[0] === 'DE' ? 'Die Postleitzahl hat fünf Ziffern. Adresse im Ausland? Dann das Land umstellen' : `Postleitzahl in ${l[1]}: ${l[3]}`
}
