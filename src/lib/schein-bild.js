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

/**
 * Um wie viel Grad steht die Schrift schief? (−15…15, positiv = im Uhrzeigersinn gekippt; auch bei Fotos im Hochformat)
 * rgba kommt aus schriftHervorheben(). Steht der Text gerade, fallen dunkle Punkte auf wenige Zeilen, sonst verschmieren sie.
 */
export function schraeglage(rgba, breite, hoehe) {
  const px = [], py = []
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) if (rgba[(y * breite + x) * 4] < 110) { px.push(x - breite / 2); py.push(y - hoehe / 2) }
  if (px.length < 200) return 0
  const schritt = Math.max(1, Math.floor(px.length / 60000)), mitte = Math.ceil(Math.hypot(breite, hoehe) / 2) + 2
  const zahl = new Float64Array(mitte * 2)
  const schaerfe = (grad, quer) => {
    const c = Math.cos(grad * Math.PI / 180), s = Math.sin(grad * Math.PI / 180)
    zahl.fill(0)
    for (let i = 0; i < px.length; i += schritt) zahl[Math.round(quer ? px[i] * c + py[i] * s : py[i] * c - px[i] * s) + mitte]++
    let n = 0
    for (let i = 1; i < zahl.length; i++) n += (zahl[i] - zahl[i - 1]) ** 2
    return n
  }
  const suche = (quer) => {
    let g = 0, wert = 0, summe = 0, k = 0
    for (let a = -15; a <= 15; a += 0.5) { const v = schaerfe(a, quer); summe += v; k++; if (v > wert) { wert = v; g = a } }
    for (let a = g - 0.4, e = g + 0.45; a < e; a += 0.1) { const v = schaerfe(a, quer); if (v > wert) { wert = v; g = a } }
    return { g, deutlich: wert / (summe / k) }
  }
  const a = suche(false), b = suche(true), best = a.deutlich >= b.deutlich ? a : b
  return best.deutlich < 1.15 ? 0 : Math.round(best.g * 10) / 10
}

/** Dunkles, das den oberen oder unteren Rand berührt (Falzlinie, angeschnittene Nachbarzeile), weiß machen; frei stehende Schrift bleibt */
export function randFrei(rgba, breite, hoehe) {
  const offen = []
  const nimm = (x, y) => { const i = (y * breite + x) * 4; if (rgba[i] < 215) { rgba[i] = rgba[i + 1] = rgba[i + 2] = 255; offen.push([x, y]) } }
  for (let x = 0; x < breite; x++) { nimm(x, 0); nimm(x, hoehe - 1) }
  while (offen.length) {
    const [x, y] = offen.pop()
    for (let b = Math.max(0, y - 1); b <= Math.min(hoehe - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(breite - 1, x + 1); a++) nimm(a, b)
  }
  return rgba
}
