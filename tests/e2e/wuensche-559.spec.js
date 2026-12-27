// Wünsche vom 27.12.: Angebot sichern, Zahlen überschreiben, Neukunde im Auftrag, Speisekarte in der Freigabe
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const gehe = (page, h) => page.evaluate((x) => { location.hash = '#' + x }, h)

test('Neues Angebot: Neukunde und Auto gleich anlegen, beim Schließen sichern, Zahlen überschreiben', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await start(page); await gehe(page, '/auftraege?neu=1&angebot=1')
  const dlg = page.getByRole('dialog', { name: 'Neues Angebot' }), name = `Neumann${Date.now() % 1e6}`
  await dlg.getByRole('button', { name: '+ Neuer Kunde' }).click()
  const kd = page.getByRole('dialog', { name: 'Neuer Kunde' }); await kd.getByLabel('Nachname').fill(name); await kd.getByRole('button', { name: 'Speichern' }).click()
  const fz = page.getByRole('dialog', { name: 'Neues Fahrzeug' }); await fz.getByLabel('Kennzeichen').fill('ro-zz 77'); await fz.getByLabel('Marke').fill('VW'); await fz.getByRole('button', { name: 'Speichern' }).click()
  await expect(dlg.getByLabel('Fahrzeug', { exact: true })).toContainText('RO-ZZ 77'); await expect(dlg.getByLabel('Fahrzeug', { exact: true })).not.toHaveValue('')
  await dlg.getByLabel('Kundenwunsch / Auftrag').fill('Kupplung rutscht')
  // Schließen fragt, statt den Vorgang wegzuwerfen; „Weiter bearbeiten“ lässt alles stehen
  await dlg.getByRole('button', { name: 'Schließen' }).click(); const frage = page.getByRole('dialog', { name: 'Angebot noch nicht gespeichert' })
  await frage.getByRole('button', { name: 'Weiter bearbeiten' }).click(); await expect(dlg.getByLabel('Kundenwunsch / Auftrag')).toHaveValue('Kupplung rutscht')
  await dlg.getByRole('button', { name: 'Abbrechen' }).click(); await frage.getByRole('button', { name: 'Speichern' }).click()
  const h1 = page.getByRole('heading', { level: 1 }); await expect(h1).toContainText('Angebot AN-'); const nr = (await h1.textContent()).replace('Angebot AN-', '')
  // Neue Position: Name steht markiert da, Zahl wird beim Tippen ersetzt
  const liste = page.locator('#positionen'); await liste.getByRole('button', { name: '+ Freie Position' }).click()
  await expect(liste.getByLabel('Bezeichnung')).toBeFocused(); await page.keyboard.type('Kupplung'); await expect(liste.getByLabel('Bezeichnung')).toHaveValue('Kupplung')
  const preis = liste.getByLabel('Einzelpreis'); await preis.click(); await page.keyboard.type('350'); await expect(preis).toHaveValue('350'); await page.keyboard.press('Tab'); await expect(preis).toHaveValue('350,00')
  await preis.click(); await preis.click({ position: { x: 5, y: 8 } }); expect(await preis.evaluate((e) => e.selectionStart === e.selectionEnd)).toBe(true)
  // Eine Nummer für den ganzen Vorgang, auffindbar über die Angebotsnummer
  await page.getByRole('button', { name: '← zurück' }).click(); await page.getByLabel('Vorgänge suchen').fill(`AN-${nr}`)
  await expect(page.locator('tbody tr.klick')).toHaveCount(1); await expect(page.locator('tbody tr.klick')).toContainText(name)
  expect(fehler).toEqual([])
})

test('Freigabe: Arbeiten aus der Speisekarte mit Preis, mehrere zählen zusammen', async ({ page }) => {
  await start(page); await gehe(page, '/auftraege'); await page.locator('tr.klick', { hasText: /in Arbeit/i }).first().click()
  await page.getByRole('button', { name: '+ Freigabe anfragen' }).click(); const d = page.getByRole('dialog'), preis = d.getByLabel('Preis netto (€)')
  const nehmen = async () => { await d.getByLabel('Aus der Speisekarte').click(); await d.getByRole('option').filter({ hasText: 'brutto' }).first().click() }
  await nehmen(); await expect(d.getByLabel('Was ist zu tun?')).not.toHaveValue(''); const eins = parseFloat((await preis.inputValue()).replace(',', '.')); expect(eins).toBeGreaterThan(0)
  await nehmen(); expect(parseFloat((await preis.inputValue()).replace(',', '.'))).toBeCloseTo(eins * 2, 1)
  await preis.fill('99'); await nehmen(); await expect(preis).toHaveValue('99')
})
