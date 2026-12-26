// Werkstatt einrichten: Plätze und Mitarbeiter frei anlegen, sichtbar in Halle und Auftrag
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png` }) }
const breite = (page) => page.evaluate(() => document.documentElement.scrollWidth)

test('Bühnen, Arbeitsplätze und Mitarbeiter frei einrichten', async ({ page }) => {
  await start(page); await zu(page, '#/einstellungen?b=werkstatt')
  const plaetze = page.locator('#bereich-werkstatt .card').filter({ hasText: 'Bühnen und Arbeitsplätze' }), leute = page.locator('#bereich-werkstatt .card').filter({ hasText: 'Neuer Mitarbeiter' })
  const zeilen = plaetze.locator('.einrichten-liste > li'); await expect(zeilen.first()).toBeVisible()
  const vorher = await zeilen.count()
  await plaetze.getByRole('button', { name: '+ Achsvermessung' }).click(); await expect(zeilen).toHaveCount(vorher + 1)
  await expect(zeilen.last().getByLabel('Name')).toHaveValue('Achsvermessung 1')
  await plaetze.getByRole('button', { name: '+ Eigener …' }).click(); await page.getByRole('dialog').getByLabel('Bezeichnung').fill('Klimaservice'); await page.getByRole('dialog').getByRole('button', { name: 'Anlegen' }).click()
  await expect(zeilen).toHaveCount(vorher + 2)
  const klima = zeilen.last(); await klima.getByLabel('Name', { exact: true }).fill('Klimaecke'); await klima.getByLabel('Hinweis').fill('nur R1234yf'); await klima.getByLabel('Hinweis').blur()
  await expect(plaetze.getByRole('button', { name: 'Klimaecke nach oben' })).toBeVisible()
  await plaetze.getByRole('button', { name: 'Klimaecke nach oben' }).click(); await expect(zeilen.nth(vorher).getByLabel('Name', { exact: true })).toHaveValue('Klimaecke')
  // Gleicher Name: verständliche Meldung, nichts verloren
  await zeilen.last().getByLabel('Name', { exact: true }).fill('Klimaecke'); await zeilen.last().getByLabel('Name', { exact: true }).blur()
  await expect(page.getByText('„Klimaecke“ gibt es schon.').first()).toBeVisible()
  await zeilen.last().getByLabel(/^Name/).fill('Vermessung'); await zeilen.last().getByLabel(/^Name/).blur()
  await expect(plaetze.getByRole('button', { name: 'Vermessung ausblenden' })).toBeVisible()

  await leute.getByLabel('Neuer Mitarbeiter').fill('Sepp Huber'); await leute.getByRole('button', { name: 'Anlegen', exact: true }).click()
  const sepp = leute.locator('.einrichten-liste > li').filter({ has: page.getByRole('button', { name: 'Sepp Huber ausblenden' }) }); await expect(sepp).toHaveCount(1)
  await sepp.getByLabel('Aufgabe').fill('Klimatechnik'); await sepp.getByLabel('Aufgabe').blur()
  await sepp.getByLabel('Fester Platz').selectOption({ label: 'Klimaecke' }); await expect(sepp.getByLabel('Fester Platz')).not.toHaveValue('')
  await expect(page.locator('.nicht-gespeichert')).toHaveCount(0)
  await bild(page, 'werkstatt-pc')
  for (const b of [360, 1360]) { await page.setViewportSize({ width: b, height: 800 }); expect(await breite(page)).toBeLessThanOrEqual(b); if (b === 360) { await sepp.scrollIntoViewIfNeeded(); await bild(page, 'werkstatt-handy') } }

  // Halle: neuer Platz mit Hinweis und Name; Auftrag: Name steht zur Auswahl
  await zu(page, '#/halle'); const feld = page.locator('.buehnen-brett section', { hasText: 'Klimaecke' }).first()
  await expect(feld).toContainText('nur R1234yf'); await expect(feld).toContainText('Sepp Huber'); await feld.scrollIntoViewIfNeeded(); await bild(page, 'werkstatt-halle')
  await zu(page, '#/auftraege'); await page.locator('a[href*="#/auftraege/"], tbody tr').first().click()
  await expect(page.locator('#auftrag-team option[value="Sepp Huber"]')).toHaveCount(1)

  // Ausblenden: weg aus der Halle, Liste behält ihn
  await zu(page, '#/einstellungen?b=werkstatt'); await plaetze.getByRole('button', { name: 'Klimaecke ausblenden' }).click()
  await expect(plaetze.getByRole('button', { name: 'Klimaecke wieder zeigen' })).toBeVisible()
  await zu(page, '#/halle'); await expect(page.locator('.buehnen-brett section').first()).toBeVisible(); await expect(page.locator('.buehnen-brett section', { hasText: 'Klimaecke' })).toHaveCount(0)
  // Dieselbe Liste an der alten Stelle
  await zu(page, '#/plan?r=einstellungen'); await expect(page.getByRole('button', { name: 'Klimaecke wieder zeigen' })).toBeVisible()
})
