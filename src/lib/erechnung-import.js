/**
 * Liest eingehende E-Rechnungen:
 *  - XRechnung / EN 16931 im CII-Format (auch Factur-X / ZUGFeRD)
 *  - XRechnung / EN 16931 im UBL-Format (Invoice und CreditNote)
 *  - ZUGFeRD / Factur-X als PDF mit eingebetteter XML
 * Ergebnis ist ein einheitliches Objekt für den Wareneingang.
 */

import { dekodiere } from './csv.js'
import { dateiLesen } from './dateilesen.js'

const EINHEIT = { H87: 'Stk', C62: 'Stk', EA: 'Stk', PCE: 'Stk', LTR: 'L', HUR: 'Std', SET: 'Satz', PR: 'Paar', KGM: 'kg', MTR: 'm', LS: 'pausch.' }

const zahl = (s) => (s === null || s === undefined || s === '' ? null : Number(String(s).trim()))
const r4 = (n) => Math.round(n * 10000) / 10000
const r2 = (n) => Math.round(n * 100) / 100

/** Lokaler Elementname ohne Präfix */
const ln = (e) => (e.localName || e.nodeName || '').split(':').pop()

/** Kinder/Nachfahren ohne Namespace-Ärger: Pfad aus lokalen Namen */
function pfad(el, ...namen) {
  let akt = [el]
  for (const n of namen) {
    const next = []
    for (const e of akt) for (const k of e.children) if (ln(k) === n) next.push(k)
    akt = next
    if (!akt.length) return []
  }
  return akt
}
const eins = (el, ...namen) => (el ? pfad(el, ...namen)[0] || null : null)
const txt = (el, ...namen) => {
  const e = namen.length ? eins(el, ...namen) : el
  const t = e?.textContent?.trim()
  return t || null
}
const datumCII = (s) => (s && /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s || null)

function parseCII(root) {
  const doc = eins(root, 'ExchangedDocument')
  const tx = eins(root, 'SupplyChainTradeTransaction')
  const agr = eins(tx, 'ApplicableHeaderTradeAgreement')
  const set = eins(tx, 'ApplicableHeaderTradeSettlement')
  const seller = eins(agr, 'SellerTradeParty')
  const buyer = eins(agr, 'BuyerTradeParty')
  const steuer = pfad(seller, 'SpecifiedTaxRegistration').map((e) => eins(e, 'ID'))
  const adr = eins(seller, 'PostalTradeAddress')
  const sum = eins(set, 'SpecifiedTradeSettlementHeaderMonetarySummation')
  const typCode = txt(doc, 'TypeCode')

  const positionen = pfad(tx, 'IncludedSupplyChainTradeLineItem').map((li) => {
    const prod = eins(li, 'SpecifiedTradeProduct')
    const qEl = eins(li, 'SpecifiedLineTradeDelivery', 'BilledQuantity')
    const menge = zahl(qEl?.textContent) ?? 1
    const preisEl = eins(li, 'SpecifiedLineTradeAgreement', 'NetPriceProductTradePrice')
    const preis = zahl(txt(preisEl, 'ChargeAmount'))
    const basis = zahl(txt(preisEl, 'BasisQuantity')) || 1
    const betrag = zahl(txt(li, 'SpecifiedLineTradeSettlement', 'SpecifiedTradeSettlementLineMonetarySummation', 'LineTotalAmount'))
    const satz = zahl(txt(li, 'SpecifiedLineTradeSettlement', 'ApplicableTradeTax', 'RateApplicablePercent'))
    return {
      pos: txt(li, 'AssociatedDocumentLineDocument', 'LineID'),
      artikelnr: txt(prod, 'SellerAssignedID'),
      kaeufer_artikelnr: txt(prod, 'BuyerAssignedID'),
      ean: txt(prod, 'GlobalID'),
      bezeichnung: txt(prod, 'Name') || 'Position',
      menge,
      einheit: EINHEIT[qEl?.getAttribute('unitCode')] || 'Stk',
      einheit_code: qEl?.getAttribute('unitCode'),
      ek_netto: betrag != null && menge ? r4(betrag / menge) : r4((preis || 0) / basis),
      betrag: betrag ?? r2(menge * (preis || 0) / basis),
      ust_satz: satz,
    }
  })

  return {
    format: 'CII',
    typ: typCode === '381' ? 'gutschrift' : 'rechnung',
    typ_code: typCode,
    nr: txt(doc, 'ID'),
    datum: datumCII(txt(doc, 'IssueDateTime', 'DateTimeString')),
    faellig: datumCII(txt(set, 'SpecifiedTradePaymentTerms', 'DueDateDateTime', 'DateTimeString')),
    lieferdatum: datumCII(txt(tx, 'ApplicableHeaderTradeDelivery', 'ActualDeliverySupplyChainEvent', 'OccurrenceDateTime', 'DateTimeString')),
    waehrung: txt(set, 'InvoiceCurrencyCode'),
    lieferant: {
      name: txt(seller, 'Name'),
      ust_id: steuer.find((e) => e?.getAttribute('schemeID') === 'VA')?.textContent?.trim() || null,
      steuernummer: steuer.find((e) => e?.getAttribute('schemeID') === 'FC')?.textContent?.trim() || null,
      strasse: txt(adr, 'LineOne'),
      plz: txt(adr, 'PostcodeCode'),
      ort: txt(adr, 'CityName'),
      email: txt(seller, 'URIUniversalCommunication', 'URIID') || txt(seller, 'DefinedTradeContact', 'EmailURIUniversalCommunication', 'URIID'),
      telefon: txt(seller, 'DefinedTradeContact', 'TelephoneUniversalCommunication', 'CompleteNumber'),
    },
    kaeufer: { name: txt(buyer, 'Name') },
    netto: zahl(txt(sum, 'TaxBasisTotalAmount')),
    ust: zahl(txt(sum, 'TaxTotalAmount')),
    brutto: zahl(txt(sum, 'GrandTotalAmount')),
    zahlbetrag: zahl(txt(sum, 'DuePayableAmount')),
    positionen,
  }
}

function parseUBL(root) {
  const gutschrift = ln(root) === 'CreditNote'
  const supplier = eins(root, 'AccountingSupplierParty', 'Party')
  const buyer = eins(root, 'AccountingCustomerParty', 'Party')
  const adr = eins(supplier, 'PostalAddress')
  const steuerIds = pfad(supplier, 'PartyTaxScheme').map((e) => ({ id: txt(e, 'CompanyID'), scheme: txt(e, 'TaxScheme', 'ID') }))
  const sum = eins(root, 'LegalMonetaryTotal')
  const lineName = gutschrift ? 'CreditNoteLine' : 'InvoiceLine'
  const qtyName = gutschrift ? 'CreditedQuantity' : 'InvoicedQuantity'

  const positionen = pfad(root, lineName).map((li) => {
    const qEl = eins(li, qtyName)
    const menge = zahl(qEl?.textContent) ?? 1
    const betrag = zahl(txt(li, 'LineExtensionAmount'))
    const preis = zahl(txt(li, 'Price', 'PriceAmount'))
    const basis = zahl(txt(li, 'Price', 'BaseQuantity')) || 1
    const item = eins(li, 'Item')
    return {
      pos: txt(li, 'ID'),
      artikelnr: txt(item, 'SellersItemIdentification', 'ID'),
      kaeufer_artikelnr: txt(item, 'BuyersItemIdentification', 'ID'),
      ean: txt(item, 'StandardItemIdentification', 'ID'),
      bezeichnung: txt(item, 'Name') || txt(item, 'Description') || 'Position',
      menge,
      einheit: EINHEIT[qEl?.getAttribute('unitCode')] || 'Stk',
      einheit_code: qEl?.getAttribute('unitCode'),
      ek_netto: betrag != null && menge ? r4(betrag / menge) : r4((preis || 0) / basis),
      betrag: betrag ?? r2(menge * (preis || 0) / basis),
      ust_satz: zahl(txt(item, 'ClassifiedTaxCategory', 'Percent')),
    }
  })

  return {
    format: 'UBL',
    typ: gutschrift ? 'gutschrift' : 'rechnung',
    typ_code: txt(root, gutschrift ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'),
    nr: txt(root, 'ID'),
    datum: txt(root, 'IssueDate'),
    faellig: txt(root, 'DueDate') || txt(root, 'PaymentMeans', 'PaymentDueDate'),
    lieferdatum: txt(root, 'Delivery', 'ActualDeliveryDate'),
    waehrung: txt(root, 'DocumentCurrencyCode'),
    lieferant: {
      name: txt(supplier, 'PartyName', 'Name') || txt(supplier, 'PartyLegalEntity', 'RegistrationName'),
      ust_id: steuerIds.find((s) => s.scheme === 'VAT')?.id || null,
      steuernummer: steuerIds.find((s) => s.scheme !== 'VAT')?.id || null,
      strasse: txt(adr, 'StreetName'),
      plz: txt(adr, 'PostalZone'),
      ort: txt(adr, 'CityName'),
      email: txt(supplier, 'EndpointID') || txt(supplier, 'Contact', 'ElectronicMail'),
      telefon: txt(supplier, 'Contact', 'Telephone'),
    },
    kaeufer: { name: txt(buyer, 'PartyName', 'Name') || txt(buyer, 'PartyLegalEntity', 'RegistrationName') },
    netto: zahl(txt(sum, 'TaxExclusiveAmount')),
    ust: zahl(txt(root, 'TaxTotal', 'TaxAmount')),
    brutto: zahl(txt(sum, 'TaxInclusiveAmount')),
    zahlbetrag: zahl(txt(sum, 'PayableAmount')),
    positionen,
  }
}

/** XML-Text → einheitliches Rechnungsobjekt */
export function parseERechnung(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText.replace(/^﻿/, ''), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist beschädigt oder unvollständig (kein gültiges XML). Bitte noch einmal herunterladen.')
  const root = doc.documentElement
  let r
  if (ln(root) === 'CrossIndustryInvoice') r = parseCII(root)
  else if (ln(root) === 'Invoice' || ln(root) === 'CreditNote') r = parseUBL(root)
  else throw new Error(`Unbekanntes Format (<${ln(root)}>). Unterstützt: XRechnung (CII/UBL), ZUGFeRD, Factur-X.`)
  if (!r.nr) throw new Error('Rechnungsnummer fehlt in der E-Rechnung.')
  if (!r.positionen.length) throw new Error('Die E-Rechnung enthält keine Positionen.')

  // Plausibilität
  const summePos = r2(r.positionen.reduce((s, p) => s + p.betrag, 0))
  r.summe_positionen = summePos
  r.warnungen = []
  if (r.waehrung && r.waehrung !== 'EUR') r.warnungen.push(`Währung ist ${r.waehrung}, nicht EUR.`)
  if (r.netto != null && Math.abs(summePos - r.netto) > 0.02) {
    r.warnungen.push(`Summe der Positionen (${summePos.toFixed(2)} €) weicht vom Netto der Rechnung (${r.netto.toFixed(2)} €) ab – vermutlich Zu- oder Abschläge auf Belegebene.`)
  }
  return r
}

/** Liest XML direkt oder holt sie aus einem ZUGFeRD-/Factur-X-PDF */
export async function leseERechnungDatei(datei) {
  const name = datei.name || 'datei'
  const bytes = await dateiLesen(datei, 'erechnung')
  const istPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 // %PDF
  if (!istPdf) {
    const text = dekodiere(bytes)
    if (!text.replace(/^\uFEFF/, '').trimStart().startsWith('<')) throw new Error('Das ist keine E-Rechnung. Gebraucht wird eine XML-Datei oder ein ZUGFeRD-PDF.')
    return { ...parseERechnung(text), xml: text, quelle: name }
  }
  const pdfjs = await import('pdfjs-dist')
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  let doc
  try { doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise } catch (e) {
    throw new Error(e?.name === 'PasswordException' ? 'Das PDF ist mit einem Passwort geschützt. Bitte ohne Passwort speichern und noch einmal wählen.' : 'Das PDF ist beschädigt oder unvollständig. Bitte noch einmal herunterladen.', { cause: e })
  }
  const liste = anhaengeAlsListe(await doc.getAttachments())
  const bevorzugt = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml', 'zugferd_invoice.xml']
  const treffer = liste.find((a) => bevorzugt.includes(a.filename?.toLowerCase())) || liste.find((a) => a.filename?.toLowerCase().endsWith('.xml'))
  if (!treffer) {
    throw new Error('Dieses PDF enthält keine eingebettete E-Rechnung (kein ZUGFeRD/Factur-X). Normale PDF-Lieferscheine bitte über „PDF auslesen“ im Wareneingang erfassen.')
  }
  const inhalt = treffer.content || (await doc.getAttachmentContent(treffer.id))
  if (!inhalt) throw new Error(`Der Anhang ${treffer.filename} im PDF ist leer.`)
  const text = dekodiere(inhalt)
  return { ...parseERechnung(text), xml: text, quelle: `${name} → ${treffer.filename}` }
}

/**
 * pdf.js liefert Anhänge je nach Version als Objekt (bis v5) oder als Map (ab v6),
 * der Inhalt kann ab v6 auch erst über getAttachmentContent(id) kommen.
 */
export function anhaengeAlsListe(anh) {
  if (!anh) return []
  const eintraege = anh instanceof Map ? [...anh.entries()] : Object.entries(anh)
  return eintraege.map(([id, a]) => ({ ...a, id }))
}

/**
 * Skonto aus der E-Rechnung lesen. XRechnung-Konvention im Zahlungsbedingungs-Text:
 * #SKONTO#TAGE=10#PROZENT=2.00#  (bei CII alternativ ApplicableTradePaymentDiscountTerms)
 */
export function skontoAusXml(xml, rechnungsdatum) {
  if (!xml) return null
  let tage
  let prozent
  const m = xml.match(/#SKONTO#TAGE=(\d+)#PROZENT=([\d.,]+)#/i)
  if (m) { tage = Number(m[1]); prozent = Number(m[2].replace(',', '.')) } else {
    const p = xml.match(/ApplicableTradePaymentDiscountTerms[\s\S]*?CalculationPercent[^>]*>\s*([\d.]+)\s*</)
    const t = xml.match(/ApplicableTradePaymentDiscountTerms[\s\S]*?BasisPeriodMeasure[^>]*>\s*(\d+)\s*</)
    if (p && t) { prozent = Number(p[1]); tage = Number(t[1]) }
  }
  if (!prozent || !tage || !rechnungsdatum) return null
  const d = new Date(rechnungsdatum + 'T00:00:00')
  d.setDate(d.getDate() + tage)
  return { skonto_prozent: prozent, skonto_tage: tage, skonto_bis: new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
}
