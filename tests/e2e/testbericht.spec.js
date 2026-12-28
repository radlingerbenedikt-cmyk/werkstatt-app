// Befunde aus dem Testbericht vom 28.12.2026, soweit sie die Demo zeigt
import { test, expect } from '@playwright/test'
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Handy: Wareneingang verdeckt im Auftrag kein Feld; Anleitung zum Zurückspielen; Datenschutzhinweis zum Fahrzeugschein', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '#/auftraege'); await page.locator('tbody tr').first().click(); await expect(page).toHaveURL(/auftraege\/[0-9a-f-]{36}/)
  const k = page.locator('.we-lasche'); await expect(k).toBeVisible(); expect(await k.evaluate((e) => getComputedStyle(e).position)).toBe('static')
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/lasche.png` })
  await gehe(page, '#/einstellungen?b=sicherung'); const d = page.locator('.ernstfall'); await expect(d).toBeVisible()
  await d.locator('summary').click(); await expect(d).toContainText('npm run sicherung-ueben')
  await page.evaluate(() => { window.print = () => { window.gedruckt = document.querySelector('.druck-blatt').textContent } }); await d.getByRole('button', { name: 'Anleitung drucken' }).click()
  expect(await page.evaluate(() => window.gedruckt)).toContain('Im Ernstfall'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await gehe(page, '#/datenschutz-hinweis'); await expect(page.getByText('Fotos vom Fahrzeugschein erhält er nicht')).toBeVisible()
})
