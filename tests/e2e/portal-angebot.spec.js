// Angebot ins Kundenportal stellen, als Kunde lesen, bestätigen; Portal aufklappbar und von selbst aktuell
import { test, expect } from '@playwright/test'
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png`, fullPage: true }) }
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Angebot im Kundenportal: erst nach Freigabe sichtbar, PDF, bestätigen, dann erst der Auftrag', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '#/auftraege?neu=1&angebot=1')
  const dlg = page.getByRole('dialog', { name: 'Neues Angebot' }), name = `Portal${Date.now() % 1e6}`
  await dlg.getByRole('button', { name: '+ Neuer Kunde' }).click()
  const kd = page.getByRole('dialog', { name: 'Neuer Kunde' }); await kd.getByLabel('Nachname').fill(name); await kd.getByRole('button', { name: 'Speichern' }).click()
  const fz = page.getByRole('dialog', { name: 'Neues Fahrzeug' }); await fz.getByLabel('Kennzeichen').fill('RO-PO 55'); await fz.getByLabel('Marke').fill('VW'); await fz.getByRole('button', { name: 'Speichern' }).click()
  await dlg.getByLabel('Kundenwunsch / Auftrag').fill('Kupplung rutscht'); await dlg.getByRole('button', { name: /anlegen|Speichern|Weiter/ }).last().click()
  const h1 = page.getByRole('heading', { level: 1 }); await expect(h1).toContainText('Angebot AN-'); const auftrag = await page.evaluate(() => location.hash)
  const liste = page.locator('#positionen'); await liste.getByRole('button', { name: '+ Freie Position' }).click()
  await expect(liste.getByLabel('Bezeichnung')).toBeFocused(); await page.keyboard.type('Kupplung erneuern'); const preis = liste.getByLabel('Einzelpreis'); await preis.click(); await page.keyboard.type('100'); await page.keyboard.press('Tab')

  // Vorher sieht der Kunde weder Angebot noch Auftrag
  await page.getByRole('group', { name: 'Ausgewählt' }).getByRole('button', { name: 'Kundenportal' }).click()
  const link = (await page.locator('.portal-link').innerText()).replace(/^.*#/, '#'); await page.getByRole('button', { name: 'Ansehen, wie der Kunde' }).click()
  await expect(page.getByRole('heading', { name: `Hallo ${name}` })).toBeVisible(); await expect(page.getByText('Ihr Angebot', { exact: true })).toHaveCount(0); await expect(page.getByText('In der Werkstatt')).toHaveCount(0)

  await gehe(page, auftrag); await page.getByRole('button', { name: 'Ins Kundenportal stellen' }).click()
  const fenster = page.getByRole('dialog', { name: 'Angebot im Kundenportal' }); await expect(fenster).toContainText('bestätigen'); await bild(page, 'angebot-link'); await fenster.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.locator('#angebot')).toContainText('119,00 €'); await bild(page, 'angebot-werkstatt')
  // Nachträglich geändert: Der Kunde sieht den alten Stand, die Werkstatt den Hinweis
  await preis.click(); await page.keyboard.type('200'); await page.keyboard.press('Tab'); await expect(page.locator('#angebot')).toContainText('noch den alten Stand über 119,00')
  await page.getByRole('button', { name: 'Neu ins Kundenportal stellen' }).click(); await fenster.getByRole('button', { name: 'Ansehen, wie der Kunde' }).click()
  await page.setViewportSize({ width: 360, height: 780 })
  const karte = page.locator('.portal-angebot'); await expect(karte).toHaveCount(1); await expect(karte).toContainText('238,00 €'); await expect(karte).toContainText('Kupplung erneuern')
  expect(await page.evaluate(() => location.hash)).toBe(link); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild(page, 'portal-angebot')
  await karte.getByRole('button', { name: 'Als PDF ansehen' }).click(); await expect(page.getByText(/^Angebot AN-/).first()).toBeVisible(); await page.keyboard.press('Escape')
  await karte.getByRole('button', { name: 'Angebot bestätigen' }).click(); await expect(page.getByText('Bitte Ihren Namen eingeben').first()).toBeVisible()
  await karte.getByLabel('Ihr Name').fill('Karl Kunde'); await karte.getByRole('button', { name: 'Angebot bestätigen' }).click(); await expect(karte).toContainText('238,00 € verbindlich beauftragen'); await bild(page, 'portal-bestaetigen')
  await karte.getByRole('button', { name: 'Ja, kostenpflichtig beauftragen' }).click()
  await expect(page.getByRole('heading', { name: 'In der Werkstatt' })).toBeVisible()
  const frueher = page.locator('details', { has: page.getByRole('heading', { name: 'Frühere Angebote' }) }); await expect(frueher).not.toHaveAttribute('open', ''); await frueher.locator('summary').click(); await expect(frueher).toContainText('Bestätigt'); await bild(page, 'portal-danach')

  await page.setViewportSize({ width: 1440, height: 1000 }); await gehe(page, auftrag); await expect(h1).toContainText('Auftrag AU-'); await expect(page.locator('#angebot')).toContainText('Vom Kunden im Portal bestätigt')
  await expect(page.locator('#positionen').getByLabel('Bezeichnung')).toHaveCount(1)      // keine doppelte Position
  expect(fehler).toEqual([])
})

test('Portal: aufklappbar, bleibt beim Auffrischen offen, Getipptes bleibt stehen', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }); await gehe(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /RO-MM 123/ }).first().click()
  await page.getByRole('group', { name: 'Ausgewählt' }).getByRole('button', { name: 'Kundenportal' }).click(); await page.getByRole('button', { name: 'Ansehen, wie der Kunde' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  const autos = page.locator('details', { has: page.getByRole('heading', { name: 'Meine Fahrzeuge' }) }); await expect(autos.locator('article').first()).toBeHidden(); await bild(page, 'portal-zu')
  await autos.locator('summary').click(); await expect(autos.locator('article').first()).toBeVisible()
  await page.getByLabel('Ihre Nachricht').fill('Halb getippt')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(1500)
  await expect(autos).toHaveAttribute('open', ''); await expect(page.getByLabel('Ihre Nachricht')).toHaveValue('Halb getippt'); await expect(page.getByText(/aktualisiert sich von selbst/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aktualisieren' })).toHaveCount(0)
  const zu = page.locator('.portal-klapp:not([open]) > summary'); while (await zu.count()) await zu.first().click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); await bild(page, 'portal-offen')
})
