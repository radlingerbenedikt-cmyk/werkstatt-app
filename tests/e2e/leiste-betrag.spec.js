import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })

test('Seitenleiste: schmal, klappt unter der Maus auf, ausblenden, zurückholen, bleibt gemerkt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); await start(page)
  const seite = page.locator('.side'), haupt = page.locator('main'), x = async (l) => Math.round((await l.boundingBox()).x)
  expect(await x(haupt)).toBe(236)
  await seite.getByRole('button', { name: 'Schmal' }).click(); await page.mouse.move(900, 400); await expect.poll(() => x(haupt)).toBe(62)
  await page.evaluate(() => document.activeElement.blur()); await expect.poll(async () => Math.round((await seite.boundingBox()).width)).toBe(62); await bild(page, 'leiste-schmal')
  const lage = () => seite.locator('a:not(.brand):visible').evaluateAll((l) => l.map((a) => a.offsetTop)), zu = await lage()
  await page.mouse.move(30, 300); await expect.poll(async () => Math.round((await seite.boundingBox()).width)).toBe(236); expect(await x(haupt)).toBe(62); expect(await lage(), 'nichts springt beim Aufklappen').toEqual(zu); await page.waitForTimeout(250); await bild(page, 'leiste-offen')
  await seite.getByRole('link', { name: 'Terminplan' }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminplan')
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminplan', { timeout: 90000 }); expect(await x(haupt)).toBe(62)
  await page.mouse.move(30, 300); await seite.getByRole('button', { name: 'Ausblenden' }).click(); await expect(seite).toBeHidden(); expect(await x(haupt)).toBe(0); await bild(page, 'leiste-weg')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
  const auf = page.getByRole('button', { name: 'Menü', exact: true }), k = await auf.boundingBox(), h = await page.locator('.plan-raster').boundingBox(); expect(k.x + k.width).toBeLessThanOrEqual(h.x)
  await auf.click(); await expect(seite).toBeVisible(); expect(await x(haupt)).toBe(236)
  await seite.getByRole('button', { name: 'Ausblenden' }).click(); await page.setViewportSize({ width: 390, height: 800 }); await expect(page.locator('.mobil-leiste')).toBeVisible(); await expect(auf).toBeHidden()
})

test('Auftrag: Netto, Steuer und Endbetrag bleiben beim Scrollen stehen und rechnen mit', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  const l = page.locator('.betrag-leiste'), summen = page.locator('#positionen .summen'); await expect(l).toContainText('5 Positionen')
  const gleich = async () => { const g = (await summen.locator('.gesamt span').last().innerText()).trim(); await expect(l.locator('.bl-ende')).toContainText(g) }
  await gleich(); await expect(l).toContainText('Netto'); await expect(l).toContainText('USt 19 %')
  const ganz = async (hoehe) => { const b = await l.boundingBox(); expect(b.y).toBeGreaterThan(hoehe / 2); expect(b.y + b.height).toBeLessThanOrEqual(hoehe); return Math.round(b.y) }
  await page.evaluate(() => scrollTo(0, 0)); const oben = await ganz(720); await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(150); expect(await ganz(720)).toBe(oben); await bild(page, 'betrag-pc')
  await page.locator('#positionen').getByLabel('Menge').first().fill('10'); await page.locator('#positionen').getByLabel('Menge').first().blur(); await expect(l.locator('.bl-ende')).not.toContainText('253,43'); await gleich()
  for (const b of [390, 360, 320]) {
    await page.setViewportSize({ width: b, height: 780 }); await page.evaluate(() => scrollTo(0, 300)); await page.waitForTimeout(200); await ganz(780); expect(await page.evaluate(() => document.documentElement.scrollWidth), String(b)).toBeLessThanOrEqual(b)
    const nav = await page.locator('.mobil-leiste').boundingBox(), k = await l.boundingBox(); expect(k.y + k.height).toBeLessThanOrEqual(nav.y); expect(k.height).toBeLessThanOrEqual(76); expect(await page.locator('.we-lasche').evaluate((e) => getComputedStyle(e).position)).toBe('static')   // gehört am Handy zur Seite und liegt über nichts
  }
  await page.setViewportSize({ width: 390, height: 780 }); await bild(page, 'betrag-handy'); await page.getByRole('button', { name: 'Auto & Kunde' }).click(); await l.click(); await expect(page.locator('#positionen')).toBeInViewport()
})
