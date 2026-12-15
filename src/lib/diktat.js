import { supabase, q, rpc, demoMode } from '../supabase'

const ZAHLWORT = { 'eine halbe': 0.5, ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, halbe: 0.5, halb: 0.5, anderthalb: 1.5, eineinhalb: 1.5, zweieinhalb: 2.5, dreiviertel: 0.75, viertel: 0.25 }
const zahl = (s) => {
  if (s == null) return null
  const t = String(s).toLowerCase().replace(',', '.')
  if (ZAHLWORT[t] != null) return ZAHLWORT[t]
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
const ZAHL = '(\\d+(?:[.,]\\d+)?|eine halbe|ein(?:e|en|er)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|halbe?|anderthalb|eineinhalb|zweieinhalb|dreiviertel|viertel)'

/**
 * Einfacher Erkenner ohne KI (Demo / Fallback):
 * „Bremsbeläge und Scheiben vorne, 1,5 Stunden, 5 Liter Öl“ → Positionen
 */
export function lokalParsen(text) {
  const out = []
  const teile = String(text).replace(/\s+/g, ' ').replace(/(\d),(\d)/g, '$1.$2').split(/[,;\n]|\.\s|\s+und\s+|\s+plus\s+|\s+sowie\s+/i).map((t) => t.trim()).filter(Boolean)
  let letzteArbeit = null
  for (let t of teile) {
    t = t.replace(/^(dann|noch|außerdem|zusätzlich|und|mit)\s+/i, '').replace(/\.$/, '')
    const std = t.match(new RegExp(`${ZAHL}\\s*(?:stunden?|std\\.?|h)\\b(?:\\s*(?:arbeit|arbeitszeit))?`, 'i'))
    const min = t.match(/(\d+)\s*(?:minuten|min)\b/i)
    if (std || min) {
      const menge = std ? zahl(std[1]) : Math.round((Number(min[1]) / 60) * 100) / 100
      const rest = t.replace(std ? std[0] : min[0], '').replace(/\b(für|arbeit|arbeitszeit|lohn)\b/gi, '').trim()
      letzteArbeit = { bezeichnung: rest ? `Arbeitszeit: ${rest}` : 'Arbeitszeit', menge: menge ?? 1, einheit: 'Std', art: 'arbeit', suchbegriff: '' }
      out.push(letzteArbeit)
      continue
    }
    const liter = t.match(new RegExp(`${ZAHL}\\s*(?:liter|l)\\b`, 'i'))
    if (liter) {
      const spec = t.match(/\d+\s*w\s*-?\s*\d+/i)?.[0]?.replace(/\s/g, '').toUpperCase().replace(/W(?!-)/, 'W-')
      out.push({ bezeichnung: `Motoröl${spec ? ' ' + spec : ''}`, menge: zahl(liter[1]) ?? 1, einheit: 'L', art: 'oel', suchbegriff: spec || 'motoröl' })
      continue
    }
    const vorne = t.match(new RegExp(`^${ZAHL}\\s+(?:x\\s*)?`, 'i'))
    const menge = vorne ? zahl(vorne[1]) : 1
    const rest = vorne ? t.slice(vorne[0].length) : t
    const satz = /bremsbel|bremsscheib|wischer|zündkerz/i.test(rest)
    out.push({ bezeichnung: rest.charAt(0).toUpperCase() + rest.slice(1), menge: menge ?? 1, einheit: /scheib/i.test(rest) ? 'Paar' : satz ? 'Satz' : 'Stk', art: /reifen/i.test(rest) ? 'reifen' : 'teil', suchbegriff: rest })
  }
  return out
}

/** Erst Claude fragen (wenn eingerichtet), sonst lokal erkennen */
export async function erkennen(text) {
  if (!demoMode) {
    try {
      const { data, error } = await supabase.functions.invoke('lieferschein-lesen', { body: { modus: 'positionen', text } })
      if (!error && data?.positionen?.length) return { positionen: data.positionen, ki: true }
    } catch { /* Fallback */ }
  }
  return { positionen: lokalParsen(text), ki: false }
}

const stamm = (w) => w.toLowerCase().replace(/(en|er|e|n|s)$/, '')
const woerter = (s) => String(s || '').toLowerCase().split(/[^a-zäöüß0-9-]+/).filter((w) => w.length >= 3 && !['vorne', 'hinten', 'links', 'rechts', 'neue', 'neu', 'und', 'für', 'satz', 'paar', 'stück'].includes(w))

/** Passenden Lagerartikel suchen und Preise setzen */
export async function zuordnen(positionen, { kundeId, stundensatz }) {
  const ergebnis = []
  for (const p of positionen) {
    if (p.art === 'arbeit' || /^(std|h)$/i.test(p.einheit)) {
      ergebnis.push({ ...p, einheit: 'Std', artikel: null, preis: Number(stundensatz || 0) })
      continue
    }
    const w = woerter(p.suchbegriff || p.bezeichnung).map(stamm)
    let best = null
    if (w.length || /öl/i.test(p.suchbegriff)) {
      const filter = (w.length ? w : ['öl']).map((x) => `bezeichnung.ilike.%${x}%`).join(',')
      const kandidaten = await q(supabase.from('artikel').select('*').eq('aktiv', true).or(filter).limit(30))
      const ort = /vorne|va\b/i.test(p.bezeichnung) ? /va|vorn/i : /hinten|ha\b/i.test(p.bezeichnung) ? /ha|hint/i : null
      for (const a of kandidaten) {
        const b = a.bezeichnung.toLowerCase()
        let s = w.filter((x) => b.includes(x)).length * 10
        if (ort && ort.test(b)) s += 3
        if (p.art === 'oel' && a.kategorie === 'oel') s += 5
        if (p.art === 'reifen' && a.kategorie === 'reifen') s += 5
        if (!best || s > best.s) best = { a, s }
      }
      if (best && best.s < 10) best = null
    }
    if (best) {
      const preis = Number(await rpc('vk_preis', { p_artikel: best.a.id, p_kunde: kundeId }))
      ergebnis.push({ ...p, bezeichnung: best.a.bezeichnung, einheit: best.a.einheit, artikel: best.a, preis })
    } else {
      ergebnis.push({ ...p, artikel: null, preis: '' })
    }
  }
  return ergebnis
}
