// Angefangene Einstellungen: Seite wechseln verliert nichts, gespeichert wird nur auf Knopfdruck
import { test, expect } from '@playwright/test'

test('Einstellungen: Angefangenes bleibt beim Seitenwechsel, Verwerfen und Speichern räumen auf', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const zu = (h) => page.evaluate((x) => { location.hash = x }, h), hinweis = page.locator('.ungespeichert'), inhaber = page.getByLabel('Inhaber', { exact: true })
  await zu('#/einstellungen'); const vorher = await inhaber.inputValue(); await expect(hinweis).toHaveCount(0)
  await inhaber.fill('Erika Muster'); await expect(hinweis).toContainText('Eine Änderung ist noch nicht gespeichert')
  await inhaber.press('Escape'); await page.keyboard.press('7'); await expect(page).toHaveURL(/#\/kunden$/)   // die Ziffer führt weg …
  await zu('#/einstellungen'); await expect(inhaber).toHaveValue('Erika Muster'); await expect(hinweis).toBeVisible()   // … und nichts ist verloren

  // Neu laden: der Browser fragt nach
  const frage = page.waitForEvent('dialog'); const laden = page.reload({ timeout: 4000 }).catch(() => {}); const d = await frage
  expect(d.type()).toBe('beforeunload'); await d.dismiss(); await laden
  await expect(inhaber).toHaveValue('Erika Muster')

  await page.setViewportSize({ width: 360, height: 740 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await page.setViewportSize({ width: 1280, height: 800 })
  await hinweis.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click()
  await expect(inhaber).toHaveValue(vorher); await expect(hinweis).toHaveCount(0)

  await inhaber.fill('Max Muster'); await page.getByRole('navigation', { name: 'Bereiche der Einstellungen' }).getByRole('button', { name: 'Preise und Steuern' }).click(); await page.getByLabel('Stundensatz netto (€)').fill('95,50'); await expect(hinweis).toContainText('2 Änderungen')
  await hinweis.getByRole('button', { name: 'Jetzt speichern' }).click(); await expect(page.locator('.toast.ok')).toContainText('Firmendaten gespeichert'); await expect(hinweis).toHaveCount(0)
  await zu('#/kunden'); await expect(page).toHaveURL(/kunden/); await zu('#/einstellungen'); await expect(inhaber).toHaveValue('Max Muster'); await expect(hinweis).toHaveCount(0)
})

test('DATEV und Online-Buchung: Vertipptes löscht nichts, Angefangenes bleibt', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const zu = (h) => page.evaluate((x) => { location.hash = x }, h), hinweis = page.locator('.ungespeichert'), speichern = hinweis.getByRole('button', { name: 'Jetzt speichern' })
  const ok = page.locator('.toast.ok')

  const berater = page.getByLabel('Beraternummer', { exact: true })
  await zu('#/steuerberater'); await berater.fill('29098'); await speichern.click(); await expect(ok).toContainText('DATEV-Einstellungen gespeichert'); await expect(hinweis).toHaveCount(0)
  await berater.fill('29O98'); await speichern.click(); await expect(page.getByText(/Beraternummer: Bitte eine ganze Zahl/)).toBeVisible(); await expect(hinweis).toBeVisible()
  await zu('#/kunden'); await expect(page).toHaveURL(/kunden/); await zu('#/steuerberater'); await expect(berater).toHaveValue('29O98')
  await hinweis.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click(); await expect(berater).toHaveValue('29098')   // die gespeicherte Nummer ist noch da

  const tage = page.getByLabel('Wie weit im Voraus (Tage)')
  await zu('#/plan?r=einstellungen'); await tage.fill(''); await speichern.click(); await expect(page.getByText('Bitte Vorlauf und Tage im Voraus eintragen')).toBeVisible()
  await tage.fill('45'); await zu('#/kunden'); await expect(page).toHaveURL(/kunden/); await zu('#/plan?r=einstellungen'); await expect(tage).toHaveValue('45')
  await speichern.click(); await expect(hinweis).toHaveCount(0)
  await zu('#/kunden'); await expect(page).toHaveURL(/kunden/); await zu('#/plan?r=einstellungen'); await expect(tage).toHaveValue('45'); await expect(hinweis).toHaveCount(0)
})
