// Kontoauszug als MT940 und als echtes PDF, dieselben Umsätze nicht doppelt, Auszahlung vom Kartenterminal
import { test, expect } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })
const zu = async (page) => { await page.goto('/#/bank'); await expect(page.getByRole('button', { name: 'Kontoauszug importieren' })).toBeVisible({ timeout: 120000 }) }
const feld = (page) => page.locator('input[type=file]').first()
async function pdf(zeilen) {
  const d = await PDFDocument.create(), s = d.addPage([595, 842]), f = await d.embedFont(StandardFonts.Helvetica)
  zeilen.forEach(([links, rechts], i) => { s.drawText(links, { x: 40, y: 780 - i * 16, size: 10, font: f }); if (rechts) s.drawText(rechts, { x: 540 - f.widthOfTextAtSize(rechts, 10), y: 780 - i * 16, size: 10, font: f }) })
  return { name: 'auszug.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) }
}

test('MT940, dann derselbe Zeitraum als PDF: nachgerechnet, Doppeltes ausgelassen, falsche Summe abgelehnt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await zu(page)
  const mt = ':20:X\n:60F:C240301EUR100,00\n:61:2403040304C70,00NTRF\n:86:166?20SVWZ+Kontodaten Eins?32EVA BEISPIEL\n:62F:C240304EUR170,00\n-\n'
  await feld(page).setInputFiles({ name: 'maerz.sta', mimeType: 'application/octet-stream', buffer: Buffer.from(mt) }); await expect(page.getByText('MT940: 1 neue Umsätze importiert')).toBeVisible()
  const zeilen = [['Kontostand am 01.03.2024, Auszug 3', '100,00'], ['04.03.2024 Gutschrift', '70,00'], ['Eva Beispiel'], ['05.03.2024 Lastschrift', '-20,50'], ['Kontodaten Strom'], ['Kontostand am 31.03.2024', '149,50']]
  await feld(page).setInputFiles(await pdf(zeilen.map(([a, b]) => [a, b === '149,50' ? '150,50' : b]))); await expect(page.locator('.toast.err')).toContainText('nicht sicher lesen')
  await feld(page).setInputFiles(await pdf(zeilen)); const d = page.getByRole('dialog', { name: 'Kontoauszug aus PDF' }); await expect(d).toContainText('1 neue Umsätze'); await d.getByRole('button', { name: 'Einlesen' }).click()
  const h = page.locator('.bank-doppelt'); await expect(h).toContainText('Ein Umsatz wurde ausgelassen'); await expect(h).toContainText('70,00'); await bild(page, 'bank-doppelt')
  await expect(page.locator('tbody tr', { hasText: 'Kontodaten Strom' })).toContainText(/[-−]20,50/); await expect(page.locator('tbody tr', { hasText: /eva beispiel/i })).toHaveCount(1)
  await h.getByRole('button', { name: 'Stimmt, weglassen' }).click(); await expect(h).toHaveCount(0)
})

test('Auszahlung vom Kartenterminal: passt zur Kartenzahlung, wird abgeglichen und nicht doppelt gebucht', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto('/#/rechnungen?f=offen'); await expect(page.locator('tr.klick').first()).toBeVisible({ timeout: 120000 })
  await page.locator('tr.klick', { hasText: /RE-/ }).first().click(); await page.getByRole('button', { name: 'Zahlung erfassen' }).click()
  const d = page.getByRole('dialog', { name: 'Zahlung erfassen' }); await d.getByLabel('Betrag (€)').fill('43,21'); await d.getByLabel('Art').selectOption('karte'); await d.getByRole('button', { name: 'Speichern' }).click(); await expect(page.getByText('Zahlung erfasst').first()).toBeVisible()
  await zu(page); const t = await page.evaluate(() => { const x = new Date(); return [x.getFullYear(), x.getMonth() + 1, x.getDate()].map((n) => String(n).padStart(2, '0')) }), ymd = t.join('').slice(2)
  const mt = `:20:X\n:60F:C${ymd}EUR0,\n:61:${ymd}${ymd.slice(2)}C42,61NTRF\n:86:166?20SVWZ+PAYOUT 4711?32SUMUP PAYMENTS\n:62F:C${ymd}EUR42,61\n-\n`
  await feld(page).setInputFiles({ name: 'heute.sta', mimeType: 'application/octet-stream', buffer: Buffer.from(mt) })
  const z = page.locator('tbody tr', { hasText: 'PAYOUT 4711' }); await expect(z).toContainText('passt zu 1 Kartenzahlung, Gebühr 0,60'); await bild(page, 'bank-karte')
  await z.getByRole('button', { name: 'Abgleichen' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Passt' }).click(); await expect(z).toHaveCount(0)
  await page.getByLabel('Filter').selectOption('ignoriert'); await expect(z).toContainText('✔ Kartenterminal'); await expect(z).toContainText('Gebühr 0,60')
})
