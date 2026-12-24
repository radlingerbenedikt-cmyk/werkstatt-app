// Ölzettel mit QR-Code: Vorschau, lesbarer Code, Druckseite in Rollengröße, Termin gemerkt, Aufkleber beim nächsten Besuch scannen.
import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library'
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Etikett: Ölzettel drucken und Aufkleber wieder scannen', async ({ page }) => {
  await page.addInitScript(() => { window.gedruckt = 0; window.print = () => { window.gedruckt++ } })
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  await zu(page, '#/kunden')
  await page.locator('.karten tr.klick').first().click()
  await page.getByRole('button', { name: 'Historie' }).first().click()
  const kz = (await page.getByRole('heading', { name: /^Historie / }).textContent()).replace('Historie ', '').trim()
  await page.getByRole('button', { name: 'Etikett drucken' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Ölwechsel' }).click()
  await d.getByLabel('km-Stand').fill('930000'); await d.getByLabel('Öl', { exact: true }).fill('5W-30')
  await d.getByLabel('Nächstes Mal in km').fill('viel')
  await expect(d.getByText('Der Abstand in km ist keine Zahl.')).toBeVisible(); await expect(d.getByRole('button', { name: 'Drucken' })).toBeDisabled()
  await d.getByLabel('Nächstes Mal in km').fill('15000'); await d.getByLabel('Nächstes Mal in Monaten').fill('12')
  await d.getByLabel('Anzahl').fill('2')
  const img = d.locator('.etikett-vorschau img'); await expect(img).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // Der Code auf dem fertigen Zettel, nicht der Text im Programm
  const { b, h, grau } = await img.evaluate((i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0)
    const p = x.getImageData(0, 0, c.width, c.height).data, g = []; for (let k = 0; k < p.length; k += 4) g.push(p[k]); return { b: c.width, h: c.height, grau: g } })
  const code = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(Uint8ClampedArray.from(grau), b, h)))).getText()
  expect(code).toMatch(/^F-[0-9A-F]{12}$/)
  await d.getByRole('button', { name: 'Drucken' }).click()
  await expect.poll(() => page.evaluate(() => window.gedruckt)).toBe(1)
  const seiten = (await PDFDocument.load(await page.pdf({ preferCSSPageSize: true }))).getPages()
  expect(seiten).toHaveLength(2)
  for (const s of seiten) { expect(Math.abs(s.getWidth() / 72 * 25.4 - 62)).toBeLessThan(.5); expect(Math.abs(s.getHeight() / 72 * 25.4 - 29)).toBeLessThan(.5) }
  // Zweimal drucken trägt den Termin nur einmal ein
  await expect(d.getByLabel('Nächsten Termin am Auto merken')).not.toBeChecked()
  await d.getByText('Schließen', { exact: true }).click()
  await expect(page.locator('.wartung-liste')).toContainText('Ölwechsel'); await expect(page.locator('.wartung-liste')).toContainText('945.000 km')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('.druck-seiten')).toHaveCount(0)
  // Nächster Besuch: Handscanner tippt den Code ins Suchfeld
  await zu(page, '#/checkin')
  await page.getByLabel('Kennzeichen oder Name').fill(code)
  await expect(page.locator('.kz').first()).toHaveText(kz)
})
