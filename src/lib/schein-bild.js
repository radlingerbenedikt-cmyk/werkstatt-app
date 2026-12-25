/**
 * Foto fürs Lesen vorbereiten: grau, Schatten und Untergrundmuster weg, dunkle Schrift bleibt.
 * Reine Rechenfunktion (kein Browser nötig). rgba: Uint8ClampedArray aus dem Canvas; wird überschrieben.
 */
export function schriftHervorheben(rgba, breite, hoehe) {
  const kachel = Math.max(8, Math.round(Math.max(breite, hoehe) / 100))
  const kx = Math.ceil(breite / kachel), ky = Math.ceil(hoehe / kachel)
  const grau = new Uint8Array(breite * hoehe)
  for (let i = 0, j = 0; i < grau.length; i++, j += 4) grau[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8
  // Papierhelligkeit je Kachel: der Wert, unter dem 80 % der Punkte liegen. Schrift ist immer in der Minderheit
  const papier = new Float32Array(kx * ky)
  const zahl = new Uint32Array(256)
  for (let y = 0; y < ky; y++) for (let x = 0; x < kx; x++) {
    zahl.fill(0)
    let n = 0
    for (let b = y * kachel; b < Math.min(hoehe, (y + 1) * kachel); b += 2) for (let a = x * kachel; a < Math.min(breite, (x + 1) * kachel); a += 2) { zahl[grau[b * breite + a]]++; n++ }
    let v = 255
    for (let rest = n * 0.2; v > 0 && (rest -= zahl[v]) > 0;) v--
    papier[y * kx + x] = Math.max(40, v)
  }
  const wert = (x, y) => papier[Math.min(ky - 1, Math.max(0, y)) * kx + Math.min(kx - 1, Math.max(0, x))]
  for (let y = 0, i = 0, j = 0; y < hoehe; y++) {
    const fy = (y + 0.5) / kachel - 0.5, y0 = Math.floor(fy), ty = fy - y0
    for (let x = 0; x < breite; x++, i++, j += 4) {
      const fx = (x + 0.5) / kachel - 0.5, x0 = Math.floor(fx), tx = fx - x0
      const p = (wert(x0, y0) * (1 - tx) + wert(x0 + 1, y0) * tx) * (1 - ty) + (wert(x0, y0 + 1) * (1 - tx) + wert(x0 + 1, y0 + 1) * tx) * ty
      const v = grau[i] / p                       // 1 = Papier, 0 = schwarz
      const w = v >= 0.88 ? 255 : v <= 0.35 ? 0 : ((v - 0.35) / 0.53) * 255
      rgba[j] = rgba[j + 1] = rgba[j + 2] = w
      rgba[j + 3] = 255
    }
  }
  return rgba
}
