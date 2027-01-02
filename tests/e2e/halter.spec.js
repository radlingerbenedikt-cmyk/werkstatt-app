// iPad im Halter: Menü gleitet, Bildschirm bleibt an, Frontkamera, Halle in voller Breite
import { test, expect } from '@playwright/test'
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })
const quer = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

// Nachgestellte Kamera und Bildschirmsperre: gemerkt wird, was die App verlangt
const geraet = (page) => page.addInitScript(() => {
  window.__kamera = []; window.__wach = 0
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wach++; const s = new EventTarget(); s.release = async () => { window.__wach--; s.dispatchEvent(new Event('release')) }; window.__sperre = s; return s } } })
  const nehmen = async (w) => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); let n = 0; const malen = () => { g.fillStyle = n++ % 2 ? '#111' : '#222'; g.fillRect(0, 0, 640, 480) }; malen(); setInterval(malen, 100)
    const s = c.captureStream(5), t = s.getVideoTracks()[0]; t.getSettings = () => ({ facingMode: w.video.facingMode })
    window.__kamera.push(w.video.facingMode); window.__spur = t; return s
  }
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: nehmen, enumerateDevices: async () => [] } })   // WebKit im Test hat gar keine Kamera
})
const start = async (page) => { await geraet(page); await page.goto('/#/halle'); await expect(page.locator('.halle-spalten')).toBeVisible({ timeout: 90000 }); await expect(page.locator('.halle-auftrag').first()).toBeVisible() }

test('Cockpit quer: volle Breite, Menü gleitet links und rechts, Bildschirm bleibt an', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await start(page); await bild(page, 'halle-quer')
  await page.getByRole('button', { name: 'iPad-Cockpit' }).first().click()
  const seite = page.locator('.side'), lasche = page.getByRole('button', { name: 'Menü', exact: true })
  await expect(seite).toBeHidden(); await expect(lasche).toBeVisible(); await expect(page.locator('.tasten')).toBeHidden()
  await expect.poll(() => page.evaluate(() => window.__wach)).toBe(1)
  expect((await page.locator('.halle-spalten').boundingBox()).width).toBeGreaterThan(1040); expect(await quer(page)).toBeLessThanOrEqual(0); await bild(page, 'cockpit-quer')
  // Gerät gab die Sperre zurück: beim nächsten Antippen wieder holen
  await page.evaluate(() => window.__sperre.release()); await lasche.click(); await expect.poll(() => page.evaluate(() => window.__wach)).toBe(1)
  await expect(seite).toBeVisible(); await expect.poll(async () => (await seite.boundingBox()).x).toBe(0); await expect(seite.getByText('Bildschirm bleibt an.')).toBeVisible(); await bild(page, 'cockpit-menue-links')
  await page.keyboard.press('Escape'); await expect(seite).toBeHidden(); await expect(lasche).toBeFocused()
  await lasche.click(); await seite.getByRole('button', { name: 'Nach rechts' }).click()
  await expect.poll(async () => { const b = await seite.boundingBox(); return Math.round(b.x + b.width) }).toBe(1180); await bild(page, 'cockpit-menue-rechts')
  await page.mouse.click(200, 400); await expect(seite).toBeHidden(); await expect(page).toHaveURL(/#\/halle$/)   // daneben tippen schließt nur
  await lasche.click(); await seite.getByRole('link', { name: 'Terminplan' }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminplan'); await expect(seite).toBeHidden(); expect(await quer(page)).toBeLessThanOrEqual(0)
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminplan', { timeout: 90000 }); await expect(lasche).toBeVisible()
  await lasche.click(); await page.waitForTimeout(450); await page.goBack(); await expect(seite).toBeHidden(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminplan')
  await lasche.click(); await seite.getByRole('button', { name: 'Cockpit beenden' }).click(); await expect(seite).toBeVisible(); await expect(lasche).toBeHidden(); await expect.poll(() => page.evaluate(() => window.__wach)).toBe(0)
})

test('Cockpit: Scanner nimmt die Frontkamera und spiegelt nur die Anzeige', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 }); await start(page)
  const kameras = () => page.evaluate(() => window.__kamera), scannen = () => page.getByRole('button', { name: 'Scannen', exact: true }).first().click(), fenster = page.locator('.modal')
  await scannen(); await expect.poll(kameras).toEqual(['environment']); await expect(page.locator('.scanner.gespiegelt')).toHaveCount(0); await fenster.getByRole('button', { name: 'Abbrechen' }).click()
  await page.getByRole('button', { name: 'iPad-Cockpit' }).first().click(); await expect(page.locator('.mobil-leiste')).toBeHidden(); await expect(page.getByRole('button', { name: 'Menü', exact: true })).toBeVisible(); expect(await quer(page)).toBeLessThanOrEqual(0); await bild(page, 'cockpit-hoch')
  await scannen(); await expect.poll(kameras).toEqual(['environment', 'user']); await expect(page.locator('.scanner.gespiegelt')).toBeVisible(); await expect(fenster).toContainText('etwas Abstand'); await bild(page, 'cockpit-scanner')
  const alt = await page.evaluateHandle(() => window.__spur)
  await fenster.getByRole('button', { name: 'Rückkamera nehmen' }).click(); await expect.poll(kameras).toEqual(['environment', 'user', 'environment']); await expect(page.locator('.scanner.gespiegelt')).toHaveCount(0)
  expect(await alt.evaluate((t) => t.readyState), 'alte Kamera ist aus').toBe('ended')
  await fenster.getByRole('button', { name: 'Abbrechen' }).click(); await expect.poll(() => page.evaluate(() => window.__spur.readyState)).toBe('ended')
  await scannen(); await expect.poll(async () => (await kameras()).at(-1)).toBe('environment')   // gemerkt fürs Cockpit
})

test('Auto in der Halle: am iPad zwei Spalten, am Handy eine, erst Check-in dann Arbeit', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await start(page)
  await page.locator('.halle-spalten section', { hasText: 'Auf dem Hof' }).locator('.halle-auftrag').first().click()
  const sp = page.locator('.halle-zwei > div'); await expect(sp.first()).toBeVisible(); const a = await sp.nth(0).boundingBox(), b = await sp.nth(1).boundingBox()
  expect(b.x).toBeGreaterThan(a.x + a.width); expect(await quer(page)).toBeLessThanOrEqual(0); await bild(page, 'halle-auto-quer')
  await page.setViewportSize({ width: 360, height: 740 }); const c = await sp.nth(1).boundingBox(); expect(c.x).toBeLessThan(30); expect(await quer(page)).toBeLessThanOrEqual(0); await bild(page, 'halle-auto-handy')
  await geh(page, '#/halle'); await expect(page.locator('.halle-auftrag').first()).toBeInViewport(); await expect(page.getByRole('button', { name: 'iPad-Cockpit' })).toHaveCount(0); expect(await quer(page)).toBeLessThanOrEqual(0); await bild(page, 'halle-handy')
  await page.locator('.halle-plan summary').click(); await expect(page.locator('.hallenplan .buehnen-brett')).toBeVisible()
})
