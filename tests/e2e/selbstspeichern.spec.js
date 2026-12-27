// Felder, die beim Verlassen speichern: Funkloch ist sichtbar, Zurück-Taste verliert nichts, gleichzeitige Änderung fragt nach
import { test, expect } from '@playwright/test'

const start = async (page) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/auftraege' })
}
const netz = (page, an) => page.evaluate((x) => { window.__werkstattOffline = !x }, an)

test('Selbst speichern: Funkloch bleibt sichtbar, Nochmal speichern, Zurück verliert nichts', async ({ page }) => {
  await start(page); await page.locator('tr.klick').first().click()
  const notiz = page.getByLabel('Interne Notiz (nicht auf Rechnung)'), rot = page.locator('.nicht-gespeichert')
  await expect(notiz).toBeVisible(); const hier = await page.evaluate(() => location.hash)
  const neu = async () => { await page.evaluate(() => { location.hash = '#/kunden' }); await expect(notiz).toHaveCount(0); await page.evaluate((h) => { location.hash = h }, hier); await expect(notiz).toBeVisible() }

  await notiz.fill('Teil bestellt'); await notiz.blur(); await page.waitForTimeout(600); await expect(rot).toHaveCount(0); await neu(); await expect(notiz).toHaveValue('Teil bestellt')

  await netz(page, false); await notiz.fill('Teil kommt morgen'); await notiz.blur()
  await expect(rot).toContainText('Noch nicht gespeichert'); await expect(notiz).toHaveValue('Teil kommt morgen'); await expect(notiz).toHaveAttribute('aria-invalid', 'true')
  await page.setViewportSize({ width: 360, height: 740 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await page.setViewportSize({ width: 1280, height: 800 })
  const frage = page.waitForEvent('dialog'); const laden = page.reload({ timeout: 4000 }).catch(() => {}); const d = await frage; expect(d.type()).toBe('beforeunload'); await d.dismiss(); await laden
  await netz(page, true); await rot.getByRole('button', { name: 'Nochmal speichern' }).click(); await expect(rot).toHaveCount(0); await neu(); await expect(notiz).toHaveValue('Teil kommt morgen')

  // Mitten im Tippen zurück
  await notiz.fill('Teil ist da'); await page.goBack(); await expect(notiz).toHaveCount(0)
  await page.waitForTimeout(600); await page.evaluate((h) => { location.hash = h }, hier); await expect(notiz).toHaveValue('Teil ist da')

  // Vertippter km-Stand: rot, bis er stimmt oder zurückgestellt ist
  const km = page.getByLabel('km-Stand', { exact: true }).first()
  if (await km.isEnabled()) { const vorher = await km.inputValue(); await km.fill('12x'); await km.blur(); await expect(rot).toBeVisible(); await km.fill(vorher); await km.blur(); await expect(rot).toHaveCount(0) }
})

test('Selbst speichern: Ein Preis, der nicht gespeichert wurde, bleibt nicht stehen', async ({ page }) => {
  await start(page); await page.locator('tr.klick', { hasText: /in Arbeit|Angenommen/i }).first().click()
  await page.getByRole('button', { name: '+ Freie Position' }).click()
  const preis = page.getByLabel('Einzelpreis', { exact: true }).first(); await expect(preis).toBeVisible(); const vorher = await preis.inputValue()
  await netz(page, false); await preis.fill('777'); await preis.blur(); await expect(preis).toHaveValue(vorher)
  await netz(page, true); await preis.fill('777'); await preis.blur(); await expect(preis).toHaveValue('777,00')
  const name = page.getByLabel('Bezeichnung', { exact: true }).first(), alt = await name.inputValue()
  await name.fill('  '); await name.blur(); await expect(name).toHaveValue(alt)   // ohne Namen geht nicht
})

test('Funkloch beim Nachladen: Der Auftrag bleibt stehen, dazu die Meldung', async ({ page }) => {
  await start(page); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  const preis = page.getByLabel('Einzelpreis', { exact: true }).first(); await expect(preis).toBeVisible()
  await page.getByRole('button', { name: '+ Freie Position' }).click(); await netz(page, false)   // gespeichert, aber das Nachladen läuft ins Leere
  await page.waitForTimeout(2500); await expect(preis).toBeVisible(); await expect(page.getByRole('heading', { level: 1 })).toContainText('AU-')
  await netz(page, true); const nochmal = page.getByRole('button', { name: 'Erneut versuchen' }); if (await nochmal.count()) await nochmal.first().click()
  await expect(page.locator('.main .fehler')).toHaveCount(0); await expect(preis).toBeVisible()
})
