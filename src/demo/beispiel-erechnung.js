/** Beispiel einer Lieferanten-E-Rechnung (XRechnung UBL) für die Demo – alle Daten erfunden */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

export function beispielERechnung(firmenname) {
  const d = new Date()
  const iso = (x) => x.toISOString().slice(0, 10)
  const heute = iso(d)
  const faellig = iso(new Date(d.getTime() + 30 * 86400000))
  const nr = `TG-${d.getFullYear()}-${String(Math.floor(Math.random() * 90000) + 10000)}`
  const kaeufer = esc(firmenname || 'Kfz-Service Muster')
  return `<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${nr}</cbc:ID>
  <cbc:IssueDate>${heute}</cbc:IssueDate>
  <cbc:DueDate>${faellig}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>40815</cbc:BuyerReference>
  <cac:AccountingSupplierParty><cac:Party>
    <cbc:EndpointID schemeID="EM">rechnung@teilehandel-beispiel.de</cbc:EndpointID>
    <cac:PartyName><cbc:Name>Teilegroßhandel Beispiel</cbc:Name></cac:PartyName>
    <cac:PostalAddress><cbc:StreetName>Industriestr. 4</cbc:StreetName><cbc:CityName>Rosenheim</cbc:CityName><cbc:PostalZone>83026</cbc:PostalZone><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
    <cac:PartyTaxScheme><cbc:CompanyID>DE333333333</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>
    <cac:PartyLegalEntity><cbc:RegistrationName>Teilegroßhandel Beispiel GmbH</cbc:RegistrationName></cac:PartyLegalEntity>
    <cac:Contact><cbc:Name>Buchhaltung</cbc:Name><cbc:Telephone>08031 0000</cbc:Telephone><cbc:ElectronicMail>rechnung@teilehandel-beispiel.de</cbc:ElectronicMail></cac:Contact>
  </cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party>
    <cbc:EndpointID schemeID="EM">info@beispiel-werkstatt.de</cbc:EndpointID>
    <cac:PostalAddress><cbc:StreetName>Musterweg 1</cbc:StreetName><cbc:CityName>Musterstadt</cbc:CityName><cbc:PostalZone>12345</cbc:PostalZone><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
    <cac:PartyLegalEntity><cbc:RegistrationName>${kaeufer}</cbc:RegistrationName></cac:PartyLegalEntity>
  </cac:Party></cac:AccountingCustomerParty>
  <cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>DE02120300000000202051</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>
  <cac:PaymentTerms><cbc:Note>Zahlbar innerhalb 30 Tagen netto, bei Zahlung innerhalb 10 Tagen 2 % Skonto.
#SKONTO#TAGE=10#PROZENT=2.00#
</cbc:Note></cac:PaymentTerms>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">110.68</cbc:TaxAmount>
    <cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">582.50</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">110.68</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="EUR">582.50</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="EUR">582.50</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">693.18</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">693.18</cbc:PayableAmount></cac:LegalMonetaryTotal>
  <cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="LTR">60</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">378.00</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Motoröl 5W-30 LL-04 60L Fass</cbc:Name><cac:SellersItemIdentification><cbc:ID>OEL-5W30</cbc:ID></cac:SellersItemIdentification><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">6.30</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
  <cac:InvoiceLine><cbc:ID>2</cbc:ID><cbc:InvoicedQuantity unitCode="H87">5</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">36.50</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Ölfilter VW 1.4/2.0 TSI</cbc:Name><cac:SellersItemIdentification><cbc:ID>TG-77120</cbc:ID></cac:SellersItemIdentification><cac:StandardItemIdentification><cbc:ID schemeID="0160">4011558000000</cbc:ID></cac:StandardItemIdentification><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">7.30</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
  <cac:InvoiceLine><cbc:ID>3</cbc:ID><cbc:InvoicedQuantity unitCode="SET">2</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">158.00</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Bremsbeläge VA VW Golf VII</cbc:Name><cac:SellersItemIdentification><cbc:ID>TG-40017</cbc:ID></cac:SellersItemIdentification><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">79.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
  <cac:InvoiceLine><cbc:ID>4</cbc:ID><cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">10.00</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Frachtpauschale</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">10.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
</ubl:Invoice>
`
}
