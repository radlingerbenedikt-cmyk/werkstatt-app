// Kaputte Dateien: klare Meldung, nichts angelegt, die richtige Datei danach geht.
import { test, expect } from '@playwright/test'

const f = (name, inhalt, mimeType = 'text/csv') => ({ name, mimeType, buffer: Buffer.from(inhalt) })
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const camt = (tag) => `<Document><Stmt><Ntry><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>${tag}</Dt></BookgDt><AddtlNtryInf>Dateitest ${tag}</AddtlNtryInf></Ntry></Stmt></Document>`

test('Kaputte Dateien bei Datenübernahme, Bank und Wareneingang', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const meldung = async (feld, datei, text) => {
    await feld.setInputFiles(datei)
    await expect(page.getByText(text).first()).toBeVisible()
  }
  await zu(page, '#/datenuebernahme')
  const csv = page.locator('input[type=file]').first()
  await meldung(csv, f('leer.csv', ''), /Datei ist leer/)
  await meldung(csv, f('kunden.csv', [0x50, 0x4b, 3, 4, 0]), /Das ist eine Excel-Datei/)
  await meldung(csv, f('halb.csv', 'Nachname;Ort\n"Muster;Prien\n'), /schließendes Anführungszeichen/)
  await expect(page.getByText('So bekommst du die Daten')).toBeVisible()

  await zu(page, '#/bank')
  await expect(page.getByRole('button', { name: 'Kontoauszug importieren' })).toBeVisible()
  const bank = page.locator('input[type=file]').first()
  await meldung(bank, f('ab.xml', camt('2026-12-01').slice(0, 90), 'text/xml'), /beschädigt oder unvollständig/)
  await meldung(bank, f('tag.xml', camt('2026-12-01').replace('</Stmt>', camt('2026-02-31').match(/<Ntry>.*<\/Ntry>/)[0] + '</Stmt>'), 'text/xml'), /Umsatz 2: Datum oder Betrag/)
  await expect(page.getByText('Dateitest 2026-12-01')).toHaveCount(0)
  await meldung(bank, f('gut.xml', camt('2026-12-01'), 'text/xml'), /1 neue Umsätze importiert/)

  await zu(page, '#/wareneingang')
  await expect(page.getByRole('button', { name: 'E-Rechnung importieren' })).toBeVisible()
  const we = page.locator('input[type=file]').first()
  await meldung(we, f('r.pdf', '%PDF-1.7\nkaputt', 'application/pdf'), /PDF ist beschädigt/)
  await meldung(we, f('r.txt', 'nur Text', 'text/plain'), /keine E-Rechnung/)
  await expect(page.locator('.modal')).toHaveCount(0)
})

test('Kontoauszug mit Sammelbuchungen: nichts wird doppelt gezählt', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }); await page.evaluate(() => { location.hash = '#/bank' })
  await expect(page.getByRole('button', { name: 'Kontoauszug importieren' })).toBeVisible()
  const tx = (name, betrag = '', art = '') => `<TxDtls>${betrag && `<Amt Ccy="EUR">${betrag}</Amt>`}${art && `<CdtDbtInd>${art}</CdtDbtInd>`}<RltdPties><Dbtr><Nm>${name}</Nm></Dbtr><Cdtr><Nm>${name}</Nm></Cdtr></RltdPties><RmtInf><Ustrd>Zweck ${name}</Ustrd></RmtInf></TxDtls>`
  const buchung = (summe, ...posten) => `<Ntry><Amt Ccy="EUR">${summe}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2024-03-05</Dt></BookgDt><NtryDtls>${posten.join('')}</NtryDtls></Ntry>`
  const xml = `<?xml version="1.0"?><Document><BkToCstmrStmt><Stmt>${buchung('777.00', tx('Ohne A'), tx('Ohne B'), tx('Ohne C'))}${buchung('90.00', tx('Mit A', '100.00'), tx('Mit B', '10.00', 'DBIT'))}${buchung('55.00', tx('Einzeln'))}</Stmt></BkToCstmrStmt></Document>`
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'sammel.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await expect(page.getByText('CAMT: 4 neue Umsätze importiert')).toBeVisible()
  const zeile = (t) => page.locator('tbody tr', { hasText: t })
  await expect(zeile('Sammelbuchung mit 3 Posten')).toHaveCount(1); await expect(zeile('Sammelbuchung mit 3 Posten')).toContainText('777,00'); await expect(zeile('Zweck Ohne')).toHaveCount(0)
  await expect(zeile('Zweck Mit A')).toContainText('100,00'); await expect(zeile('Zweck Mit B')).toContainText(/[-−]10,00/); await expect(zeile('Zweck Einzeln')).toContainText('55,00')
})
