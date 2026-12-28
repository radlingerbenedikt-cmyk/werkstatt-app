// Etappe 1: Teile-Ampel, Schlüssel, Endkontrolle, Tagesabschluss und Terminerinnerung in der Demo.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => (process.env.BILD ? page.screenshot({ path: `${process.env.BILD}/e1-${n}.png`, fullPage: true }) : null)

test('Endkontrolle, Schlüsselfach, Erinnerung und Tagesabschluss am schmalen Handy', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await page.setViewportSize({ width: 360, height: 780 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const pruefe = async (n) => { await page.waitForTimeout(500)   // Einblenden abwarten
    expect(await page.evaluate(() => document.documentElement.scrollWidth), n).toBeLessThanOrEqual(360); await bild(page, n)
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => `${n} ${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([])
  }
  await gehe(page, '#/tagesabschluss'); await expect(page.getByText('Vor Feierabend')).toBeVisible(); await pruefe('tag')
  await gehe(page, '#/plan?r=erinnern'); await expect(page.getByRole('heading', { name: 'An den Termin erinnern' })).toBeVisible(); await pruefe('erinnern')
  await gehe(page, '#/halle'); const karte = page.getByRole('button', { name: /RO-MM 123/ }).first(); await karte.click()
  await page.getByRole('button', { name: '✔ Fertig' }).click(); const d = page.getByRole('dialog', { name: 'Endkontrolle' }); await expect(d.getByRole('button', { name: 'Noch 4 offen' })).toBeDisabled()
  await d.getByRole('button', { name: '✓ Geprüft' }).first().click(); await pruefe('kontrolle')
  await d.getByRole('button', { name: 'Alles Offene entfällt' }).click(); await d.getByRole('button', { name: 'Auto ist fertig' }).click(); await expect(d).toHaveCount(0)
  await gehe(page, '#/einstellungen?b=werkstatt'); await page.locator('summary, button').filter({ hasText: 'Werkstatt einrichten' }).first().click().catch(() => {}); await expect(page.getByLabel('Ein Punkt je Zeile')).toBeVisible(); await pruefe('einstellung')
  expect(fehler).toEqual([])
})
