// Fahrzeugschein wird im Browser gelesen, mit den echten Sicherheits-Headern und ohne eine einzige fremde Verbindung.
import { test, expect } from '@playwright/test'
import path from 'node:path'
import { readFileSync } from 'node:fs'

// Der Muster-Schein ist erfunden (Person, Kennzeichen und FIN gibt es nicht)
const WERTE = { Kennzeichen: 'TS-AB 500', FIN: 'WBS1H9100JV123456', HSN: '0005', TSN: 'CJE', Marke: 'BMW', Modell: 'M2 COUPE', Kraftstoff: 'SUPER PLUS', Erstzulassung: '27.07.2018', 'Nächste HU': '10/2026', PLZ: '83209', Ort: 'PRIEN A. CHIEMSEE', Straße: 'AM SONNENHANG 4 A', Vorname: 'ANNA MARIA' }

test('Fahrzeugschein auf dem Gerät lesen und übernehmen', async ({ page }) => {
  const fremd = [], gesperrt = []
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith('http://localhost:')) fremd.push(r.url()) })
  page.on('console', (m) => { if (/Content Security Policy|TrustedScript/i.test(m.text())) gesperrt.push(m.text()) })
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 744, height: 1133 })     // iPad mini
  await page.evaluate(() => { location.hash = '#/checkin' })
  const wahl = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Fahrzeugschein', exact: true }).click()
  await (await wahl).setFiles(path.join(import.meta.dirname, 'fahrzeugschein-muster.jpg'))
  const karte = page.locator('.halle-karte .halle-karte')
  await expect(karte.getByText('Erkannte Daten')).toBeVisible({ timeout: 90000 })
  for (const [n, w] of Object.entries(WERTE)) await expect(karte.getByLabel(n, { exact: true })).toHaveValue(w)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(744)
  await karte.getByRole('button', { name: 'Foto vergrößern' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(744)
  // Die Maske zeigt alle Felder wie im Schein
  const mehr = { 'Hubraum (cm³)': '2979', 'Leistung (kW) / Drehzahl': '110/05000', 'Zul. Gesamtmasse, technisch (kg)': '1780', 'Reifen Achse 1': '205/55R16 91V', Farbe: 'BLAU', 'Datum dieser Zulassung': '27.07.2019' }
  const da = []; for (const n of Object.keys(mehr)) da.push([n, await karte.getByLabel(n, { exact: true }).inputValue()])
  if (process.env.BILD) { console.log(JSON.stringify(await karte.locator('.zb-feld').evaluateAll((l) => l.map((x) => [x.innerText, x.querySelector('input,textarea').value, x.querySelector('.unsicher') ? '?' : ''].join('|').replace(/\n/g, ' '))), null, 1)); await karte.screenshot({ path: `${process.env.BILD}/schein-checkin.png` }) }
  // Jedes Gerät zeichnet Bilder etwas anders: Von diesen Zusatzfeldern darf eins leer bleiben, falsch darf keins sein
  for (const [n, v] of da) expect(['', mehr[n]], n).toContain(v)
  expect(da.filter(([, v]) => v).length).toBeGreaterThanOrEqual(5)
  await karte.getByRole('button', { name: 'Als neuen Entwurf übernehmen' }).click()
  await expect(page.getByLabel('Kennzeichen', { exact: true })).toHaveValue(WERTE.Kennzeichen)
  expect(fremd).toEqual([]); expect(gesperrt).toEqual([])
})

test('Fahrzeugschein-Maske beim Kunden: ausfüllen, speichern, wieder öffnen', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/kunden' }); await page.getByPlaceholder(/Name/).first().fill('Mustermann')
  await page.locator('tbody tr.klick', { hasText: 'Mustermann' }).first().click()
  const d = page.getByRole('dialog', { name: /^Fahrzeugschein/ }), auf = () => page.getByRole('button', { name: 'Schein', exact: true }).first().click()
  await auf(); await expect(d.getByLabel('Kennzeichen', { exact: true })).not.toHaveValue(''); await expect(d.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  await d.getByLabel('Nächste HU', { exact: true }).fill('0928'); await d.getByLabel('Hubraum (cm³)').fill('1395'); await d.getByLabel('Reifen Achse 1').fill('205/55 R16 91V'); await d.getByLabel('Datum dieser Zulassung').fill('32.13.2020')
  await d.getByRole('button', { name: 'Speichern' }).click(); await expect(page.locator('.toast.err')).toContainText('Datum dieser Zulassung')
  await d.getByLabel('Datum dieser Zulassung').fill('010320'); if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/schein-pc.png` })
  await d.getByRole('button', { name: 'Speichern' }).click(); await expect(d).toHaveCount(0)
  await expect(page.locator('tbody')).toContainText(['09/2028'].map((x) => new RegExp(x)))
  await page.setViewportSize({ width: 360, height: 780 })
  // Die Knöpfe stehen am Handy unter dem Fahrzeug und verdecken das Kennzeichen nicht
  const kz = page.locator('tr.klick .h-l1').first(), knoepfe = page.locator('tr.klick .zeilen-knoepfe').first()
  await expect.poll(async () => { const a = await kz.boundingBox(), b = await knoepfe.boundingBox(); return a && b && b.y >= a.y + a.height }).toBe(true)
  if (process.env.BILD) { await knoepfe.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.BILD}/kunde-handy.png` }) }
  await auf()
  await expect(d.getByLabel('Nächste HU', { exact: true })).toHaveValue('09/2028'); await expect(d.getByLabel('Hubraum (cm³)')).toHaveValue('1395'); await expect(d.getByLabel('Datum dieser Zulassung')).toHaveValue('01.03.2020')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(await d.evaluate((el) => [...el.querySelectorAll('.modal-body')].every((x) => x.scrollWidth <= x.clientWidth))).toBe(true)
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/schein-handy.png` })
  // Leeren entfernt die Angabe
  await d.getByLabel('Hubraum (cm³)').fill(''); await d.getByRole('button', { name: 'Speichern' }).click(); await expect(d).toHaveCount(0)
  await auf(); await expect(d.getByLabel('Reifen Achse 1')).toHaveValue('205/55 R16 91V'); await expect(d.getByLabel('Hubraum (cm³)')).toHaveValue('')
})

test('Fahrzeugschein aus der Hand fotografiert: schief und mit Tisch drumherum', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const muster = readFileSync(path.join(import.meta.dirname, 'fahrzeugschein-muster.jpg')).toString('base64')
  const foto = await page.evaluate(async (b64) => {
    const im = new Image(); im.src = `data:image/jpeg;base64,${b64}`; await im.decode()
    const c = document.createElement('canvas'); c.width = 4000; c.height = 3000
    const x = c.getContext('2d'); x.fillStyle = '#5b4a3a'; x.fillRect(0, 0, 4000, 3000)
    x.translate(2000, 1500); x.rotate(7 * Math.PI / 180); x.drawImage(im, -im.width / 2, -im.height / 2)
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]
  }, muster)
  await page.evaluate(() => { location.hash = '#/checkin' })
  const wahl = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Fahrzeugschein', exact: true }).click()
  await (await wahl).setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(foto, 'base64') })
  const karte = page.locator('.halle-karte .halle-karte')
  await expect(karte.getByText('Erkannte Daten')).toBeVisible({ timeout: 90000 })
  for (const n of ['Kennzeichen', 'FIN', 'HSN', 'Erstzulassung', 'Nächste HU', 'PLZ']) await expect(karte.getByLabel(n, { exact: true })).toHaveValue(WERTE[n])
})
