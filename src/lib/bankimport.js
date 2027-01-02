/**
 * Kontoauszüge einlesen:
 *  - CAMT.053 / CAMT.052 / CAMT.054 (ISO 20022 XML) – das Standardformat aller deutschen Banken
 *  - MT940 und PDF (auszug.js), ZIP mit mehreren Auszügen
 *  - CSV aus dem Online-Banking (Sparkasse „CSV-CAMT“, Volksbank, DKB, comdirect, ING …)
 * Ergebnis: Liste von Umsätzen + eindeutiger Hash je Umsatz gegen Doppelimport.
 */

import { csvZeilen, dekodiere } from './csv.js'
import { dateiLesen, sorte } from './dateilesen.js'
import { istMt940, parseMt940, pdfAuszug } from './auszug.js'

const ln = (e) => (e.localName || e.nodeName || '').split(':').pop()
function kinder(el, name) {
  const out = []
  if (el) for (const k of el.children) if (ln(k) === name) out.push(k)
  return out
}
const eins = (el, ...pfad) => {
  let akt = el
  for (const n of pfad) { akt = kinder(akt, n)[0]; if (!akt) return null }
  return akt
}
const txt = (el, ...pfad) => eins(el, ...pfad)?.textContent?.trim() || null
function alle(el, name, out = []) {
  if (!el) return out
  for (const k of el.children) { if (ln(k) === name) out.push(k); alle(k, name, out) }
  return out
}

/* ---------- CAMT ---------- */
/**
 * Sammelbuchung: Dürfen die Einzelposten statt der einen Buchung eingelesen werden? Nur, wenn jeder seinen Betrag hat und
 * zusammen herauskommt, was auf dem Konto ankam. Manche Banken nennen Posten ohne Betrag, dann zählte die volle Summe je Posten.
 * posten: [{ betrag, waehrung }] mit Vorzeichen, NaN = Betrag fehlt
 */
export function postenEinzeln(posten, gesamt, waehrung) {
  if (posten.length < 2) return true
  if (posten.some((x) => !Number.isFinite(x.betrag))) return false
  if (posten.some((x) => x.waehrung !== waehrung)) return true   // Fremdwährung wird später ohnehin von Hand geprüft
  return Math.round(posten.reduce((s, x) => s + x.betrag, 0) * 100) === Math.round(gesamt * 100)
}
function partei(tx, rolle) {
  // camt.053.001.02: RltdPties/Dbtr/Nm   ab .08: RltdPties/Dbtr/Pty/Nm
  const p = eins(tx, 'RltdPties', rolle)
  const name = txt(p, 'Nm') || txt(p, 'Pty', 'Nm')
  const iban = txt(eins(tx, 'RltdPties', rolle + 'Acct'), 'Id', 'IBAN')
  return { name, iban }
}

function parseCamt(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText.replace(/^﻿/, ''), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist beschädigt oder unvollständig (kein gültiges XML). Bitte bei der Bank noch einmal herunterladen.')
  const eintraege = alle(doc.documentElement, 'Ntry')
  if (!eintraege.length) throw new Error('Keine Umsätze in der CAMT-Datei gefunden.')
  const umsaetze = []
  for (const n of eintraege) {
    if ((txt(n, 'Sts') || txt(n, 'Sts', 'Cd') || 'BOOK') !== 'BOOK') continue // nur gebuchte
    const soll = txt(n, 'CdtDbtInd') === 'DBIT'
    const buchung = txt(n, 'BookgDt', 'Dt') || txt(n, 'BookgDt', 'DtTm')?.slice(0, 10)
    const valuta = txt(n, 'ValDt', 'Dt') || txt(n, 'ValDt', 'DtTm')?.slice(0, 10)
    const ntryRef = txt(n, 'AcctSvcrRef')
    const details = alle(n, 'TxDtls'), summeEl = eins(n, 'Amt'), ccy = (e) => e?.getAttribute('Ccy') || 'EUR'
    const eigen = (tx) => eins(tx, 'Amt') || eins(tx, 'AmtDtls', 'TxAmt', 'Amt')
    const minus = (tx) => (tx && details.length > 1 && txt(tx, 'CdtDbtInd') ? txt(tx, 'CdtDbtInd') === 'DBIT' : soll)   // ein Posten kann andersherum laufen als die Sammelbuchung
    const wert = (e, tx) => (e?.textContent.trim() ? Number(e.textContent) * (minus(tx) ? -1 : 1) : NaN)
    const einzeln = postenEinzeln(details.map((tx) => ({ betrag: wert(eigen(tx), tx), waehrung: ccy(eigen(tx)) })), wert(summeEl), ccy(summeEl))
    const liste = details.length && einzeln ? details : [null]
    for (const tx of liste) {
      const betragEl = (tx && eigen(tx)) || summeEl
      const betrag = wert(betragEl, tx)
      const gegen = tx ? partei(tx, minus(tx) ? 'Cdtr' : 'Dbtr') : { name: null, iban: null }
      const zweck = tx ? kinder(eins(tx, 'RmtInf'), 'Ustrd').map((u) => u.textContent.trim()).join(' ') : null
      if (!echterTag(buchung) || !betragEl || !Number.isFinite(betrag)) throw new Error(UNLESBAR(`Umsatz ${umsaetze.length + 1}`))
      umsaetze.push({
        buchungsdatum: buchung,
        valuta: echterTag(valuta) ? valuta : null,
        betrag: Math.round(betrag * 100) / 100,
        waehrung: betragEl?.getAttribute('Ccy') || 'EUR',
        gegenpartei: gegen.name,
        gegenpartei_iban: gegen.iban,
        verwendungszweck: zweck || (einzeln ? txt(n, 'AddtlNtryInf') : [`Sammelbuchung mit ${details.length} Posten`, txt(n, 'AddtlNtryInf')].filter(Boolean).join(': ')),
        referenz: [tx && txt(tx, 'Refs', 'EndToEndId'), tx && txt(tx, 'Refs', 'AcctSvcrRef'), ntryRef]
          .find((r) => r && !/^not ?provided$/i.test(r)) || null,
      })
    }
  }
  if (!umsaetze.length) throw new Error('In der Datei stehen nur vorgemerkte, noch keine gebuchten Umsätze.')
  return umsaetze
}

/* ---------- CSV ---------- */
const norm = (s) => s.toLowerCase().replace(/[^a-zäöüß]/g, '')

function spalte(kopf, ...namen) {
  for (const n of namen) {
    const i = kopf.findIndex((k) => norm(k) === n)
    if (i >= 0) return i
  }
  for (const n of namen) {
    const i = kopf.findIndex((k) => norm(k).startsWith(n))
    if (i >= 0) return i
  }
  return -1
}

function deDatum(s) {
  const t = (s || '').trim()
  let m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/)
  if (m) {
    const j = m[3].length === 2 ? '20' + m[3] : m[3]
    return `${j}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

/** Gibt es den Tag wirklich? (kein 31.02.) */
const echterTag = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && new Date(iso + 'T00:00:00Z').toJSON()?.slice(0, 10) === iso
const UNLESBAR = (wo) => `${wo}: Datum oder Betrag ist nicht lesbar. Damit kein Geldeingang fehlt, wurde nichts eingelesen. Bitte die Datei bei der Bank noch einmal herunterladen.`

export function deBetrag(s) {
  let t = (s || '').replace(/[€\s]/g, '').replace(/EUR/i, '')
  if (!t) return null
  if (/^[^-].*-$/.test(t)) t = '-' + t.slice(0, -1)                 // „12,50-“
  if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')  // „1.234“ sind tausend, nicht eins Komma zwei
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else t = t.replace(/,/g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function parseCsv(text) {
  const zeilen = csvZeilen(text)
  const kopfIndex = zeilen.findIndex((z) => {
    const k = z.map(norm)
    return k.some((x) => x.startsWith('buchung')) && k.some((x) => x.startsWith('betrag') || x === 'umsatz' || x.startsWith('umsatzineur'))
  })
  if (kopfIndex < 0) throw new Error('CSV nicht erkannt: Spalten „Buchungstag/Buchungsdatum“ und „Betrag“ fehlen.')
  const kopf = zeilen[kopfIndex]
  const c = {
    datum: spalte(kopf, 'buchungstag', 'buchungsdatum', 'buchung'),
    valuta: spalte(kopf, 'valutadatum', 'valuta', 'wertstellung'),
    betrag: spalte(kopf, 'betrag', 'betrageur', 'umsatz', 'umsatzineur'),
    soll: spalte(kopf, 'soll'),
    haben: spalte(kopf, 'haben'),
    waehrung: spalte(kopf, 'waehrung', 'währung'),
    name: spalte(kopf, 'beguenstigterzahlungspflichtiger', 'begünstigterzahlungspflichtiger', 'namezahlungsbeteiligter', 'auftraggeberempfänger', 'auftraggeberbegünstigter', 'zahlungsbeteiligter', 'name'),
    zahler: spalte(kopf, 'zahlungspflichtiger', 'zahlungspflichtiger', 'auftraggeber'),
    empfaenger: spalte(kopf, 'zahlungsempfängerin', 'zahlungsempfänger', 'empfänger'),
    iban: spalte(kopf, 'kontonummeriban', 'ibanzahlungsbeteiligter', 'iban', 'kontonummer'),
    zweck: spalte(kopf, 'verwendungszweck', 'buchungstext', 'vorgang'),
    text: spalte(kopf, 'buchungstext'),
    ref: spalte(kopf, 'kundenreferenzendtoend', 'endtoendreferenz', 'kundenreferenz', 'referenz'),
  }
  const umsaetze = []
  for (const [i, z] of zeilen.slice(kopfIndex + 1).entries()) {
    const g = (i) => (i >= 0 ? (z[i] || '').trim() : '')
    const datum = deDatum(g(c.datum))
    const roh = g(c.betrag)
    if (!datum) {
      // Saldo- und Fußzeilen haben kein Datum; steht dort eins, das keiner lesen kann, fehlt sonst ein Umsatz
      if (/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/.test(g(c.datum)) && deBetrag(roh)) throw new Error(UNLESBAR(`Umsatz ${i + 1}`))
      continue
    }
    if (!echterTag(datum) || (c.betrag >= 0 && roh && deBetrag(roh) === null)) throw new Error(UNLESBAR(`Umsatz ${i + 1}`))
    let betrag = c.betrag >= 0 ? deBetrag(g(c.betrag)) : null
    if (betrag === null && (c.soll >= 0 || c.haben >= 0)) {
      const s = deBetrag(g(c.soll)) || 0
      const h = deBetrag(g(c.haben)) || 0
      betrag = h - Math.abs(s)
    }
    if (!betrag) continue
    let name = g(c.name)
    if (!name) name = betrag > 0 ? g(c.zahler) : g(c.empfaenger)
    if (!name) name = g(c.zahler) || g(c.empfaenger)
    const zweck = g(c.zweck)
    umsaetze.push({
      buchungsdatum: datum,
      valuta: echterTag(deDatum(g(c.valuta))) ? deDatum(g(c.valuta)) : null,
      betrag: Math.round(betrag * 100) / 100,
      waehrung: g(c.waehrung) || 'EUR',
      gegenpartei: name || null,
      gegenpartei_iban: g(c.iban).replace(/\s/g, '') || null,
      verwendungszweck: zweck || g(c.text) || null,
      referenz: g(c.ref) && !/^not ?provided$/i.test(g(c.ref)) ? g(c.ref) : null,
    })
  }
  if (!umsaetze.length) throw new Error('In der CSV wurden keine Umsätze gefunden.')
  return umsaetze
}

/* ---------- Gemeinsam ---------- */
async function sha(text) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Gleiche Bankdaten → gleicher Hash. Identische Umsätze am selben Tag werden durchnummeriert. */
async function mitHash(umsaetze) {
  const zaehler = {}
  for (const u of umsaetze) {
    const basis = [u.buchungsdatum, u.betrag.toFixed(2), u.gegenpartei_iban || '', (u.gegenpartei || '').toLowerCase(), (u.verwendungszweck || '').replace(/\s+/g, ' ').toLowerCase(), u.referenz || ''].join('|')
    zaehler[basis] = (zaehler[basis] || 0) + 1
    u.import_hash = await sha(basis + '#' + zaehler[basis])
  }
  return umsaetze
}

async function leseText(text) {
  if (text.replace(/^\uFEFF/, '').trimStart().startsWith('<')) return { format: 'CAMT', umsaetze: await mitHash(parseCamt(text)) }
  if (istMt940(text)) return { format: 'MT940', umsaetze: await mitHash(parseMt940(text)) }
  return { format: 'CSV', umsaetze: await mitHash(parseCsv(text)) }
}

/** ZIP von der Bank: meist ein CAMT-Auszug je Tag. Jeder Auszug zählt für sich, überlappende Tage kommen nur einmal */
async function leseZip(bytes) {
  const { default: JSZip } = await import('jszip')
  let zip
  try { zip = await JSZip.loadAsync(bytes) } catch { throw new Error('Das ZIP ist beschädigt. Bitte bei der Bank noch einmal herunterladen.') }
  const namen = Object.keys(zip.files).filter((n) => !zip.files[n].dir && !/(^|\/)(__MACOSX|\.)/.test(n))
  if (namen.includes('[Content_Types].xml')) throw new Error('Das ist eine Excel-Datei. Bitte in Excel „Speichern unter“ → „CSV (Trennzeichen-getrennt)“ wählen und die CSV nehmen.')
  const auszuege = namen.filter((n) => /\.(xml|sta|mt940|940|csv)$/i.test(n)).sort()
  if (!auszuege.length) throw new Error('In dem ZIP steckt kein Kontoauszug als XML, MT940 oder CSV.')
  if (auszuege.length > 400) throw new Error('In dem ZIP sind mehr als 400 Auszüge. Bitte einen kürzeren Zeitraum herunterladen.')
  const alle = new Map(), formate = new Set(); let groesse = 0
  for (const n of auszuege) {
    const inhalt = await zip.files[n].async('uint8array'); groesse += inhalt.length
    if (groesse > 60 * 1024 * 1024) throw new Error('Der Inhalt des ZIP ist zu groß. Bitte einen kürzeren Zeitraum herunterladen.')
    let teil
    try { teil = await leseText(dekodiere(inhalt)) } catch (e) {
      if (/^Keine Umsätze|nur vorgemerkte|stehen keine Umsätze/.test(e.message)) continue   // ein Tag ohne Bewegung
      throw new Error(`${n}: ${e.message}`, { cause: e })
    }
    formate.add(teil.format); for (const u of teil.umsaetze) alle.set(u.import_hash, u)
  }
  if (!alle.size) throw new Error('In dem ZIP stehen keine gebuchten Umsätze.')
  return { format: `${[...formate].join(' und ')} aus ZIP`, umsaetze: [...alle.values()] }
}

/** Datei → { format, umsaetze:[…mit import_hash] }. CAMT, CSV, MT940, ein ZIP davon oder ein PDF, das sich nachrechnen lässt */
export async function leseKontoauszug(datei) {
  const bytes = await dateiLesen(datei, 'konto'), art = sorte(bytes)
  if (art === 'zip') return leseZip(bytes)
  if (art === 'pdf') return { format: 'PDF', umsaetze: await mitHash(await pdfAuszug(bytes)) }
  return leseText(dekodiere(bytes))
}

/* ---------- Zuordnungsvorschläge ---------- */
const nurZeichen = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const woerter = (s) => (s || '').toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length >= 4 && !['gmbh', 'werkstatt', 'fahrzeugtechnik'].includes(w))

/**
 * Bewertet offene Rechnungen für einen Zahlungseingang.
 * 100+ = sicher (Rechnungsnummer im Verwendungszweck und Betrag passt)
 */
export function vorschlaegeEingang(u, offenePosten) {
  if (u.waehrung && u.waehrung.toUpperCase() !== 'EUR' || !(Number(u.betrag) > 0)) return []
  const zweck = `${u.verwendungszweck || ''} ${u.referenz || ''}`
  return offenePosten.map((o) => {
    let score = 0
    const gruende = []
    const nr = nurZeichen(o.rechnungsnr)
    const nrZiffern = nr.replace(/^[A-Z]+/, '')
    if (nr && nummerPasst(zweck, o.rechnungsnr)) { score += 70; gruende.push('Rechnungsnr.') } else if (nrZiffern.length >= 6 && nummerPasst(zweck, nrZiffern)) { score += 60; gruende.push('Nummer ohne Präfix') }
    const diff = Math.abs(Number(o.offen) - u.betrag)
    if (diff < 0.01) { score += 35; gruende.push('Betrag') } else if (u.betrag < Number(o.offen)) { score += 5; gruende.push('Teilbetrag') }
    const name = (u.gegenpartei || '').toLowerCase()
    if (woerter(o.kunde).some((w) => name.includes(w))) { score += 15; gruende.push('Name') }
    return { ...o, score, gruende, sicher: gruende.includes('Rechnungsnr.') && gruende.includes('Betrag') }
  }).filter((x) => x.score >= 35).sort((a, b) => b.score - a.score)
}

/** Bewertet offene Lieferantenrechnungen für einen Zahlungsausgang */
export function vorschlaegeAusgang(u, eingangsrechnungen) {
  if (u.waehrung && u.waehrung.toUpperCase() !== 'EUR' || !(Number(u.betrag) < 0)) return []
  const zweck = u.verwendungszweck
  return eingangsrechnungen.map((e) => {
    let score = 0
    const gruende = []
    if (e.rechnung_lieferant_nr && nummerPasst(zweck, e.rechnung_lieferant_nr)) { score += 70; gruende.push('Rechnungsnr.') }
    if (e.beleg_brutto != null && Math.abs(Number(e.beleg_brutto) + u.betrag) < 0.01) { score += 35; gruende.push('Betrag') }
    else if (e.skonto_zahlbetrag != null && Math.abs(Number(e.skonto_zahlbetrag) + u.betrag) < 0.01) { score += 35; gruende.push('Betrag mit Skonto') }
    if (woerter(e.lieferant).some((w) => (u.gegenpartei || '').toLowerCase().includes(w))) { score += 15; gruende.push('Name') }
    return { ...e, score, gruende, sicher: gruende.includes('Rechnungsnr.') && gruende.includes('Betrag') }
  }).filter((x) => x.score >= 35).sort((a, b) => b.score - a.score)
}

// Keine Teiltreffer innerhalb längerer Rechnungsnummern.
export function nummerPasst(text, nummer) {
  const n = nurZeichen(nummer)
  if (!n) return false
  const muster = n.split('').join('[ ._/-]*')
  return new RegExp('(?:^|[^A-Z0-9])' + muster + '(?=$|[^A-Z0-9])', 'i').test(text || '')
}

export function sichereZuordnungen(offen) {
  const claims = new Map()
  const key = (u,v) => `${Number(u.betrag)>0?'ein':'aus'}:${v.id}`
  for (const u of offen) for (const v of u.vorschlaege || []) {
    if (!v.gruende.includes('Rechnungsnr.') && v !== u.vorschlaege[0]) continue
    const k = key(u,v)
    if (!claims.has(k)) claims.set(k,new Set())
    claims.get(k).add(u.id)
  }
  const mehrfach = new Set([...claims].filter(([,ids])=>ids.size>1).map(([k])=>k))
  const sicher = offen.filter(u => u.vorschlaege[0]?.sicher && u.vorschlaege.filter(v=>v.sicher).length===1 && !mehrfach.has(key(u,u.vorschlaege[0])))
  return { sicher, mehrfach, key }
}
