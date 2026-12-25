// Fahrzeugschein wird im Browser gelesen, mit den echten Sicherheits-Headern und ohne eine einzige fremde Verbindung.
import { test, expect } from '@playwright/test'
import path from 'node:path'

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
  await karte.getByRole('button', { name: 'Als neuen Entwurf übernehmen' }).click()
  await expect(page.getByLabel('Kennzeichen', { exact: true })).toHaveValue(WERTE.Kennzeichen)
  expect(fremd).toEqual([]); expect(gesperrt).toEqual([])
})
