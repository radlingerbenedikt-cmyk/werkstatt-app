// Pakete im Check-in, Favoriten, Uhrzeiten, Ampel, Stempeln auf Arbeiten, Wareneingang neben dem Auftrag
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png` }) }
const schmal = async (page) => { await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360) }
const auftrag = async (page) => { await gehe(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click(); await expect(page.locator('#positionen')).toBeVisible() }

test('Ampel im Auftrag und in der Liste, Kontaktweg gleich eintragen', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await start(page); await auftrag(page); const ampel = page.getByRole('region', { name: 'Ablauf geprüft' }); await expect(ampel.getByRole('button', { name: /Check-in|Durchsicht|Kontakt|Freigabe/ })).toHaveCount(4)
  await ampel.getByRole('button', { name: /^Kontakt/ }).click(); await bild(page, 'ampel')
  const farbe = (f) => page.evaluate((x) => { const e = document.createElement('i'); e.className = 'ampel-punkt ' + x; document.body.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c }, f); expect(new Set([await farbe('rot'), await farbe('gelb'), await farbe('gruen')]).size).toBe(3)
  const sms = ampel.getByRole('button', { name: 'SMS', exact: true })
  if (await sms.count()) { await sms.click(); await expect(ampel.getByRole('button', { name: /^Kontakt/ })).toContainText('in Ordnung') }
  await schmal(page); await bild(page, 'ampel-handy'); await page.setViewportSize({ width: 1440, height: 1000 })
  await gehe(page, '#/vorgaenge'); await expect(page.locator('.ampel-punkte').first()).toBeVisible(); await page.getByRole('group', { name: 'Auswahl' }).getByRole('button', { name: /^Prüfen/ }).click()
  const zeilen = page.locator('tbody tr.klick'); await expect(zeilen.first()).toBeVisible(); expect(await zeilen.count()).toBe(await page.locator('tbody tr.klick:has(.ampel-punkt.rot)').count()); await bild(page, 'vorgaenge-pruefen')
  expect(fehler).toEqual([])
})

test('Termin: 15-Minuten-Schritte, Auswahl speichert sofort und schließt sich', async ({ page }) => {
  await start(page); await auftrag(page); const uhr = page.getByLabel('Termin: Uhrzeit'), tag = page.getByLabel('Termin', { exact: true })
  const l = await uhr.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean)); expect(l.filter((t) => Number(t.slice(3)) % 15 !== 0).length).toBeLessThanOrEqual(1); expect(l.length).toBeGreaterThanOrEqual(96)
  await tag.fill('2027-03-04'); await uhr.selectOption('10:15'); await page.waitForTimeout(3000); await page.reload(); await expect(uhr).toHaveValue('10:15', { timeout: 120000 }); await expect(tag).toHaveValue('2027-03-04')
  await tag.fill('2027-03-05'); await page.getByLabel('km-Stand').click(); await page.waitForTimeout(3000); await page.reload(); await expect(tag).toHaveValue('2027-03-05', { timeout: 120000 }); await expect(uhr).toHaveValue('10:15')
  await tag.fill(''); await page.getByLabel('km-Stand').click(); await page.waitForTimeout(3000); await page.reload(); await expect(tag).toHaveValue('', { timeout: 120000 })
})

test('Stempeluhr: vorher auf eine Arbeit, wechseln, nachher zuordnen', async ({ page }) => {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await start(page); await auftrag(page); const id = (await page.evaluate(() => location.hash)).split('/').pop(), kz = await page.locator('.main').getByText(/^RO-[A-Z]{1,2} \d+$/).first().innerText()
  for (const n of ['Bremsen E2E', 'Klima E2E']) { await page.locator('#positionen').getByRole('button', { name: '+ Arbeitszeit' }).click(); const f = page.locator('#positionen').getByLabel('Bezeichnung').last(); await expect(f).toHaveValue('Arbeitszeit'); await f.fill(n); await f.blur(); await expect(page.locator('#positionen').getByLabel('Bezeichnung').last()).toHaveValue(n); await page.waitForTimeout(400) }
  await gehe(page, '#/stempeluhr'); const zeile = page.locator('.autos-liste li', { hasText: kz }); await expect(zeile).toBeVisible()
  await zeile.getByRole('button', { name: /^Woran genau/ }).click(); await zeile.getByRole('button', { name: /Bremsen E2E/ }).click()
  await expect(page.locator('.stempel-leiste')).toContainText('Bremsen E2E'); await expect(zeile.getByRole('button', { name: /Klima E2E/ })).toBeEnabled(); await bild(page, 'stempeln-arbeit')
  await zeile.getByRole('button', { name: /Klima E2E/ }).click(); await expect(page.locator('.stempel-leiste')).toContainText('Klima E2E')
  await zeile.getByRole('button', { name: /Ganzer Auftrag/ }).click(); await expect(page.locator('.stempel-leiste')).not.toContainText('E2E'); await page.waitForTimeout(900)   // Schutz vor Doppeltippen abwarten
  await zeile.getByRole('button', { name: /Bremsen E2E/ }).click(); await expect(page.locator('.stempel-leiste')).toContainText('Bremsen E2E')   // läuft ohne Zuordnung: gilt nachträglich
  await schmal(page); await bild(page, 'stempeln-handy'); await page.setViewportSize({ width: 1440, height: 1000 })
  await gehe(page, '#/auftraege/' + id); const zeit = page.locator('[data-block="zeit"]'); await expect(zeit.locator('.je-arbeit')).toContainText('Bremsen E2E'); await expect(zeit.locator('.je-arbeit')).toContainText('Klima E2E'); await bild(page, 'zeit-je-arbeit')
  const klappe = zeit.locator('details').first(); if (await klappe.count()) await klappe.locator('summary').click()
  const wahl = zeit.getByLabel('Zeit zuordnen').first(); await wahl.selectOption({ label: 'Ganzer Auftrag' }); await expect(wahl).toHaveValue('')
  expect(fehler).toEqual([])
})

test('Wareneingang rechts im Auftrag: ziehen, antippen, rückgängig, ausblenden', async ({ page }) => {
  await start(page); await auftrag(page); await page.getByRole('button', { name: 'Wareneingang', exact: true }).click(); const l = page.getByRole('complementary', { name: 'Wareneingang' })
  await expect(l.locator('li').first()).toBeVisible(); await bild(page, 'we-leiste'); const zeilen = page.locator('#positionen tbody tr'), n = await zeilen.count()
  await page.locator('#positionen').evaluate((e) => e.scrollIntoView({ block: 'center' })); const teil = l.locator('li').first(), a = await teil.locator('.we-griff').boundingBox(), b = await zeilen.first().boundingBox()
  await page.mouse.move(a.x + 5, a.y + 8); await page.mouse.down(); await page.mouse.move(a.x - 60, a.y + 40, { steps: 5 }); await page.mouse.move(b.x + 200, b.y + 10, { steps: 8 }); await page.waitForTimeout(150); await page.mouse.up()
  await expect(zeilen).toHaveCount(n + 1); await expect(l.getByRole('status')).toContainText('ist drin'); await l.getByRole('button', { name: 'Rückgängig' }).click(); await expect(zeilen).toHaveCount(n)
  await l.getByRole('button', { name: /in den Auftrag$/ }).first().click(); await expect(zeilen).toHaveCount(n + 1)
  await schmal(page); await bild(page, 'we-handy'); await l.getByRole('button', { name: 'Wareneingang ausblenden' }).click(); await expect(l).toHaveCount(0); await page.setViewportSize({ width: 1440, height: 1000 })
  await page.reload(); await expect(page.locator('#positionen')).toBeVisible({ timeout: 120000 }); await expect(l).toHaveCount(0)
})

test('Check-in: alle Pakete nach Kapiteln wählbar, Favoriten stehen vorne', async ({ page }) => {
  await start(page); await gehe(page, '#/pakete'); await page.getByRole('button', { name: /übernehmen/i }).first().click()
  const ja = page.getByRole('dialog').getByRole('button').last(); if (await ja.isVisible().catch(() => false)) await ja.click()
  await expect(page.getByText(/ist bereit/)).toHaveCount(0, { timeout: 90000 }); await gehe(page, '#/checkin'); const weiter = () => page.getByRole('button', { name: 'Weiter →' }).click()
  await page.getByLabel('Kennzeichen oder Name').fill('RO-AB 456'); await page.locator('.trefferliste button').first().click(); await expect(page.getByRole('button', { name: 'ändern' })).toBeVisible(); await weiter(); await page.getByLabel(/^km-Stand/).fill('250000'); await weiter(); await weiter()
  const mehr = page.getByRole('button', { name: /^\+ \d+ weitere Pakete$/ }); await expect(mehr).toBeVisible(); expect(Number((await mehr.innerText()).match(/\d+/)[0])).toBeGreaterThan(100); await mehr.click()
  const kap = page.locator('.paket-kapitel details'); await expect(kap.nth(10)).toBeVisible(); await kap.nth(5).locator('summary').click(); const eins = kap.nth(5).getByRole('button').nth(2), name = (await eins.innerText()).trim()
  await eins.click(); await expect(eins).toHaveAttribute('aria-pressed', 'true'); await bild(page, 'checkin-pakete')
  await page.getByRole('button', { name: 'Weniger zeigen' }).click(); await expect(page.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')   // Gewähltes bleibt sichtbar
  await page.getByRole('button', { name: 'Favoriten festlegen' }).click(); await page.getByRole('button', { name: '☆ ' + name }).first().click(); await page.getByRole('button', { name: 'Favoriten fertig' }).click()
  if (await page.getByRole('button', { name: 'Weniger zeigen' }).count()) await page.getByRole('button', { name: 'Weniger zeigen' }).click()
  await expect(page.getByRole('button', { name: '★ ' + name })).toHaveAttribute('aria-pressed', 'true'); await schmal(page); await bild(page, 'checkin-favoriten'); await page.setViewportSize({ width: 1440, height: 1000 })
  await gehe(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click(); await page.locator('#positionen').getByRole('button', { name: /Paket/ }).first().click()
  const d = page.getByRole('dialog'), k = d.locator('.paket-wahl button'); await expect(k.first()).toBeVisible(); const letzter = (await k.last().locator('b').innerText()).trim(); await d.getByRole('button', { name: 'Favoriten festlegen' }).click(); await k.last().click()
  await expect(k.last()).toContainText('★ ' + letzter); await d.getByRole('button', { name: 'Favoriten fertig' }).click(); await expect(k.nth(1)).toContainText('★ ' + letzter); await expect(k.nth(1)).toHaveAttribute('aria-pressed', 'false'); await bild(page, 'paket-favorit')
})
