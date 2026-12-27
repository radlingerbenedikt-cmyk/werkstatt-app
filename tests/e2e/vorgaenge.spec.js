// Vorgänge: ein Reiter für Angebote, Aufträge und Rechnungen; Positionen farbig, mit Hinweisen und zum Ziehen
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const gehe = (page, h) => page.evaluate((x) => { location.hash = '#' + x }, h)
const bild = (page, n) => (process.env.BILD ? page.screenshot({ path: `${process.env.BILD}/${n}.png`, fullPage: true }) : null)

test('Vorgänge: Reiter, Suche, neues Angebot, Positionen farbig, Hinweise, Paket zieht mit', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.locator('.side').getByRole('link', { name: 'Vorgänge' }).click()
  const reiter = page.getByRole('navigation', { name: 'Vorgänge' }), aktiv = page.locator('.side a.active:not(.brand)')
  await expect(page.locator('tbody tr.klick').first()).toBeVisible(); await bild(page, 'v1')
  await page.getByRole('button', { name: /^Alle \d/ }).click(); await expect(page.locator('.vorgang-beleg').first()).toBeVisible(); await bild(page, 'v2')
  for (const [n, h1] of [['Aufträge', 'Aufträge'], ['Rechnungen', 'Rechnungen'], ['Angebote', 'Vorgänge']]) {
    await reiter.getByRole('link', { name: n }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1)
    await expect(reiter.locator('[aria-current]')).toHaveText(n); await expect(aktiv).toHaveText('Vorgänge')
  }
  // Neues Angebot
  await page.getByRole('button', { name: '+ Angebot' }).click(); const dlg = page.getByRole('dialog', { name: 'Neues Angebot' })
  await expect(dlg.getByLabel('Kunde braucht zuerst ein Angebot')).toBeChecked()
  await dlg.getByLabel(/^Kunde \*/).fill('a'); await dlg.locator('.search-results button, .treffer button, [role=option]').first().click()
  await dlg.getByRole('button', { name: 'Angebot anlegen' }).click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('Angebot AN-')
  // Positionen
  const liste = page.locator('#positionen'), zeilen = liste.locator('tbody tr')
  await liste.getByRole('button', { name: '+ Freie Position' }).click(); await expect(zeilen.locator('.pos-hinweis.warn').first()).toContainText('Bezeichnung fehlt')
  await liste.getByRole('button', { name: '+ Arbeitszeit' }).click(); await expect(zeilen).toHaveCount(2)
  await liste.getByRole('button', { name: '+ Paket' }).click(); await bild(page, 'v3'); await page.keyboard.press('Escape')
  await expect(zeilen.nth(0)).toHaveClass(/art-teil.*pruefen/); await expect(zeilen.nth(1)).toHaveClass(/art-zeit/); await expect(liste.locator('.art-leiste')).toContainText('1 Position prüfen')
  await bild(page, 'v4')
  // Arten sind in jedem Aussehen verschieden gefärbt und lesbar
  for (const [skin, theme] of [['terminal', 'dark'], ['terminal', 'light'], ['orange', 'light'], ['klartext', 'dark']]) {
    await page.evaluate(([k, t]) => { document.documentElement.dataset.skin = k; document.documentElement.dataset.theme = t }, [skin, theme]); await page.waitForTimeout(400); await bild(page, `vs-${skin}-${theme}`)
    expect(new Set(await liste.locator('.art-leiste .art-marke').evaluateAll((l) => l.map((e) => getComputedStyle(e).borderLeftColor))).size).toBe(3)
    expect((await new AxeBuilder({ page }).include('#positionen').withRules(['color-contrast']).analyze()).violations.flatMap((v) => v.nodes.map((n) => n.html + n.failureSummary))).toEqual([])
  }
  // Mit der Maus reicht eine freie Stelle der Zeile
  await liste.locator('.art-leiste').evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const a = await zeilen.nth(0).locator('.art-marke').boundingBox(), b = await zeilen.nth(1).boundingBox()
  await page.mouse.move(a.x + 8, a.y + 8); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + b.height - 6, { steps: 8 }); await page.mouse.up()
  await expect(zeilen.nth(0)).toHaveClass(/art-zeit/); await expect(zeilen.nth(0).locator('.pos-nr')).toHaveText('1')
  await page.waitForTimeout(800); await page.reload(); await expect(zeilen.nth(0)).toHaveClass(/art-zeit/, { timeout: 60000 })
  // Handy: nichts ragt über den Rand
  await page.setViewportSize({ width: 360, height: 780 })
  for (const h of [null, '/vorgaenge', '/auftraege', '/rechnungen']) { if (h) await gehe(page, h); await page.waitForTimeout(1200); await bild(page, 'vh' + (h || 'pos').replace('/', '')); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360) }
  expect(fehler).toEqual([])
})
