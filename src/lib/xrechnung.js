/**
 * Erzeugt eine E-Rechnung im Format XRechnung 3.0 (UN/CEFACT CII, EN 16931).
 * Die XML-Datei IST die E-Rechnung – sie kann so per E-Mail verschickt werden.
 * Storno wird als Gutschrift (TypeCode 381) mit positiven Beträgen ausgegeben.
 */

import { round2, UST_ARTEN, ustHinweise } from './steuer.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const d8 = (iso) => String(iso).slice(0, 10).replace(/-/g, '')
const a2 = (n) => Number(n).toFixed(2)
const q4 = (n) => String(Math.round(Number(n) * 10000) / 10000)

const genau = (n) => Math.round(n * 1e8) / 1e8
const stellen = (n) => genau(n).toFixed(8).replace(/\.?0+$/, '')   // nie „1e-7“

const EINHEIT = { Stk: 'H87', L: 'LTR', Std: 'HUR', Satz: 'SET', Paar: 'PR', kg: 'KGM', m: 'MTR', 'pausch.': 'LS' }

/** Prüft die XRechnung-Pflichtangaben und liefert fehlende Felder */
export function xrechnungFehlend(d) {
  const f = []
  const F = d.F
  const K = d.K
  if (!F.name) f.push('Firmenname')
  if (!F.strasse || !F.plz || !F.ort) f.push('Firmenadresse')
  if (!F.ust_id && !F.steuernummer) f.push('USt-IdNr. oder Steuernummer der Firma')
  if (!F.telefon) f.push('Telefon der Firma')
  if (!F.email) f.push('E-Mail der Firma')
  if (!F.iban && d.typ !== 'storno') f.push('IBAN der Firma')
  if (!K.strasse || !K.plz || !K.ort) f.push('Adresse des Kunden')
  if (!K.email) f.push('E-Mail des Kunden')
  const arten = d.gruppen.map((g) => g.art).filter(Boolean)
  if (arten.length && !F.ust_id) f.push('USt-IdNr. der Firma')
  if (arten.some((a) => a === 'ig' || a === 'rc') && !K.ust_id) f.push('USt-IdNr. des Kunden')
  return f
}

export function xrechnungXml(d) {
  const fehlt = xrechnungFehlend(d)
  if (fehlt.length) throw new Error('Für die E-Rechnung fehlen: ' + fehlt.join(', '))

  const F = d.F
  const K = d.K
  const storno = d.typ === 'storno'
  const vz = storno ? -1 : 1 // Gutschrift mit positiven Beträgen
  const kat = (satz, art) => (d.klein ? 'E' : art ? UST_ARTEN[art].kat : satz > 0 ? 'S' : 'Z')
  // Altteilsteuer wie im KoSIT-Testfall 03.06a: Altteilwert als Position mit Steuer,
  // danach mit Menge -1 ohne Steuer wieder heraus. Netto bleibt gleich, die Steuer steigt.
  let nr = Math.max(0, ...d.pos.map((p) => p.pos))
  const alle = d.pos.flatMap((p) => (!p.altteil ? [p] : [p,
    { pos: ++nr, bezeichnung: `Bemessungsgrundlage und Umsatzsteuer auf Altteil (Pos. ${p.pos})`, menge: vz, einheit: 'Stk', preis: vz * p.altteil, rabatt: 0, satz: p.satz, netto: p.altteil },
    { pos: ++nr, bezeichnung: `Korrektur Bemessungsgrundlage Altteil (Pos. ${p.pos})`, menge: -vz, einheit: 'Stk', preis: vz * p.altteil, rabatt: 0, satz: 0, netto: -p.altteil }]))
  // Steuerblöcke: je Kategorie, Satz und Grund genau einer
  const bloecke = new Map()
  const block = (satz, art, basis, ust) => {
    const k = `${kat(satz, art)}|${satz}`
    const b = bloecke.get(k) || { satz, art, gruende: new Set(), basis: 0, ust: 0 }
    if (art) b.gruende.add(art)
    b.basis = round2(b.basis + basis); b.ust = round2(b.ust + ust); bloecke.set(k, b)
  }
  for (const g of d.gruppen) {
    block(g.satz, g.art, g.netto + (g.altteil || 0), g.ust)
    if (g.altteil) block(0, null, -g.altteil, 0)
  }
  const grund = (b) => d.klein ? '<ram:ExemptionReason>Kleinunternehmer gemäß § 19 UStG</ram:ExemptionReason>'
    : b.gruende.size ? `<ram:ExemptionReason>${esc([...b.gruende].map((a) => UST_ARTEN[a].hinweis).join(' '))}</ram:ExemptionReason>` : ''
  const grundCode = (b) => (!d.klein && b.gruende.size === 1 && UST_ARTEN[[...b.gruende][0]].code ? `<ram:ExemptionReasonCode>${UST_ARTEN[[...b.gruende][0]].code}</ram:ExemptionReasonCode>` : '')
  const kunde = [K.vorname, K.nachname].filter(Boolean).join(' ')

  const notizen = [
    storno && d.original && `Storno zu Rechnung ${d.original.rechnungsnr}${d.storno_grund ? ': ' + d.storno_grund : ''}`,
    d.kopftext,
    d.FZ?.kennzeichen && `Fahrzeug: ${[d.FZ.kennzeichen, d.FZ.marke, d.FZ.modell, d.FZ.fin && 'FIN ' + d.FZ.fin].filter(Boolean).join(' ')}${d.km ? `, km-Stand ${d.km}` : ''}`,
    d.klein && 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.',
    ...(d.klein ? [] : ustHinweise(d.gruppen)),
    d.fusstext,
  ].filter(Boolean)

  const zeilen = alle.map((p) => {
    // Ungerundet bis 8 Stellen: Preis minus Nachlass muss genau den Nettopreis ergeben, und Menge × Nettopreis die Zeile
    const nettoPreis = genau(p.preis * (1 - p.rabatt / 100))
    return `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${p.pos}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>${p.artikelnr ? `<ram:SellerAssignedID>${esc(p.artikelnr)}</ram:SellerAssignedID>` : ''}<ram:Name>${esc(p.bezeichnung)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        ${p.rabatt ? `<ram:GrossPriceProductTradePrice><ram:ChargeAmount>${q4(p.preis)}</ram:ChargeAmount><ram:AppliedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>${stellen(p.preis - nettoPreis)}</ram:ActualAmount></ram:AppliedTradeAllowanceCharge></ram:GrossPriceProductTradePrice>` : ''}
        <ram:NetPriceProductTradePrice><ram:ChargeAmount>${stellen(nettoPreis)}</ram:ChargeAmount></ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${EINHEIT[p.einheit] || 'H87'}">${q4(vz * p.menge)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${kat(p.satz, p.art)}</ram:CategoryCode><ram:RateApplicablePercent>${p.satz}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${a2(vz * p.netto)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`
  }).join('')

  const adresse = (x) => `<ram:PostalTradeAddress><ram:PostcodeCode>${esc(x.plz)}</ram:PostcodeCode><ram:LineOne>${esc(x.strasse)}</ram:LineOne><ram:CityName>${esc(x.ort)}</ram:CityName><ram:CountryID>${esc(x.land || 'DE')}</ram:CountryID></ram:PostalTradeAddress>`

  const steuern = [...bloecke.values()].map((g) => `
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${a2(vz * g.ust)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${grund(g)}
        <ram:BasisAmount>${a2(vz * g.basis)}</ram:BasisAmount><ram:CategoryCode>${kat(g.satz, g.art)}</ram:CategoryCode>${grundCode(g)}<ram:RateApplicablePercent>${g.satz}</ram:RateApplicablePercent>
      </ram:ApplicableTradeTax>`).join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${esc(d.nr)}</ram:ID>
    <ram:TypeCode>${storno ? '381' : '380'}</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">${d8(d.datum)}</udt:DateTimeString></ram:IssueDateTime>
    ${notizen.map((n) => `<ram:IncludedNote><ram:Content>${esc(n)}</ram:Content></ram:IncludedNote>`).join('\n    ')}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${zeilen}
    <ram:ApplicableHeaderTradeAgreement>
      <ram:BuyerReference>${esc(K.leitweg_id || K.kundennr)}</ram:BuyerReference>
      <ram:SellerTradeParty>
        ${!F.ust_id && !F.handelsregister && F.steuernummer ? `<ram:ID>${esc(F.steuernummer)}</ram:ID>` : ''}
        <ram:Name>${esc(F.name)}</ram:Name>
        ${F.handelsregister ? `<ram:SpecifiedLegalOrganization><ram:ID>${esc(F.handelsregister)}</ram:ID></ram:SpecifiedLegalOrganization>` : ''}
        <ram:DefinedTradeContact>
          <ram:PersonName>${esc(F.geschaeftsfuehrer || F.inhaber || F.name)}</ram:PersonName>
          <ram:TelephoneUniversalCommunication><ram:CompleteNumber>${esc(F.telefon)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>
          <ram:EmailURIUniversalCommunication><ram:URIID>${esc(F.email)}</ram:URIID></ram:EmailURIUniversalCommunication>
        </ram:DefinedTradeContact>
        ${adresse({ ...F, land: 'DE' })}
        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${esc(F.email)}</ram:URIID></ram:URIUniversalCommunication>
        ${F.ust_id ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${esc(F.ust_id)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}
        ${F.steuernummer ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${esc(F.steuernummer)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>
        <ram:Name>${esc(K.firmenname || kunde)}</ram:Name>
        ${adresse(K)}
        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${esc(K.email)}</ram:URIID></ram:URIUniversalCommunication>
        ${K.ust_id ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${esc(K.ust_id)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}
      </ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>${d.gruppen.some((g) => g.art === 'ig') ? `
      <ram:ShipToTradeParty>${adresse(K)}</ram:ShipToTradeParty>` : ''}
      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${d8(d.bis || d.leistungsdatum)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      ${F.iban ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${esc(F.iban.replace(/\s/g, ''))}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}${steuern}
      ${d.bis ? `<ram:BillingSpecifiedPeriod><ram:StartDateTime><udt:DateTimeString format="102">${d8(d.leistungsdatum)}</udt:DateTimeString></ram:StartDateTime><ram:EndDateTime><udt:DateTimeString format="102">${d8(d.bis)}</udt:DateTimeString></ram:EndDateTime></ram:BillingSpecifiedPeriod>` : ''}
      <ram:SpecifiedTradePaymentTerms>
        <ram:Description>${storno ? 'Gutschrift' : `Zahlbar bis ${d.zahlungsziel ? d.zahlungsziel.split('-').reverse().join('.') : 'sofort'} ohne Abzug`}</ram:Description>
        ${!storno && d.zahlungsziel ? `<ram:DueDateDateTime><udt:DateTimeString format="102">${d8(d.zahlungsziel)}</udt:DateTimeString></ram:DueDateDateTime>` : ''}
      </ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${a2(vz * d.netto)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${a2(vz * d.netto)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${a2(vz * d.ust)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${a2(vz * d.brutto)}</ram:GrandTotalAmount>
        <ram:DuePayableAmount>${a2(vz * d.brutto)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
      ${storno && d.original ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${esc(d.original.rechnungsnr)}</ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${d8(d.original.rechnungsdatum)}</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>` : ''}
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`
}
