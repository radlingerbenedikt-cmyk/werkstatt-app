// Eigenes Handy als Kartenterminal: Betrag zeigen, Wechsel in die Karten-App übersteht ein Neuladen, erst die Bestätigung bucht
import { test, expect } from '@playwright/test'
test('Mit Karte kassieren: nichts ohne Bestätigung, nach dem Neuladen geht es weiter, dann bezahlt', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await page.goto('/#/rechnungen?f=offen'); await expect(page.locator('tr.klick').first()).toBeVisible({ timeout: 120000 })
  await page.locator('tr.klick', { hasText: /RE-/ }).first().click(); const knopf = page.getByRole('button', { name: 'Mit Karte kassieren' }), d = page.getByRole('dialog', { name: 'Mit Karte kassieren' })
  await knopf.click(); const betrag = await d.locator('strong').innerText(); expect(betrag).toMatch(/\d,\d\d/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await page.waitForTimeout(400); if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/karte.png` })
  await d.getByRole('button', { name: 'Nicht bezahlt' }).click(); await expect(d).toHaveCount(0); await expect(page.getByText('Noch keine Zahlung')).toBeVisible()
  await knopf.click(); await page.reload(); await expect(d).toBeVisible({ timeout: 120000 }); await expect(d.locator('strong')).toHaveText(betrag)
  await d.getByLabel('Belegnummer (freiwillig)').fill('T4711'); await d.getByRole('button', { name: 'Ist bezahlt' }).click()
  await expect(page.getByText(`${betrag} mit Karte bezahlt`)).toBeVisible(); await expect(page.getByText('Kartenbeleg T4711')).toBeVisible(); await expect(knopf).toHaveCount(0)
  await page.reload(); await expect(page.getByText('Kartenbeleg T4711')).toBeVisible({ timeout: 120000 }); await expect(d).toHaveCount(0)
})
