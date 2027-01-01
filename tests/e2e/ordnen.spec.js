// Menü, Auftrag, Stempeluhr, Spalten und Reiter frei ordnen
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png` }) }
const bloecke = (page) => page.locator('[data-block]:visible').evaluateAll((l) => l.map((e) => e.dataset.block))
const ziehen = async (page, von, nach) => { const a = await von.boundingBox(), b = await nach.boundingBox(); await page.mouse.move(a.x + 30, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 50, a.y + a.height / 2 + 12, { steps: 4 }); await page.mouse.move(b.x + 40, b.y + 4, { steps: 8 }); await page.waitForTimeout(150); await page.mouse.up() }

test('Auftrag umbauen: ziehen, Pfeile, Breite, ausblenden; bleibt nach dem Neuladen, Angefangenes geht nicht verloren', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await start(page); await gehe(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click()
  await expect(page.locator('#positionen')).toBeVisible(); await page.getByRole('button', { name: 'Alles', exact: true }).click(); const vorher = await bloecke(page); expect(vorher.slice(0, 2)).toEqual(['kunde', 'auftrag'])
  const chat = page.getByPlaceholder('Nachricht ans Team …'); await chat.fill('Halb getippt')
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click(); await page.getByRole('button', { name: 'Seite umbauen' }).click(); const leiste = page.locator('.ordnen-leiste'); await expect(leiste).toBeVisible(); await bild(page, 'umbau-auftrag')
  await page.getByRole('button', { name: 'Fahrzeugannahme ausblenden' }).click(); await expect(leiste.getByRole('button', { name: '+ Fahrzeugannahme' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Positionen ausblenden' })).toHaveCount(0)
  await page.getByLabel('Breite von Positionen').selectOption('12'); for (let i = 0; i < 12 && (await bloecke(page))[0] !== 'positionen'; i++) await page.getByRole('button', { name: 'Positionen nach vorne' }).click()
  await page.locator('[data-block="kunde"] .umbau-kopf').evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await ziehen(page, page.locator('[data-block="auftrag"] .umbau-kopf'), page.locator('[data-block="kunde"] .umbau-kopf'))
  const nachher = await bloecke(page); expect(nachher[0]).toBe('positionen'); expect(nachher.indexOf('auftrag')).toBeLessThan(nachher.indexOf('kunde')); expect(nachher).not.toContain('annahme')
  await leiste.getByRole('button', { name: 'Umbauen beenden' }).click(); await expect(leiste).toHaveCount(0); const fertig = await bloecke(page); expect(fertig[0]).toBe('positionen'); await expect(chat).toHaveValue('Halb getippt'); await bild(page, 'auftrag-eigen')
  await page.waitForTimeout(1200); await page.reload(); await expect(page.locator('#positionen')).toBeVisible({ timeout: 120000 }); expect((await bloecke(page)).slice(0, 3)).toEqual(fertig.slice(0, 3))
  await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.getByRole('button', { name: 'Weitere Aktionen' }).click(); await page.getByRole('button', { name: 'Seite umbauen' }).click(); await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild(page, 'umbau-handy')
  await page.getByRole('button', { name: 'Ursprüngliche Ordnung' }).click(); await page.getByRole('button', { name: 'Umbauen beenden' }).click(); await page.setViewportSize({ width: 1440, height: 1000 }); expect((await bloecke(page)).slice(0, 2)).toEqual(['kunde', 'auftrag'])
  expect(fehler).toEqual([])
})

test('Menü ordnen: verschieben, ausblenden, Leiste am Handy, zurücksetzen', async ({ page }) => {
  await start(page); await gehe(page, '#/einstellungen?b=menue'); await page.getByRole('button', { name: 'Ausführlich' }).click()
  const seite = page.locator('.side'), punkte = () => seite.locator('a:not(.brand)').allInnerTexts().then((l) => l.map((t) => t.replace(/\s*\d+$/, '').trim()))
  const vorher = await punkte(); expect(vorher).toContain('Leihwagen'); await bild(page, 'menue')
  await page.getByRole('checkbox', { name: 'Leihwagen zeigen' }).uncheck(); await expect.poll(punkte).not.toContain('Leihwagen')
  await expect(page.getByRole('checkbox', { name: 'Einstellungen zeigen' })).toBeDisabled()
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Stempeluhr nach oben' }).click(); expect((await punkte())[0]).toBe('Stempeluhr')
  const griff = (n) => page.locator('.ordnen-griff', { hasText: n }).first()
  await griff('Kunden & Fahrzeuge').scrollIntoViewIfNeeded(); await page.getByRole('button', { name: 'Kunden & Fahrzeuge nach oben' }).click(); const mitte = await punkte(); expect(mitte.indexOf('Kunden & Fahrzeuge')).toBeLessThan(mitte.indexOf('Reifenhotel'))
  await page.getByLabel('Platz 2').selectOption({ label: 'Stempeluhr' }); await page.waitForTimeout(1200); await page.reload(); await expect(page.getByRole('heading', { name: 'Menü ordnen' })).toBeVisible({ timeout: 120000 }); expect((await punkte())[0]).toBe('Stempeluhr')
  await page.setViewportSize({ width: 360, height: 780 }); await expect(page.locator('.mobil-leiste a').nth(1)).toHaveText(/Stempeluhr/); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild(page, 'menue-handy')
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.getByRole('button', { name: 'Ursprüngliche Ordnung' }).click(); expect(await punkte()).toEqual(vorher)
})

test('Vorgänge: Spalten; Leihwagen: Reiter; Stempeluhr: Blöcke', async ({ page }) => {
  await start(page); await gehe(page, '#/vorgaenge'); const koepfe = () => page.locator('thead th').allTextContents().then((l) => l.map((x) => x.trim()))
  await expect(page.locator('tbody tr.klick').first()).toBeVisible(); await page.getByRole('button', { name: 'Spalten ordnen' }).click(); const f = page.getByRole('dialog', { name: 'Spalten ordnen' })
  await f.getByRole('button', { name: 'Netto nach oben' }).click(); await f.getByRole('checkbox', { name: 'Arbeit zeigen' }).uncheck(); await bild(page, 'spalten'); await f.getByRole('button', { name: 'Fertig' }).click()
  const k = await koepfe(); expect(k.indexOf('Netto')).toBeLessThan(k.indexOf('Rechnung')); expect(k).not.toContain('Arbeit')
  await gehe(page, '#/leihwagen'); await page.getByRole('button', { name: 'Reiter ordnen' }).click(); const g = page.getByRole('dialog', { name: 'Reiter ordnen' }); await g.getByRole('button', { name: 'Verträge nach oben' }).click(); await g.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.locator('.reiter button').first()).toHaveText('Verträge'); await expect(page.locator('.reiter button.an')).toHaveText('Verträge')
  await gehe(page, '#/stempeluhr'); await page.getByRole('button', { name: 'Seite umbauen' }).click(); await page.getByRole('button', { name: 'Wer arbeitet gerade nach vorne' }).click(); await page.getByRole('button', { name: 'Umbauen beenden' }).click(); expect((await bloecke(page)).slice(0, 3)).toEqual(['arbeitstag', 'autos', 'team'])
  await gehe(page, '#/kunden'); await page.locator('tbody tr.klick').first().click(); await expect(page.locator('[data-block="kontakt"]')).toBeVisible(); await bild(page, 'kunde-ordnen')
})
