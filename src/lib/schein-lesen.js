/**
 * Fahrzeugschein (Zulassungsbescheinigung Teil I) aus erkannten Wörtern zusammensetzen. Ohne KI-Dienst, nur feste Regeln.
 * Die gedruckten Feldnamen sind winzig und werden oft falsch gelesen. Darum zählt zuerst die Form des Werts (FIN mit
 * Prüfziffer, Datum neben HSN, PLZ mit Ort) und seine Lage zur FIN-Zeile.
 * woerter: [{ text, conf, x0, y0, x1, y1 }] → Rohwerte für pruefeSchein() und die Liste `unsicher`.
 */
import { finPruefziffer } from './eingabe.js'
import { ALLE, NUR_SCHEIN } from './scheinfelder.js'

const MARKEN = ['Abarth', 'Aiways', 'Alfa Romeo', 'Alpine', 'Aston Martin', 'Audi', 'Bentley', 'BMW', 'BYD', 'Cadillac', 'Chevrolet', 'Chrysler', 'Citroën', 'Cupra', 'Dacia', 'Daewoo', 'Daihatsu', 'Dodge', 'DS', 'Ferrari', 'Fiat', 'Ford', 'Genesis', 'GWM', 'Honda', 'Hyundai', 'Ineos', 'Infiniti', 'Isuzu', 'Iveco', 'Jaguar', 'Jeep', 'Kia', 'KTM', 'Lada', 'Lamborghini', 'Lancia', 'Land Rover', 'Lexus', 'Lotus', 'Lynk & Co', 'MAN', 'Maserati', 'Mazda', 'Mercedes-Benz', 'MG', 'Mini', 'Mitsubishi', 'Nio', 'Nissan', 'Opel', 'Peugeot', 'Piaggio', 'Polestar', 'Porsche', 'Renault', 'Rolls-Royce', 'Rover', 'Saab', 'Seat', 'Skoda', 'Smart', 'SsangYong', 'Subaru', 'Suzuki', 'Tesla', 'Toyota', 'Triumph', 'Vauxhall', 'Volkswagen', 'Volvo', 'VW', 'Xpeng', 'Yamaha']
const STOFFE = ['BENZIN', 'SUPER', 'SUPER PLUS', 'DIESEL', 'ELEKTRO', 'LPG', 'CNG', 'ERDGAS', 'NG', 'WASSERSTOFF', 'ETHANOL', 'FLÜSSIGGAS', 'BENZIN/ELEKTRO', 'DIESEL/ELEKTRO', 'BENZIN/E', 'DIESEL/E', 'HYBR.BENZIN/E', 'HYBR.DIESEL/E', 'OFFENB.EXT.AUFL.HYBR.', 'BENZIN/LPG', 'BENZIN/CNG', 'BIFUEL', 'VIELSTOFF']
const FIRMA = /\b(GMBH|MBH|UG|AG|KG|OHG|GBR|SE|E\.?\s?K|E\.?\s?V|LTD|LEASING|BANK|INH\.?)\b/

const kern = (s) => s.toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '')
const zuZiffern = (s) => s.toUpperCase().replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8')
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] ?? 0 }

/** Wie viele Zeichen muss man ändern? */
export function abstand(a, b) {
  let v = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const n = [i]
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    v = n
  }
  return v[b.length]
}
/** Bester Eintrag aus einer Liste; kurze Wörter müssen genau stimmen */
function ausListe(text, liste) {
  const t = kern(text)
  if (t.length < 2) return null
  const best = liste.map((e) => ({ e, d: abstand(t, kern(e)) })).sort((a, b) => a.d - b.d)[0]
  return best.d <= Math.floor(kern(best.e).length / 5) ? { wert: best.e, genau: best.d === 0 } : null
}

/** Schiefes Foto: Neigung aus Wörtern derselben Zeile, danach stehen Zeilen waagerecht */
function geradeRichten(woerter) {
  const w = woerter.filter((x) => x.text.trim()).map((x) => ({ ...x, text: x.text.trim(), h: x.y1 - x.y0, x: x.x0, m: (x.y0 + x.y1) / 2 }))
  const hoch = median(w.filter((x) => kern(x.text).length >= 3).map((x) => x.h)) || 20
  const n = []
  for (const a of w) {
    const b = w.filter((x) => x.x0 > a.x1 && x.x0 - a.x1 < hoch * 14 && Math.abs(x.m - a.m) < (x.x0 - a.x0) * 0.12 + 2 && Math.abs(x.h - a.h) < hoch * 0.35).sort((p, q) => p.x0 - q.x0)[0]
    if (b) n.push((b.m - a.m) / ((b.x0 + b.x1) / 2 - (a.x0 + a.x1) / 2))
  }
  const steigung = median(n)
  return { hoch, w: w.map((x) => ({ ...x, y: x.m - steigung * ((x.x0 + x.x1) / 2) })) }
}
/** Wörter zu Zeilen; innerhalb einer Zeile von links nach rechts */
function zeilen(w, hoch) {
  const l = []
  for (const x of [...w].sort((a, b) => a.y - b.y)) {
    const z = l.at(-1)
    if (z && x.y - z.y < hoch * 0.55) { z.w.push(x); z.y = z.w.reduce((n, a) => n + a.y, 0) / z.w.length } else l.push({ y: x.y, w: [x] })
  }
  for (const z of l) z.w.sort((a, b) => a.x0 - b.x0)
  return l
}
const RAND = /^[^A-Z0-9ÄÖÜ(]+|[^A-Z0-9ÄÖÜ.)]+$/gi
const text = (w) => w.map((x) => x.text).join(' ').replace(/\s+/g, ' ').trim()
/** Flecken und Linien am Rand („"MÜLLER“, „ENDORF °“) gehören nicht zum Wert */
const wertText = (w) => text(w).replace(RAND, '').replace(/(\S)- (?=\S)/g, '$1-').replace(/^[C€]\W?[1I]\W?[1-3]\s+(?=\S)/i, '').trim()
const sicherheit = (w) => (w.length ? Math.min(...w.map((x) => x.conf)) : 0)

function finSuchen(w, hoch) {
  let best = null
  for (const a of w) {
    // Eine FIN zerfällt beim Lesen gern in zwei, drei Stücke
    const reihe = w.filter((x) => x.x0 >= a.x0 && Math.abs(x.y - a.y) < hoch * 0.6).sort((p, q) => p.x0 - q.x0)
    let s = '', teile = []
    for (const x of reihe) {
      if (teile.length && x.x0 - teile.at(-1).x1 > hoch) break
      s += kern(x.text); teile = [...teile, x]
      if (s.length >= 17) break
    }
    // Eine 0 wird manchmal doppelt gelesen („O0“)
    if (s.length === 18) s = s.replace(/O0|0O/, '0')
    if (s.length !== 17) continue
    const fin = s.replace(/[OQ]/g, '0').replace(/I/g, '1')
    const soll = finPruefziffer(fin)
    if (!soll || !/\d{4}$/.test(fin) || (fin.match(/\d/g) || []).length < 5) continue
    const rechts = reihe.filter((x) => x.x0 > teile.at(-1).x1 && x.x0 - teile.at(-1).x1 < hoch * 16)
    const passt = rechts.some((x) => kern(x.text).replace(/[OQ]/g, '0').replace(/I/g, '1') === soll)
    const k = { fin, passt, teile, x: a.x0, xe: teile.at(-1).x1, y: a.y, punkte: (passt ? 100 : 0) + sicherheit(teile) / 2 - teile.length * 30 }
    if (!best || k.punkte > best.punkte) best = k
  }
  return best
}

const datumAus = (t) => {
  const m = /(\d{2})[.,]?(\d{2})[.,]?((?:19|20)\d{2})/.exec(zuZiffern(t).replace(/\s/g, ''))
  if (!m) return null
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]))
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[1] ? `${m[3]}-${m[2]}-${m[1]}` : null
}
const KZ = /^([A-ZÄÖÜ]{1,3})[-–—.\s]+([A-Z]{1,2})\s*(\d{1,4})\s*([EH]?)$/
export function kennzeichenAus(t) {
  const s = t.toUpperCase().replace(/\s+/g, ' ').replace(RAND, '').replace(/O0|0O/g, 'O').replace(/^([A-ZÄÖÜ]{1,3}-[A-Z]{1,2} \d{1,4}[EH]?) .{1,3}$/, '$1')
  const m = KZ.exec(s) || KZ.exec(s.replace(/^([A-ZÄÖÜ]{1,3}[-–—.\s]+)([A-Z0])([A-Z0]?)(\s)/, (_, a, b, c, d) => a + (b + c).replace(/0/g, 'O') + d))
    || KZ.exec(s.replace(/([\dOIL]{1,4})([EH]?)$/, (_, z, e) => zuZiffern(z) + e))
  return m && m[3][0] !== '0' ? `${m[1]}-${m[2]} ${m[3]}${m[4]}` : null
}

const CODES = new Map(ALLE.filter((x) => x.code && !x.halter && !['A', 'HU', '2.2+'].includes(x.code)).map((x) => [x.code.replace(/[./]/g, ''), x]))
/** Kleiner Feldname → Feld. „21“ und „22“ gibt es mit und ohne Punkt; ohne lesbaren Punkt entscheidet die Lage zur FIN */
function codeAus(t, unterFin) {
  const s = t.toUpperCase().replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, ''), k = s.replace(/[^A-Z0-9]/g, '')
  if (k === '21' || k === '22') return unterFin ? ALLE.find((x) => x.code === k) : ALLE.find((x) => x.code === `2.${k[1]}`)
  return CODES.get(k) || CODES.get(k.replace(/^[O0](?=[12]$)/, 'O').replace(/^V[JT]$/, 'V7')) || null
}
const FARBEN = ['WEISS', 'GELB', 'ORANGE', 'ROT', 'VIOLETT', 'BLAU', 'GRÜN', 'GRAU', 'BRAUN', 'SCHWARZ', 'SILBER']
const FARBE = new RegExp(`^(${FARBEN.join('|')})([/-](${FARBEN.join('|')}))?$`)
const NACH_FORM = [
  ['P.2/P.4', (t) => (/^\d{2,3}\/\d{4,5}$/.test(t) ? t : null)],
  ['R', (t) => (FARBE.test(t) ? t : null)],
  ['K', (t) => (/^E\d{1,2}\*\d{2,4}\/\d{2,4}\*\d{4}\*\d{2}$/.test(t) ? t : null)],
]
/** Alle übrigen Felder: Wert steht rechts neben dem kleinen Feldnamen und muss zur Form des Feldes passen */
function weitereFelder(w, f, h, breite, setze) {
  const rechts = w.filter((x) => x.x1 > f.x - breite * 0.2)
  const namen = rechts.filter((x) => x.h < h * 0.8 && x.text.length <= 8).map((x) => ({ ...x, feld: codeAus(x.text, x.y > f.y + h) })).filter((x) => x.feld)
  const werte = rechts.filter((x) => x.h > h * 0.62 && kern(x.text) && !namen.includes(x) && !namen.some((n) => n.x0 === x.x0 && n.y0 === x.y0))
  const nimm = new Set()
  for (const n of namen.sort((a, b) => b.conf - a.conf)) {
    const { k, form, zeilen: mehrere, datum: alsDatum } = n.feld
    if (!NUR_SCHEIN.includes(k) || nimm.has(k)) continue
    const naechster = Math.min(n.x1 + breite * 1.25, ...namen.filter((x) => x.x0 > n.x1 && Math.abs(x.y - n.y) < h * 0.8).map((x) => x.x0), ...(n.x1 < f.x + breite * 0.2 ? [f.x + breite * 1.78] : []))
    let v = werte.filter((x) => x.x0 >= n.x1 - 2 && x.x1 <= naechster + h * 0.3 && Math.abs(x.y - n.y) < h * 0.7).sort((a, b) => a.x0 - b.x0)
    if (!v.length || v[0].x0 - n.x1 > breite * 0.45) continue
    if (mehrere) {
      // Folgezeilen stehen bündig darunter, bis der nächste Feldname kommt
      const ende = Math.min(...namen.filter((x) => x.y > n.y + h * 0.8 && Math.abs(x.x0 - n.x0) < breite * 0.12).map((x) => x.y - h * 0.5), n.y + h * 2.2 * mehrere)
      v = [...v, ...werte.filter((x) => x.y > n.y + h * 0.7 && x.y < ende && x.x0 >= v[0].x0 - h * 1.5 && x.x1 <= naechster + h * 0.3).sort((a, b) => (Math.abs(a.y - b.y) < h * 0.6 ? a.x0 - b.x0 : a.y - b.y))]
    }
    let t = wertText(v)
    if (form && !form.test(t)) { const z = zuZiffern(t.replace(/\s/g, '')); if (!n.feld.zahl || !form.test(z)) { if (!form.test(t.replace(/\s/g, ''))) continue; t = t.replace(/\s/g, '') } else t = z }
    if (alsDatum) { t = datumAus(t); if (!t) continue }
    nimm.add(k); setze(k, t, n.conf > 50 && sicherheit(v) > 60)
  }
  // Feldname nicht lesbar, Wert aber unverwechselbar: rechtes Blatt, immer zum Gegenlesen markiert
  const blatt = zeilen(werte.filter((x) => x.x0 > f.x + breite * 1.7), h)
  for (const [k, finde] of NACH_FORM) {
    if (nimm.has(k)) continue
    const treffer = [...new Set(blatt.flatMap((r) => r.w.map((x) => finde(x.text.toUpperCase().replace(RAND, ''))).filter(Boolean)))]
    if (treffer.length === 1) setze(k, treffer[0], false)
  }
}

const SCHNIPSEL = /^(?:(?![A-ZÄÖÜ]{2}|[A-ZÄÖÜ]\s|\d+\.?\s)\S{1,4}\s+)+(?=[A-ZÄÖÜ]{2})/       // „Ci HUBER“; ein einzelner Großbuchstabe oder „1. MAI“ bleibt
const KZ_REST = /^(?:[A-ZÄÖÜ]{1,3}[\s_:.-]+)?[A-Z]{1,2}\s*\d{1,4}\s?[EH]?$|^[A-ZÄÖÜ]{1,3}\s?[_:.-]\s?[A-Z]{1,2}$/
export function scheinAusWoertern(woerter) {
  const { w, hoch } = geradeRichten(woerter || [])
  const roh = {}, unsicher = new Set()
  const setze = (k, v, sicher = true) => { if (!v) return; roh[k] = v; if (!sicher) unsicher.add(k); else unsicher.delete(k) }

  const f = finSuchen(w, hoch)
  if (!f) return { roh, unsicher: [], gefunden: false }
  setze('fin', f.fin, f.passt)
  const h = median(f.teile.map((x) => x.h)) || hoch
  const breite = f.xe - f.x                                  // 17 Zeichen: Maßstab für alles andere
  // Schräg fotografiert wandert der linke Rand nach unten hin nach außen
  const spalte = w.filter((x) => x.x0 > f.x - breite * 0.12 - Math.max(0, x.y - f.y) * 0.12 && x.x0 < f.x + breite * 1.55)
  const links = w.filter((x) => x.x1 < f.x - breite * 0.02)
  const z = zeilen(spalte, h)

  /* Oberste Zeile der mittleren Spalte: B Erstzulassung · 2.1 HSN · 2.2 TSN */
  for (const r of z.filter((r) => r.y < f.y)) {
    const eins = r.w.findIndex((x) => datumAus(x.text))
    const di = eins >= 0 ? eins : r.w.findIndex((x, i) => datumAus(text(r.w.slice(i, i + 3)).slice(0, 12)))
    if (di < 0) continue
    const allein = datumAus(r.w[di].text)
    setze('erstzulassung', allein || datumAus(text(r.w.slice(di, di + 3)).slice(0, 12)), !!allein && r.w[di].conf > 60)
    const rest = r.w.slice(di + 1).map((x) => ({ ...x, k: kern(x.text) }))
    const hi = rest.findIndex((x) => x.k.length === 4 && /^\d{4}$/.test(zuZiffern(x.k)))
    if (hi >= 0) setze('hsn', zuZiffern(rest[hi].k), /^\d{4}$/.test(rest[hi].k) && rest[hi].conf > 60)
    const t = rest.slice(hi + 1).find((x) => x.k.length >= 8 && x.k.length <= 10 && /^\d{5,7}$/.test(zuZiffern(x.k.slice(3))))
    // Neuere TSN sind drei Buchstaben, ältere drei Ziffern
    if (t) { setze('2.2+', zuZiffern(t.k.slice(3)), t.conf > 60); const k = t.k.slice(0, 3); setze('tsn', k, t.conf > 60 && (/^[A-Z]{3}$/.test(k) || /^\d{3}$/.test(k))) }
    break
  }

  /* Darunter: D.1 Marke, D.2 Typ (bis drei Zeilen), D.3 Handelsbezeichnung, 2 Hersteller */
  // Feldnamen am linken Rand (auch „D1“, „53“) gehören nicht zum Wert
  const inhalt = z.filter((r) => r.y > f.y + h * 0.8).map((r) => {
    const v = r.w.filter((x) => x.h > h * 0.65 && kern(x.text))
    return { y: r.y, w: v, code: r.w.filter((x) => !v.includes(x)), t: wertText(v) }
  }).filter((r) => r.t)
  const mi = inhalt.slice(0, 3).findIndex((r) => ausListe(r.t, MARKEN) || ausListe(r.t.split(' ')[0], MARKEN))
  if (mi >= 0) {
    const m = ausListe(inhalt[mi].t, MARKEN) || ausListe(inhalt[mi].t.split(' ')[0], MARKEN)
    setze('marke', m.wert === 'VW' ? 'Volkswagen' : m.wert, m.genau)
    const abFeld2 = inhalt.slice(mi + 1)
    const d3 = abFeld2.find((r) => r.code.some((x) => /^D\W?3$/i.test(x.text)))
    // Ohne lesbares „D.3“: die Zeile über dem Hersteller (Feld 2), der mit der Marke beginnt
    const hersteller = abFeld2.findIndex((r, i) => i > 0 && i < 7 && (kern(r.t).startsWith(kern(m.wert).slice(0, 5)) || /\([A-Z]{1,3}\)?$/.test(r.t)))
    const modell = d3 || (hersteller > 0 ? abFeld2[hersteller - 1] : null)
    if (modell && /[A-Z0-9]/i.test(modell.t)) setze('modell', modell.t.toUpperCase(), !!d3 && sicherheit(modell.w) > 60)
  }
  for (const r of inhalt.slice(Math.max(0, mi) + 1)) {
    const teile = r.w.filter((x) => !/^\d+$/.test(kern(x.text)) && x.x0 < f.x + breite)
    const s = ausListe(text(teile), STOFFE) || (teile[0] && ausListe(teile[0].text, STOFFE))
    if (s) { setze('kraftstoff', s.wert, s.genau); break }
  }

  /* Linkes Blatt: Kennzeichen, Halter, Anschrift, nächste HU */
  const l = zeilen(links, h).map((r) => {
    // Kleingedrucktes und Feldnamen weg; Werte sind in Großbuchstaben gedruckt
    const v = r.w.filter((x) => x.h > h * 0.65 && kern(x.text))
    return { y: r.y, w: v, t: wertText(v) }
  }).filter((r) => r.t && !/[a-zäöü]{3}/.test(r.t) && kern(r.t).length > 1)
  let pi = -1
  for (let i = 0; i < l.length && pi < 0; i++) {
    const m = /^(?:D[-–\s])?([\dOIlSB]{5})\s+(\D.+)$/.exec(l[i].t)
    if (!m || !/^\d{5}$/.test(zuZiffern(m[1]))) continue
    pi = i
    setze('plz', zuZiffern(m[1]), /^\d{5}$/.test(m[1]) && l[i].w[0].conf > 60)
    setze('ort', m[2], sicherheit(l[i].w.slice(1)) > 50)
  }
  const oben = pi >= 0 ? l.slice(0, pi) : l
  let ki = oben.findIndex((r) => kennzeichenAus(r.t))
  if (ki >= 0) setze('kennzeichen', kennzeichenAus(oben[ki].t), KZ.test(oben[ki].t) && sicherheit(oben[ki].w) > 50)
  if (pi >= 0) {
    // Vom Foto übrig: Schnipsel in Kleinbuchstaben vor dem Namen („ci HUBER“) und ein nur halb gelesenes Kennzeichen („AB 500“)
    const namen = oben.slice(ki + 1).map((r) => ({ ...r, t: r.t.replace(SCHNIPSEL, '') })).filter((r) => /[A-ZÄÖÜ]{2}/.test(r.t) && !KZ_REST.test(r.t) && !(roh.kennzeichen && kern(r.t).length < 4 && kern(roh.kennzeichen).includes(kern(r.t)))).slice(-5)
    const strasse = namen.pop()
    if (strasse) setze('strasse', strasse.t.replace(/STR (?=\d)/, 'STR. '), sicherheit(strasse.w) > 50 && /\d/.test(strasse.t))
    const alles = namen.map((r) => r.t).join(' ')
    const gut = ki >= 0 && namen.every((r) => sicherheit(r.w) > 50)
    if (FIRMA.test(alles)) setze('halter_firma', alles, gut)
    else if (namen.length >= 2) { setze('halter_nachname', namen[0].t, gut && namen.length === 2); setze('halter_vorname', namen.slice(1).map((r) => r.t).join(' '), gut && namen.length === 2) }
    else if (namen.length) setze('halter_nachname', namen[0].t, false)
  }
  for (const r of l.slice(pi + 1)) {
    const m = /(?:^|\s)(\d{2})\s?[/|]\s?((?:20)?\d{2})$/.exec(r.t) || /(?:^|\s)(\d{2})\D?\d?(20\d{2})$/.exec(r.t)
    if (!m) continue
    const mon = +m[1] > 12 && m[1][0] !== '1' ? +m[1][1] : +m[1]      // „96/2026“: die 0 als 9 gelesen
    if (mon < 1 || mon > 12) continue
    const j = m[2].length === 2 ? 2000 + +m[2] : +m[2]
    setze('naechste_hu', new Date(Date.UTC(j, mon, 0)).toISOString().slice(0, 10), mon === +m[1] && m[0].includes('/') && sicherheit(r.w) > 60)
    break
  }
  weitereFelder(w, f, h, breite, setze)
  if (f.passt) setze('3', finPruefziffer(f.fin))
  // I: Datum dieser Zulassung, unter der HU auf dem linken Blatt
  for (const r of l.slice(pi + 1)) { const d = datumAus(r.t); if (d) { setze('I', d, sicherheit(r.w) > 60); break } }

  // Wo die FIN mit Feld 3 steht: dort liest scheinFoto() bei fehlender Prüfziffer ein zweites Mal
  const zeile = { x0: f.x - h, x1: f.xe + breite * 0.75, y0: Math.min(...f.teile.map((x) => x.y0)) - h * 0.7, y1: Math.max(...f.teile.map((x) => x.y1)) + h * 0.7 }
  // Feld A steht links oben neben der FIN: dort liest scheinFoto() gezielt nach, wenn das Kennzeichen fehlt
  const kzStelle = { x0: f.x - breite * 2.4, x1: f.x - breite * 0.12, y0: f.y - breite * 0.12, y1: f.y + breite * 0.32 }
  return { roh, unsicher: [...unsicher], gefunden: true, finZeile: f.passt ? null : zeile, kzStelle, mass: { x: f.x, y: (f.teile[0].y0 + f.teile[0].y1) / 2, breite, h } }
}

/** Werte ohne lesbaren Feldnamen („950“, aber kein „7.1“): die Stellen links davon, zum Vergrößern und Nachlesen */
export function ohneFeldnamen(woerter, { x, y, breite, h: hoch }) {
  const w = woerter.map((a) => ({ ...a, h: a.y1 - a.y0, m: (a.y0 + a.y1) / 2 }))
  // Nur der Schein, nicht der Tisch daneben: mittleres und rechtes Blatt, gemessen an der FIN
  const da = w.filter((a) => a.conf > 40 && a.h > hoch * 0.55 && a.h < hoch * 1.7 && kern(a.text) && a.x0 > x - breite * 0.15 && a.x0 < x + breite * 3.6 && a.m > y - breite * 0.5 && a.m < y + breite * 3.2)
  const h = median(da.map((a) => a.h)) || hoch, werte = da
  const namen = w.filter((a) => a.h < h * 0.8 && a.text.length <= 8 && codeAus(a.text, true))
  return werte.map((v) => {
    const davor = werte.filter((a) => a !== v && a.x1 <= v.x0 + 2 && Math.abs(a.m - v.m) < h * 0.8).map((a) => a.x1)
    const x0 = Math.max(v.x0 - breite * 0.34, ...davor.map((a) => a + h * 0.2))
    return { x0, x1: v.x0 - h * 0.15, y0: v.m - h * 0.75, y1: v.m + h * 0.95 }
  }).filter((s) => s.x1 - s.x0 > breite * 0.12 && !namen.some((n) => n.x1 > s.x0 && n.x0 < s.x1 && n.m > s.y0 && n.m < s.y1)).slice(0, 40)
}

/** Zwei Lesungen desselben Fotos: Lücken füllen; bei Widerspruch gilt die sichere, sonst die erste. Ohne „bitte prüfen“ bleibt nur, was beide gleich gelesen haben (oder eine FIN mit richtiger Prüfziffer) */
export function vereinen(a, b) {
  const kz = kern(a.roh.kennzeichen || b.roh.kennzeichen || '')
  for (const r of [a, b]) { const n = kern(r.roh.halter_nachname || ''); if (n.length < 4 && kz.includes(n)) for (const k of ['halter_nachname', 'halter_vorname']) delete r.roh[k] }   // Rest vom Kennzeichen, kein Name
  const roh = {}, unsicher = []
  for (const k of new Set([...Object.keys(a.roh), ...Object.keys(b.roh)])) {
    const x = a.roh[k], y = b.roh[k], ux = a.unsicher.includes(k), uy = b.unsicher.includes(k)
    if (x === undefined || y === undefined) { roh[k] = x ?? y; if (k !== 'fin' || (x === undefined ? uy : ux)) unsicher.push(k) }
    else if (x === y) { roh[k] = x; if (ux && uy) unsicher.push(k) }
    else { roh[k] = ux && !uy ? y : x; if (k !== 'fin' || (ux && uy)) unsicher.push(k) }
  }
  return { ...a, roh, unsicher, finZeile: a.finZeile && b.finZeile ? a.finZeile : null }
}

/** Steht auf jedem Schein. Fehlt etwas davon, lohnt eine weitere Lesung */
const IMMER = ['kennzeichen', 'fin', 'hsn', 'tsn', 'erstzulassung', 'naechste_hu', 'marke', 'halter_nachname', 'plz', 'F.1', 'P.1', 'P.2/P.4']
export const fehltWas = (r, felder = IMMER) => felder.some((k) => !r.roh[k])
/** Nur Lücken füllen, alles Gelesene bleibt. Ergänztes steht unter „bitte prüfen“ */
export function luecken(a, b) {
  const roh = { ...a.roh }, unsicher = [...a.unsicher]
  for (const [k, v] of Object.entries(b.roh)) if (!roh[k] && v) { roh[k] = v; if (!unsicher.includes(k)) unsicher.push(k) }
  return { ...a, roh, unsicher }
}

/** Zweites Lesen der FIN-Zeile: gilt nur, wenn die Prüfziffer dahinter steht */
export function finBestaetigt(t) {
  const s = String(t || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/[OQ]/g, '0').replace(/I/g, '1').trim()
  const m = /([A-Z0-9]{17})\s(?:.*\s)?3?([\dX])$/.exec(s)
  return m && finPruefziffer(m[1]) === m[2] ? m[1] : null
}
