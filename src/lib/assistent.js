import { anzahl, offeneListe } from './offen.js'
import { monatText } from './eingabe.js'
import { rpc } from '../supabase'
import { isoDatum, monatsName } from './format'

const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(n || 0))
const dat = (d) => (d ? new Date(String(d).length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('de-DE') : '')
const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']
const abfrage = (art, args = {}) => rpc('assistent_abfrage', { p_art: art, ...args })

/** Frage an den Assistenten. Freigegebene Abfragen in Produktion und Demo. */
export async function frageAssistent(frage, verlauf) {
  return festeAntwort(frage)
}

async function festeAntwort(frage) {
  const f = frage.toLowerCase()
  if (/schuld|offen|überfällig|ueberfaellig|nicht bezahlt|geld/.test(f)) {
    const { offen: r, summe, zuviel, guthaben } = offeneListe(await abfrage('offene_posten'))
    const zurueck = zuviel.length ? `\nGuthaben von Kunden: ${eur(guthaben)} (${zuviel.map((x) => `${x.kunde}, ${x.rechnungsnr}`).join('; ')})` : ''
    if (!r.length) return { antwort: 'Niemand – alle Rechnungen sind bezahlt. 👍' + zurueck }
    return {
      antwort: `Angezeigte offene Posten: ${eur(summe)} (${anzahl(r.length, 'Rechnung', 'Rechnungen')}, max. 200):\n` + r.map((x) => `• ${x.kunde}: ${eur(x.offen)} (${x.rechnungsnr}${x.tage_ueberfaellig > 0 ? `, ${x.tage_ueberfaellig} Tage überfällig` : ', noch nicht fällig'})`).join('\n') + zurueck,
      aktionen: [{ art: 'oeffnen', beschriftung: 'Mahnwesen öffnen', link: '#/mahnwesen' }, ...r.slice(0, 2).map((x) => ({ art: 'oeffnen', beschriftung: `${x.rechnungsnr} öffnen`, link: `#/rechnungen/${x.id}` }))],
    }
  }
  if (/umsatz|verdien|rohertrag|einnahmen/.test(f)) {
    const m = MONATE.findIndex((x) => f.includes(x))
    const [jahr, laufend] = isoDatum().split('-').map(Number)   // deutsche Zeit, nicht die des Geräts
    const iso = `${m >= 0 && m + 1 > laufend ? jahr - 1 : jahr}-${String(m >= 0 ? m + 1 : laufend).padStart(2, '0')}-01`
    const r = (await abfrage('umsatz', { p_monat: iso }))[0]
    const name = monatsName(iso)
    if (!r) return { antwort: `Im ${name} gibt es noch keinen Umsatz.` }
    return { antwort: `Umsatz ${name}: ${eur(r.umsatz_netto)} netto aus ${r.rechnungen} Rechnung${r.rechnungen == 1 ? '' : 'en'}, Rohertrag ${eur(r.rohertrag)}.`, aktionen: [{ art: 'oeffnen', beschriftung: 'Übersicht öffnen', link: '#/' }] }
  }
  if (/\bhu\b|tüv|hauptuntersuchung/.test(f)) {
    const r = await abfrage('hu')
    if (!r.length) return { antwort: 'In den nächsten 60 Tagen ist keine HU fällig.' }
    return { antwort: `${r.length} fällige HU bis in 60 Tagen (max. 200):\n` + r.map((x) => `• ${x.kennzeichen} (${x.fz}) – ${x.anzeigename}, fällig ${monatText(x.naechste_hu)}`).join('\n'), aktionen: [{ art: 'oeffnen', beschriftung: 'Erinnerungen verschicken', link: '#/kundenbindung' }] }
  }
  const bestand = f.match(/(?:wie ?viel|bestand|lager|da von|haben wir)\s+(?:noch\s+)?(?:an\s+|von\s+)?([a-zäöüß0-9 \-/]{2,})\??$/i)
  if (/bestand|wie ?viel|auf lager|noch da/.test(f)) {
    const wort = (bestand?.[1] || f).replace(/\b(ist|sind|noch|da|auf|lager|wir|haben|wie|viel|vom|von|an|der|die|das)\b/g, ' ').trim().split(/\s+/).filter((w) => w.length > 1)[0] || ''
    const r = await abfrage('lager', { p_suche: wort })
    if (!r.length) return { antwort: `Zu „${wort}“ habe ich keinen Lagerartikel gefunden.` }
    return { antwort: r.map((x) => `• ${x.bezeichnung}: ${Number(x.bestand).toLocaleString('de-DE')} ${x.einheit}${x.lagerplatz ? ` (Platz ${x.lagerplatz})` : ''}`).join('\n'), aktionen: [{ art: 'oeffnen', beschriftung: 'Artikel & Lager', link: '#/artikel' }] }
  }
  if (/auftr|was steht an|heute|hof/.test(f)) {
    const r = await abfrage('auftraege')
    return { antwort: r.length ? `${r.length} offene Aufträge (max. 200):\n` + r.map((x) => `• ${x.kennzeichen || x.auftragsnr} – ${x.status.replace('_', ' ')}${x.kundenwunsch ? `: ${x.kundenwunsch}` : ''}`).join('\n') : 'Keine offenen Aufträge.', aktionen: [{ art: 'oeffnen', beschriftung: 'Halle öffnen', link: '#/halle' }] }
  }
  if (/reifen/.test(f)) {
    const r = (await abfrage('reifen'))[0]
    return { antwort: `${r.n} Reifensätze eingelagert (${r.s} Sommer, ${r.w} Winter).`, aktionen: [{ art: 'oeffnen', beschriftung: 'Reifenhotel', link: '#/reifenhotel' }] }
  }
  return { antwort: 'Der Assistent unterstützt derzeit diese Fragen, z. B.:\n• Wer schuldet mir Geld?\n• Umsatz im November?\n• Welche HU stehen an?\n• Wie viel Öl ist noch da?\n• Was steht heute an?' }
}
