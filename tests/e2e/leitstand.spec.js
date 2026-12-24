// Leitstand: Tagesgeschäft zuerst, Auswertungen zugeklappt, lange Listen auf Knopfdruck ganz
import { test, expect } from '@playwright/test'

test('Leitstand: kurz, alles erreichbar, Listen lassen sich ganz zeigen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/leitstand' })
  const karten = page.locator('.leitstand-auftraege .halle-karte'), offen = page.locator('.leitstand-stats .halle-karte', { hasText: 'Offen' }).first().locator('strong')
  await expect(karten).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(6000)
  await page.getByRole('button', { name: /^Alle \d+ Aufträge zeigen$/ }).click()
  expect(await karten.count()).toBeGreaterThanOrEqual(Number(await offen.innerText()))
  for (const [klappe, inhalt] of [['Hinweise nach Bereichen', 'Workflow-Cockpit'], ['Leistung und Szenarien', 'Workshop Performance Pro'], ['Assistenz', 'Assistenz Pro · lokal'], ['Wochenkapazität', 'Unternehmer-Cockpit']]) {
    const h = page.getByRole('heading', { name: inhalt, exact: true })
    await expect(h).toBeHidden()
    await page.locator('.leitstand-klappe > summary', { hasText: klappe }).click()
    await expect(h).toBeVisible()
  }
  await page.getByRole('button', { name: /^Alle \d+ Hinweise zeigen$/ }).last().click()
  expect(await page.locator('.leitstand article').count()).toBeGreaterThan(8)
})
