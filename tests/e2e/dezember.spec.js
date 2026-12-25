// Rückmeldungen vom 25.12.: Suche im Check-in, Portal-Link, Protokoll, Stempelzeiten
import { test, expect } from '@playwright/test'
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }

test('Check-in: nach der Wahl neu suchen, Kunde ohne Auto, nichts gefunden', async ({ page }) => {
  await start(page)
  await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Ohneauto'); await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('heading', { name: 'Ohneauto' })).toBeVisible()
  await zu(page, '#/checkin')
  const feld = page.getByLabel('Kennzeichen oder Name'), treffer = page.locator('.trefferliste button')
  await feld.fill('RO-AB 456'); await treffer.first().click(); await expect(page.getByRole('button', { name: 'ändern' })).toBeVisible()
  await feld.fill('RO'); await expect(treffer.first()).toBeVisible()
  await treffer.first().click()   // lädt noch: weitertippen zählt mehr
  await feld.fill('Ohneauto'); await expect(treffer).toHaveText(/noch ohne Auto/)
  await feld.fill('gibtsnicht77'); await expect(page.getByText(/Nichts gefunden zu/)).toBeVisible()
})

test('Portal-Link gehört immer dem geöffneten Kunden', async ({ page }) => {
  await start(page)
  const link = async (name) => {
    await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
    await page.getByLabel('Nachname').fill(name); await page.getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await page.getByRole('button', { name: 'Erstellen und senden' }).click()
    const t = await page.getByRole('dialog').locator('textarea').inputValue()
    await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click()
    await expect(page.locator('.mono').filter({ hasText: '#/portal/' })).toHaveText(/portal/)
    const auf = await page.locator('.mono').filter({ hasText: '#/portal/' }).innerText()
    expect(t).toContain(auf.trim()); return { auf: auf.trim(), url: page.url() }
  }
  const a = await link('Portaleins'), b = await link('Portalzwei')
  expect(a.auf).not.toBe(b.auf)
  // Angefangene Nachricht bleibt beim Wechsel nicht im Feld des nächsten Kunden stehen
  await page.getByPlaceholder(/Nachricht an/).fill('nur für zwei')
  await page.evaluate((u) => { location.href = u }, a.url)
  await expect(page.getByRole('heading', { name: 'Portaleins' })).toBeVisible()
  await expect(page.getByPlaceholder(/Nachricht an/)).toHaveValue('')
  await expect(page.locator('.mono').filter({ hasText: '#/portal/' })).toHaveText(a.auf)
})

test('Neuer Auftrag: das einzige Auto ist gleich gewählt', async ({ page }) => {
  await start(page); await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Eineinziges'); await page.getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Fahrzeug' }).click()
  await page.getByRole('dialog').getByLabel('Kennzeichen').fill('RO-EA 1'); await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Auftrag' }).click()
  await expect(page.getByRole('dialog').getByLabel('Fahrzeug')).not.toHaveValue('')
})
