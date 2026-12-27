import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Lager ist eine eigene Seite, getrennt vom Wareneingang', async ({ page }) => {
  await start(page); const seite = page.locator('.side')
  await seite.getByRole('button', { name: /^Lager/ }).click(); await seite.getByRole('link', { name: 'Lagerbestand' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lager'); await expect(seite.getByRole('link', { name: 'Wareneingang' })).toHaveCount(0)
  const zeilen = page.locator('tbody tr.klick'); await expect(zeilen.first()).toBeVisible()
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/lager.png` })
  await page.getByLabel('Lager durchsuchen').fill('Ölfilter BMW'); const zeile = zeilen.filter({ hasText: 'Ölfilter BMW N47' }), vorher = parseFloat((await zeile.locator('td').nth(2).innerText()).replace(',', '.'))
  await zeile.getByRole('button', { name: 'Buchen' }).click(); const d = page.getByRole('dialog')
  await d.getByLabel('Art').selectOption('korrektur'); await d.getByLabel('Menge').fill('2'); await d.getByRole('button', { name: 'Buchen', exact: true }).click(); await expect(d).toHaveCount(0)
  await expect.poll(async () => parseFloat((await zeile.locator('td').nth(2).innerText()).replace(',', '.'))).toBe(vorher + 2)
  await page.getByRole('button', { name: 'Zu- und Abgänge' }).click(); await expect(page.locator('tbody tr').first()).toContainText('Korrektur')
  await page.getByRole('button', { name: 'Auswertung' }).click(); await expect(page.getByRole('heading', { name: 'Lagercontrolling' })).toBeVisible()
  await page.setViewportSize({ width: 360, height: 780 }); for (const h of ['#/lager', '#/lager?r=bewegungen', '#/lager?r=auswertung']) { await geh(page, h); await page.waitForTimeout(500); expect(await page.evaluate(() => document.documentElement.scrollWidth), h).toBeLessThanOrEqual(360) }
})

test('Positionen: Überschriften stehen einmal oben, die Zeilen sind eng', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  const pos = page.locator('#positionen'); await expect(pos.locator('tbody tr')).toHaveCount(5)
  for (const [breite, hoch] of [[1440, 70], [1280, 78], [1024, 130], [820, 130], [390, 235], [360, 250]]) {
    await page.setViewportSize({ width: breite, height: 900 }); await page.waitForTimeout(200)
    await expect(pos.locator('thead th').filter({ hasText: 'Menge' }), `Breite ${breite}`).toBeVisible()
    expect(await pos.locator('tbody td').evaluateAll((l) => l.filter((x) => !['none', 'normal'].includes(getComputedStyle(x, '::before').content)).length), `Beschriftung bei ${breite}`).toBe(0)
    const h = await pos.locator('tbody tr').evaluateAll((l) => Math.max(...l.map((x) => x.offsetHeight))); expect(h, `Zeilenhöhe bei ${breite}`).toBeLessThanOrEqual(hoch)
    const zu = await pos.locator('tbody input').evaluateAll((l) => l.filter((x) => x.getAttribute('aria-label') !== 'Bezeichnung' && x.scrollWidth > x.clientWidth + 1).map((x) => x.value)); expect(zu, `abgeschnitten bei ${breite}`).toEqual([])
    if (process.env.BILD) await pos.screenshot({ path: `${process.env.BILD}/pos-${breite}.png` })
  }
})

test('Kundenportal: Termin mit Tag und Uhrzeit antippen', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  await page.getByRole('button', { name: 'Kundenportal' }).first().click(); const link = await page.locator('.portal-link').innerText()
  await geh(page, link.slice(link.indexOf('#'))); await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Termin auswählen' }).click(); const f = page.locator('.portal-termin'); await expect(f).toBeVisible()
  await f.getByRole('group', { name: 'Leistung wählen' }).getByRole('button').last().click()
  await f.getByRole('group', { name: 'Tag wählen' }).getByRole('button').first().click(); await f.getByRole('group', { name: 'Uhrzeit wählen' }).getByRole('button').first().click()
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/portal-termin.png`, fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await f.getByRole('button', { name: /anfragen$/ }).click()
  await expect(page.locator('.portal-klapp', { hasText: 'Termine' }).first()).toContainText('Bestätigung ausstehend')
})
