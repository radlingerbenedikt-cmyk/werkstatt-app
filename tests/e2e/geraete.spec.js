// Läuft im Projekt „iphone“ mit der Safari-Technik: Auf iPhone und iPad benutzt jeder Browser diese.
import { test, expect } from '@playwright/test'

test('iPhone: Demo startet, Hauptseiten laufen, nichts ragt über den Rand', async ({ page }) => {
  const fehler = []
  page.on('pageerror', (e) => fehler.push(e.message))
  await page.goto('/')
  await expect(page.locator('.halle, .main h1').first()).toBeVisible({ timeout: 240000 })
  for (const s of ['/halle', '/stempeluhr', '/scannen', '/checkin', '/', '/kunden', '/auftraege', '/rechnungen', '/plan', '/reifenhotel', '/einstellungen', '/wareneingang', '/artikel', '/bank', '/hu', '/nachkalkulation', '/bestellungen', '/pakete', '/leitstand', '/termin']) {
    await page.evaluate((h) => { location.hash = h }, '#' + s)
    await expect(page.locator('.laden')).toHaveCount(0, { timeout: 60000 })
    await page.evaluate(() => document.querySelectorAll('.bereich-knopf[aria-expanded=false]').forEach((b) => b.click()))
    await page.waitForTimeout(300)
    expect.soft(await page.locator('.fehler').allTextContents(), s).toEqual([])
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), s).toBeLessThanOrEqual(0)
    // Listen dürfen am Handy nicht rechts abgeschnitten sein
    expect.soft(await page.locator('.table-wrap').evaluateAll((l) => l.filter((t) => t.scrollWidth > t.clientWidth + 4).map((t) => t.textContent.slice(0, 60))), s).toEqual([])
  }
  // PDF ansehen: eigener Baustein, der auf älteren iPhones am ehesten hakt
  await page.evaluate(() => { location.hash = '#/rechnungen' })
  await page.locator('tbody tr.klick').first().tap()   // Finger wie am iPhone
  await page.getByRole('button', { name: /PDF/ }).first().tap()
  await expect(page.locator('canvas.pdf-seite').first()).toBeVisible({ timeout: 60000 })
  expect(fehler).toEqual([])
})
