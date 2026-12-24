// „Altes Programm“: Aus einer Röhrenfarbe entstehen alle Töne, einfarbig oder mehrfarbig, für Nacht und Tag (reine Rechnung, testbar)
import { bis, mische } from './firmenfarbe.js'

export const ROHR = [['#58ff92', 'Grün'], ['#ffb640', 'Bernstein'], ['#6fd6ff', 'Eisblau'], ['#e6ece6', 'Weiß']]
const STATUS = { dark: { ok: '#5dff8f', err: '#ff7f78', warn: '#ffd85c', info: '#6fdcff' }, light: { ok: '#0b6b2c', err: '#b3201c', warn: '#7a5200', info: '#0b5a8f' } }
export const ALT_VORGABE = { farbe: ROHR[0][0], bunt: false, gross: false, roehre: true }

/** Gespeichertes prüfen, Fehlendes ergänzen */
export function altGueltig(g) {
  const o = { ...ALT_VORGABE }
  if (typeof g?.farbe === 'string' && /^#[0-9a-f]{6}$/i.test(g.farbe)) o.farbe = g.farbe.toLowerCase()
  for (const k of ['bunt', 'gross', 'roehre']) if (typeof g?.[k] === 'boolean') o[k] = g[k]
  return o
}

function toene(farbe, bunt, thema) {
  const d = thema === 'dark', grund = d ? '#000000' : '#ffffff', zu = d ? '#ffffff' : '#000000'
  const f = bis(farbe, zu, [d ? '#141414' : '#f0f0f0'], 9), ton = (t) => mische(grund, f, t)
  const bg = ton(d ? 0.025 : 0.045), s3 = ton(d ? 0.15 : 0.1), matt = bis(mische(f, grund, d ? 0.32 : 0.25), zu, [s3], 6.3)
  const v = {
    bg, surface: ton(d ? 0.045 : 0.015), 'surface-2': ton(d ? 0.085 : 0.055), 'surface-3': s3, line: ton(0.3), 'line-strong': ton(0.5), 'input-bg': ton(d ? 0.07 : 0.02),
    text: f, muted: matt, faint: matt, accent: f, 'accent-hover': mische(f, zu, 0.35), 'accent-soft': ton(d ? 0.16 : 0.1), 'accent-text': f, 'on-accent': bg, 'accent-2': matt, focus: mische(grund, f, 0.6),
    side: ton(d ? 0.02 : 0.07), 'side-2': s3, 'side-text': matt, 'side-strong': f, 'side-line': ton(0.5), hell: bunt ? zu : f,
  }
  for (const [k, roh] of Object.entries(STATUS[thema])) {
    if (!bunt) { Object.assign(v, { [k]: f, [`${k}-soft`]: ton(d ? 0.09 : 0.06), [`${k}-text`]: f, [`${k}-line`]: ton(0.5) }); continue }
    const sanft = mische(bg, roh, d ? 0.16 : 0.1), t = bis(roh, zu, [s3, sanft], 5.2)
    Object.assign(v, { [k]: t, [`${k}-soft`]: sanft, [`${k}-text`]: t, [`${k}-line`]: mische(bg, roh, 0.55) })
  }
  return { ...v, betrag: v['warn-text'] }
}
export const altToene = ({ farbe, bunt } = ALT_VORGABE) => ({ light: toene(farbe, bunt, 'light'), dark: toene(farbe, bunt, 'dark') })
