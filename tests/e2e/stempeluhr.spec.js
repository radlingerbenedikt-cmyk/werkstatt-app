// Die Karte „Arbeitszeit“ hatte dieselbe Kennung wie „Freigaben“ daneben: Bei jedem Takt der Uhr kam eine weitere Karte dazu
import { test, expect } from '@playwright/test'
for (const [ort, seite] of [['Halle', 'halle'], ['Auftrag', 'auftraege']]) {
  test(`Laufende Uhr: Arbeitszeit steht genau einmal da (${ort})`, async ({ page }) => {
    await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
    await page.evaluate(() => { location.hash = '#/stempeluhr' }); await page.getByRole('button', { name: /^Einstempeln/ }).first().click()
    const id = /[0-9a-f-]{36}/.exec(await page.locator('.stempel-leiste a').getAttribute('href'))[0]
    await page.evaluate((h) => { location.hash = h }, `#/${seite}/${id}`)
    const uhr = page.locator('.zeituhr'); await expect(uhr).toHaveCount(1); await expect(uhr.getByRole('button', { name: /Stopp/ })).toBeVisible()
    await page.waitForTimeout(17000)      // ein Takt der Uhr dauert 15 Sekunden
    await expect(uhr).toHaveCount(1); await expect(page.locator('.stempel-leiste')).toHaveCount(1)
    await uhr.getByRole('button', { name: /Stopp/ }).click(); await expect(uhr.getByRole('button', { name: /Start/ })).toBeVisible(); await expect(uhr).toHaveCount(1)
  })
}
