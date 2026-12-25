// Werkstatt-Speisekarte 1–200 übernehmen, Preise ändern, buchen
import { test, expect } from '@playwright/test'
const gehe = async (page, pfad) => { await page.evaluate((h) => { location.hash = h }, '#' + pfad); await expect(page.locator('.laden')).toHaveCount(0) }

test('Karte 1–200: übernehmen, Preise eintragen, prozentual ändern, buchen, drucken', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  const schmal = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  const d = page.getByRole('dialog'), suche = page.getByLabel('Auf der Karte suchen'), zeile = (t) => page.locator('tbody tr.klick', { hasText: t })
  await gehe(page, '/pakete')
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(d.locator('.umzug-liste')).toContainText('2 → 76 Klimaservice'); await schmal()
  await d.getByRole('button', { name: 'Übernehmen' }).click(); await expect(d).toHaveCount(0)
  await expect(page.getByText(/Bei 16\d Arbeiten fehlt noch der Preis/)).toBeVisible(); await schmal()
  await suche.fill('76'); await expect(zeile('Klimaservice')).toContainText('99,00')          // alter Preis bleibt
  await suche.fill('Radschraube'); await expect(zeile('Radschraube fest')).toContainText('202')
  // Preise inkl. MwSt.
  await page.getByRole('button', { name: 'Preise eintragen' }).click()
  await d.getByLabel('Preis 1 Fehlerspeicher auslesen').fill('29,90'); await d.getByLabel('Preis 21 Bremse vorne komplett').fill('399')
  await d.getByLabel('Preis 3 Sicherheits-Check').fill('abc'); await d.getByRole('button', { name: '3 speichern' }).click()
  await expect(page.locator('.toast.err')).toContainText('Nr. 3 Sicherheits-Check: „abc“ ist keine Zahl'); await d.getByLabel('Preis 3 Sicherheits-Check').fill('')
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/preise.png` })
  await schmal(); await d.getByRole('button', { name: '2 speichern' }).click()
  await page.getByRole('button', { name: 'Festpreis nehmen' }).click(); await expect(d).toHaveCount(0)
  await suche.fill('21'); await expect(zeile('Bremse vorne komplett')).toContainText('399,00')
  if (process.env.BILD) { await suche.fill(''); await page.screenshot({ path: `${process.env.BILD}/karte.png` }) }
  // Alle um 10 %, auf ganze Euro
  await page.getByRole('button', { name: 'Preise ändern' }).click()
  await d.getByLabel('Arbeit suchen').fill('Fehlerspeicher'); await d.getByText('Alle Preise um Prozent ändern').click()
  await d.getByLabel('Prozent').fill('10'); await d.getByRole('button', { name: /anwenden$/ }).click()
  await expect(d.getByLabel('Preis 1 Fehlerspeicher auslesen')).toHaveValue('33,00')
  await d.getByRole('button', { name: '1 speichern' }).click(); await expect(d).toHaveCount(0)
  // Buchen: mit Preis und ohne
  await gehe(page, '/scannen'); await expect(page.getByRole('heading', { name: /^1–10 Vorspeisen/ })).toBeVisible(); await schmal()
  await page.locator('.scan-autos button', { hasText: 'RO-MM 123' }).click()
  const feld = page.getByLabel('Nummer oder Code')
  await feld.fill('1'); await feld.press('Enter'); await expect(page.locator('.scan-meldung')).toContainText('Fehlerspeicher auslesen')
  await feld.fill('167'); await feld.press('Enter'); await expect(page.locator('.scan-meldung')).toContainText('Ölleck suchen')
  await gehe(page, '/pakete'); await page.getByRole('button', { name: 'Drucken', exact: true }).click()
  await d.getByLabel(/Karte für Kunden/).check(); await d.getByRole('button', { name: 'PDF erstellen' }).click()
  await expect(page.locator('canvas').first()).toBeVisible()
})
