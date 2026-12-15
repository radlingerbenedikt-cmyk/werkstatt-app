/** Erzeugt einen Beispiel-Kontoauszug (CAMT.053) passend zu den offenen Rechnungen der Demo */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')

export function beispielKontoauszug(offene = [], eingang = []) {
  const heute = new Date()
  const tag = (minus) => new Date(heute.getTime() - minus * 86400000).toISOString().slice(0, 10)
  const eintraege = []
  const ntry = (betrag, dt, name, iban, zweck, minus) => {
    const soll = betrag < 0
    eintraege.push(`
   <Ntry><Amt Ccy="EUR">${Math.abs(betrag).toFixed(2)}</Amt><CdtDbtInd>${soll ? 'DBIT' : 'CRDT'}</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts>
    <BookgDt><Dt>${tag(minus)}</Dt></BookgDt><ValDt><Dt>${tag(minus)}</Dt></ValDt><AcctSvcrRef>DEMO-${eintraege.length + 1}-${dt}</AcctSvcrRef>
    <NtryDtls><TxDtls><Amt Ccy="EUR">${Math.abs(betrag).toFixed(2)}</Amt>
     <RltdPties><${soll ? 'Cdtr' : 'Dbtr'}><Pty><Nm>${esc(name)}</Nm></Pty></${soll ? 'Cdtr' : 'Dbtr'}>${iban ? `<${soll ? 'Cdtr' : 'Dbtr'}Acct><Id><IBAN>${iban}</IBAN></Id></${soll ? 'Cdtr' : 'Dbtr'}Acct>` : ''}</RltdPties>
     <RmtInf><Ustrd>${esc(zweck)}</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>`)
  }
  const stamp = Date.now().toString(36)
  // 1. Kunde zahlt mit Rechnungsnummer (Schreibweise mit Leerzeichen)
  if (offene[0]) ntry(Number(offene[0].offen), stamp, offene[0].kunde, 'DE11111111111111111111', `${offene[0].rechnungsnr.replace(/-/g, ' ')} vielen Dank`, 1)
  // 2. Kunde zahlt ohne Nummer – nur Betrag + Name passen
  if (offene[1]) ntry(Number(offene[1].offen), stamp, offene[1].kunde, 'DE33333333333333333333', 'Überweisung Werkstatt', 1)
  // 3. Lieferantenrechnung bezahlt
  if (eingang[0]) ntry(-Number(eingang[0].beleg_brutto), stamp, eingang[0].lieferant, 'DE02120300000000202051', `Rg. ${eingang[0].rechnung_lieferant_nr}`, 0)
  // 4. Kosten ohne Rechnung im Programm
  ntry(-850, stamp, 'Hallenvermietung Beispiel', 'DE44444444444444444444', 'Miete Halle Jolling ' + heute.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), 2)
  ntry(-12.9, stamp, 'Beispielbank', null, 'Kontoführungsgebühr', 0)
  // 5. Unklarer Eingang
  ntry(150, stamp, 'Josef Beispiel', 'DE55555555555555555555', 'Anzahlung Reifen', 0)

  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
 <BkToCstmrStmt>
  <GrpHdr><MsgId>DEMO-${stamp}</MsgId><CreDtTm>${heute.toISOString()}</CreDtTm></GrpHdr>
  <Stmt><Id>DEMO-${stamp}</Id><Acct><Id><IBAN>DE89370400440532013000</IBAN></Id></Acct>${eintraege.join('')}
  </Stmt>
 </BkToCstmrStmt>
</Document>`
}
