// Etiketten: Gestaltung, A4-Bogen ab dem freien Feld, eigene Vorlage speichern, wiederfinden und löschen.
import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'

test('Etiketten: Bogen und eigene Vorlagen', async ({ page }) => {
  await page.addInitScript(() => { window.gedruckt = 0; window.print = () => { window.gedruckt++ } })
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  await page.evaluate(() => { location.hash = '#/kunden' })
  await page.locator('.karten tr.klick').first().click(); await page.getByRole('button', { name: 'Historie' }).first().click()
  const oeffnen = () => page.getByRole('button', { name: 'Etikett drucken' }).click()
  await oeffnen()
  const d = page.getByRole('dialog').first(), img = d.locator('.etikett-vorschau img')
  await d.getByLabel('km-Stand').fill('930000'); await d.getByLabel('Nächstes Mal in Monaten').fill('12')
  for (const stil of ['Großer Termin', 'Kurz', 'Klassisch', 'Schwarzer Kopf']) {
    const vorher = await img.getAttribute('src'); await d.getByRole('button', { name: stil, exact: true }).click()
    await expect.poll(() => img.getAttribute('src')).not.toBe(vorher)
    if (process.env.BILDER) await img.screenshot({ path: `${process.env.BILDER}/${stil}.png` })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  // Bogen: Feld 23 und 24, dann beginnt ein neues Blatt
  await d.getByLabel('Etikettengröße').selectOption('a4-24')
  await d.getByLabel('Erstes freies Feld').fill('25'); await expect(d.getByText('Erstes freies Feld: 1 bis 24')).toBeVisible()
  await d.getByLabel('Erstes freies Feld').fill('23'); await d.getByLabel('Anzahl').fill('3'); await expect(img).toBeVisible()
  await d.getByRole('button', { name: 'Drucken' }).click(); await expect.poll(() => page.evaluate(() => window.gedruckt)).toBe(1)
  const seiten = (await PDFDocument.load(await page.pdf({ preferCSSPageSize: true }))).getPages()
  expect(seiten).toHaveLength(2); for (const s of seiten) expect(Math.abs(s.getHeight() / 72 * 25.4 - 297)).toBeLessThan(.5)
  if (process.env.BILDER) { const [a] = await page.evaluate(() => [...document.querySelectorAll('.druck-seiten img')].map((i) => i.src)); (await import('node:fs')).writeFileSync(`${process.env.BILDER}/bogen.png`, Buffer.from(a.split(',')[1], 'base64')) }

  // Eigene Vorlage
  await d.getByRole('button', { name: 'Text und Vorlagen' }).click()
  await d.getByRole('button', { name: 'Kundeneigenes Teil' }).click(); await expect(d.getByLabel('Text', { exact: true })).toHaveValue(/\{Kennzeichen\}/)
  await expect(img).toBeVisible()
  if (process.env.BILDER) await d.screenshot({ path: `${process.env.BILDER}/dialog.png` })
  await d.getByLabel('Text', { exact: true }).fill('# Winterräder\n{Kenzeichen}'); await expect(d.getByText(/\{Kenzeichen\} gibt es nicht/)).toBeVisible()
  await d.getByLabel('Text', { exact: true }).fill('# Winterräder'); await d.getByRole('button', { name: '+ Kennzeichen' }).click()
  await d.getByLabel('Etikettengröße').selectOption('89x36')
  await d.getByRole('button', { name: 'Als Vorlage speichern' }).click()
  const frage = page.getByRole('dialog', { name: 'Vorlage speichern' }); await frage.getByLabel('Name').fill('Radlager'); await frage.getByRole('button', { name: 'Speichern' }).click()
  await expect(d.getByRole('button', { name: '★ Radlager' })).toHaveAttribute('aria-pressed', 'true')
  await d.getByText('Schließen', { exact: true }).click()

  // Nach dem Neustart der App noch da, mit Text und Größe; der Bogen geht bei Feld 2 weiter
  await page.reload(); await oeffnen(); await d.getByRole('button', { name: 'Text und Vorlagen' }).click()
  await d.getByLabel('Etikettengröße').selectOption('a4-24'); await expect(d.getByLabel('Erstes freies Feld')).toHaveValue('2')
  await d.getByRole('button', { name: '★ Radlager' }).click()
  await expect(d.getByLabel('Text', { exact: true })).toHaveValue('# Winterräder\n{Kennzeichen}'); await expect(d.getByLabel('Etikettengröße')).toHaveValue('89x36')
  await d.getByRole('button', { name: 'Vorlage löschen' }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Löschen', exact: true }).click()
  await expect(d.getByRole('button', { name: '★ Radlager' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  // Ohne Auto, aus dem Lager
  await d.getByText('Schließen', { exact: true }).click(); await page.evaluate(() => { location.hash = '#/artikel' })
  await page.getByRole('button', { name: 'Etiketten', exact: true }).click(); await d.getByRole('button', { name: 'Regal / Kiste' }).click(); await expect(img).toBeVisible()
})
