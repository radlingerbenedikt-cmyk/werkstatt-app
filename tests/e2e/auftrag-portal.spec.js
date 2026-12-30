// Portal am Auftrag, Hinweis beim Kunden, Bilder einfügen, ausgewählter Kunde immer sichtbar
import { test, expect } from '@playwright/test'

const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png` }) }
const einfuegen = (page, wo, { text } = {}) => page.evaluate(([wo, text]) => {
  const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40)
  const roh = atob(c.toDataURL('image/png').split(',')[1]), d = new DataTransfer()
  d.items.add(new File([Uint8Array.from(roh, (x) => x.charCodeAt(0))], 'bild.png', { type: 'image/png' })); if (text) d.setData('text/plain', text)
  const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: d })
  document.querySelector(wo).dispatchEvent(e); return e.defaultPrevented
}, [wo, text])

test('Am Auftrag: Kunde und Auto bleiben sichtbar, Portal zeigen und schicken, Antwort meldet sich beim Kunden', async ({ page }) => {
  await start(page); await zu(page, '#/auftraege')
  await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click()
  const wer = page.getByRole('group', { name: 'Ausgewählt' })
  await expect(wer).toBeVisible(); const kunde = await wer.locator('b').innerText()
  await bild(page, 'gewaehlt-pc')
  await page.mouse.move(700, 500); await page.mouse.wheel(0, 900); await expect(wer).toBeInViewport()
  await wer.getByRole('button', { name: 'Kundenportal' }).click()
  const d = page.getByRole('dialog', { name: `Kundenportal von ${kunde}` })
  await expect(d.locator('.portal-link')).toContainText('#/portal/'); const link = await d.locator('.portal-link').innerText()
  await expect(d.getByRole('button', { name: 'E-Mail' })).toBeVisible(); await bild(page, 'portal-fenster')
  await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild(page, 'portal-fenster-handy')
  await d.getByRole('button', { name: /Ansehen/ }).click()
  const text = `Frage ${Date.now()}`
  await page.getByLabel('Ihre Nachricht').fill(text); await page.getByRole('button', { name: 'Senden', exact: true }).click(); await expect(page.locator('.blase-text', { hasText: text })).toBeVisible()
  expect(link).toContain(await page.evaluate(() => location.hash))
  await expect(page.locator('.portal-neu')).toHaveCount(0)      // eigene Nachricht meldet sich nicht
})

test('Bild einfügen: landet im Datei-Feld, Text im Textfeld bleibt normales Einfügen', async ({ page }) => {
  await start(page); await zu(page, '#/checkin')
  await page.getByLabel('Kennzeichen oder Name').waitFor()
  expect(await einfuegen(page, 'input.gross', { text: 'RO-AB 1' })).toBe(false)
  expect(await einfuegen(page, 'body')).toBe(true)
  await expect(page.getByText(/erst in den gewünschten Bereich klicken/)).toBeVisible()      // zwei Foto-Knöpfe: nicht raten
  await zu(page, '#/kunden'); await page.locator('.page').first().waitFor(); await expect(page.getByLabel('Kennzeichen oder Name')).toHaveCount(0)
  expect(await einfuegen(page, 'body')).toBe(true); await expect(page.getByText(/passt diese Datei nicht/)).toBeVisible()
})

test('Bremsflüssigkeit: am Fahrzeug eintragen, im Check-in und bei den Erinnerungen sehen', async ({ page }) => {
  await start(page); await zu(page, '#/kunden')
  await page.getByPlaceholder(/Name|Such/).first().fill('Mustermann'); await page.locator('tr.klick', { hasText: 'Mustermann' }).first().click()
  const oeffnen = async () => { await page.getByRole('row', { name: /RO-MM 123/ }).first().click(); return page.getByRole('dialog', { name: 'Fahrzeug bearbeiten' }) }
  let d = await oeffnen()
  const jetzt = new Date(), mj = `${String(jetzt.getMonth() + 1).padStart(2, '0')}/${jetzt.getFullYear()}`
  await d.getByLabel('Bremsflüssigkeit fällig').fill(mj); await bild(page, 'bremse-fahrzeug')
  await d.getByRole('button', { name: 'Speichern' }).click(); await expect(d).toHaveCount(0)
  d = await oeffnen(); await expect(d.getByLabel('Bremsflüssigkeit fällig')).toHaveValue(mj); await d.getByRole('button', { name: 'Abbrechen' }).click()
  await zu(page, '#/checkin'); await page.getByLabel('Kennzeichen oder Name').fill('RO-MM 123'); await page.getByText('RO-MM 123').last().click()
  await expect(page.getByText(`Bremsflüssigkeit fällig ${mj} – gleich anbieten`)).toBeVisible(); await bild(page, 'bremse-checkin')
  await zu(page, '#/kundenbindung')
  const karte = page.locator('.card', { hasText: /Bremsflüssigkeit fällig \(\d/ })
  const zeile = karte.locator('.freigabe-zeile', { hasText: 'RO-MM 123' }); await expect(zeile).toBeVisible(); await bild(page, 'bremse-erinnern')
  // § 7 UWG: erst die Einwilligung eintragen, dann geht der Anruf
  await expect(zeile.getByRole('button', { name: /angerufen/ })).toHaveCount(0)
  await zeile.getByRole('link', { name: 'Keine Einwilligung für Anruf und WhatsApp' }).click()
  await page.getByRole('button', { name: '+ Einwilligung eintragen' }).click(); const e = page.getByRole('dialog')
  await e.getByLabel('Wofür').selectOption('werbung_telefon'); await e.getByLabel('Wie wurde sie erteilt?').fill('Formular bei der Annahme'); await e.getByRole('button', { name: 'Speichern' }).click(); await expect(e).toHaveCount(0)
  await zu(page, '#/kundenbindung')
  await zeile.getByRole('button', { name: /angerufen/ }).click(); await expect(zeile).toHaveCount(0)
})

test('Teile für alle Aufträge: ankreuzen, bestellen, als unterwegs sehen', async ({ page }) => {
  await start(page); await zu(page, '#/auftraege')
  await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-MM 123/ }).first().click()
  // Die Demo hat alles auf Lager: so viel Öl nicht
  const m = page.locator('#positionen').getByLabel(/^Menge/).first(); await m.fill('900'); await m.press('Tab')
  await expect(page.locator('.toast.err')).toHaveCount(0); await page.waitForTimeout(800)
  await zu(page, '#/bestellungen?r=auftraege')
  const weg = page.getByLabel('Stand der Teile'); await expect(weg).toBeVisible()
  const zahl = async (i) => Number(await weg.locator('b').nth(i).innerText()), vorher = await zahl(0), entwurf = await zahl(1)
  expect(vorher).toBeGreaterThan(0); await bild(page, 'teile-vorher')
  const zeile = page.locator('tr', { has: page.getByRole('checkbox') }).filter({ has: page.locator('select') }).first()
  await zeile.locator('select').selectOption({ index: 1 }); await zeile.getByRole('checkbox').check()
  await page.getByRole('button', { name: '1 Teil bestellen' }).click()
  await expect.poll(() => zahl(0)).toBe(vorher - 1); expect(await zahl(1)).toBe(entwurf + 1)
  await expect(page.getByText('Noch nicht beim Händler')).toBeVisible(); await bild(page, 'teile-nachher')
  await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild(page, 'teile-handy')
})

test('Tasten im Auftrag: T sucht Teile, P öffnet das Kundenportal, im Textfeld bleibt alles Text', async ({ page }) => {
  await start(page); await zu(page, '#/auftraege')
  await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click()
  await expect(page.getByRole('group', { name: 'Ausgewählt' })).toBeVisible()
  await page.keyboard.press('t'); const feld = page.locator('[data-taste="t"]'); await expect(feld).toBeFocused()
  await page.keyboard.press('p'); await expect(feld).toHaveValue('p'); await page.waitForTimeout(400); await expect(page.getByRole('dialog')).toHaveCount(0)
  await feld.fill(''); await page.keyboard.press('Escape'); await expect(feld).not.toBeFocused()
  await page.keyboard.press('p'); await expect(page.getByRole('dialog', { name: /Kundenportal von/ })).toBeVisible()
})

test('Mechaniker am Auftrag speichert sich selbst, km-Stände in der Historie', async ({ page }) => {
  await start(page); await zu(page, '#/auftraege')
  await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-MM 123/ }).first().click()
  const m = page.getByLabel('Mechaniker'); await m.fill('Sepp'); await m.press('Tab'); await page.waitForTimeout(1500)
  const hash = await page.evaluate(() => location.hash)
  await page.getByRole('button', { name: 'Historie' }).click(); await expect(page.getByText('km-Stände', { exact: true })).toBeVisible(); await bild(page, 'km')
  await zu(page, hash); await expect(m).toHaveValue('Sepp')
  await page.setViewportSize({ width: 2400, height: 1200 }); await zu(page, '#/'); await expect(page.getByText('Heute zu tun')).toBeVisible()
  expect((await page.locator('.page').boundingBox()).width).toBeGreaterThan(1800); await bild(page, 'breit')
})
