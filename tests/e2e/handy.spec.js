// Kundenakte und Rechnung am Handy: kurz, nichts fehlt, am PC alles sichtbar
import { test, expect } from '@playwright/test'

test('Handy: Kundenakte in Reitern, feste Rechnungspositionen in zwei Zeilen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const titel = { Akte: ['Kontakt', 'Fahrzeuge', 'Aufträge', 'Rechnungen'], Technik: ['Technische Fahrzeugakte', 'Wartungsintervalle', 'Technisches Archiv'], Nachrichten: ['Kundenportal', 'Datenschutz', 'Erinnerungen & Nachrichten'] }
  const karte = (n) => page.locator('.page .card h2').filter({ hasText: new RegExp(`^${n}$`) })
  await page.evaluate(() => { location.hash = '#/kunden' })
  await page.locator('tbody tr').nth(2).click()
  for (const n of Object.values(titel).flat()) await expect(karte(n)).toBeVisible()          // PC: alles auf einmal
  await page.setViewportSize({ width: 390, height: 844 })
  const reiter = page.getByRole('group', { name: 'Bereich' })
  for (const [r, namen] of Object.entries(titel)) {
    await reiter.getByRole('button', { name: r }).click()
    for (const [r2, l] of Object.entries(titel)) for (const n of l) await expect(karte(n)).toBeVisible({ visible: r2 === r })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect(namen.length).toBeGreaterThan(0)
  }
  await page.evaluate(() => { location.hash = '#/rechnungen' })
  await page.locator('tbody tr', { hasText: 'RE-' }).first().click()
  const zeilen = page.locator('.positionen-liste.fest tbody tr')
  await expect(zeilen.first()).toBeVisible()
  for (const breite of [390, 360]) {
    await page.setViewportSize({ width: breite, height: 844 })
    const m = await zeilen.evaluateAll((l) => l.map((z) => ({ hoehe: z.offsetHeight - z.querySelector('.f-bezeichnung').offsetHeight, raus: [...z.children].some((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'none') })))
    for (const z of m) { expect(z.hoehe).toBeLessThan(70); expect(z.raus).toBe(false) }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(breite)
  }
})
