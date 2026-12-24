// Stufen und Schalter der Optik (reine Werte, testbar)
export const MISCHUNG = [
  ['bewegung', 'Sanfte Bewegung', 'Menü gleitet, Fenster und Karten kommen weich herein'],
  ['glas', 'Glas', 'Fenster, Menü und Leisten sind leicht durchscheinend'],
  ['verlauf', 'Farbverlauf', 'Weiche Farbflächen wandern sehr langsam im Hintergrund'],
  ['tiefe', '3D', 'Karten neigen sich am PC leicht zur Maus'],
]
export const STUFEN = {
  voll: { bewegung: true, glas: true, verlauf: true, tiefe: true },
  dezent: { bewegung: true, glas: true, verlauf: false, tiefe: false },
  aus: { bewegung: false, glas: false, verlauf: false, tiefe: false },
}
export const TEMPO = { schnell: { ms: 700, name: 'Schnell' }, ruhig: { ms: 2000, name: 'Ruhig' }, langsam: { ms: 3500, name: 'Sehr langsam' } }
/** Name der Stufe oder null bei eigener Mischung */
export const stufeVon = (o) => Object.keys(STUFEN).find((s) => MISCHUNG.every(([k]) => !!o[k] === STUFEN[s][k])) || null
/** Gespeichertes prüfen, Fehlendes ergänzen. Ohne Angaben: Dezent */
export function gueltig(g) {
  const o = { ...STUFEN.dezent, tempo: 'ruhig', leiste: true }
  for (const [k] of MISCHUNG) if (typeof g?.[k] === 'boolean') o[k] = g[k]
  if (Object.hasOwn(TEMPO, g?.tempo ?? '')) o.tempo = g.tempo
  if (typeof g?.leiste === 'boolean') o.leiste = g.leiste
  return o
}
