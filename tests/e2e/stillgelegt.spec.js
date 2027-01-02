// Stillgelegte Autos und Kunden: keine Auswahl, keine Erinnerung, aber alles Bisherige bleibt auffindbar.
import { test, expect } from '@playwright/test'

const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)

// Ein anderes Auto muss jeweils zu sehen sein, sonst bewiese das Fehlen nichts
async function sichtbar(page, da) {
  await zu(page, '#/checkin'); await page.reload()
  const feld = page.getByPlaceholder('RO-AB 123'), treffer = (kz) => page.locator('main button, main li, main tr').filter({ hasText: kz })
  await feld.fill('RO-AB 456', { timeout: 120000 }); await expect(treffer('RO-AB 456').first()).toBeVisible({ timeout: 60000 })
  await feld.fill('RO-MM 123')
  if (da) await expect(treffer('RO-MM 123').first()).toBeVisible()
  else { await expect(treffer('RO-AB 456')).toHaveCount(0); await expect(treffer('RO-MM 123')).toHaveCount(0) }
  // HU fällig in 12 Tagen
  await zu(page, '#/kundenbindung'); await expect(page.getByRole('heading', { name: /HU fällig \(\d+\)/ })).toBeVisible()
  // Dringendes zuerst, dann die ganze Liste aufklappen: Sonst könnte das Auto nur weiter unten stehen
  const karte = page.locator('.card', { has: page.getByRole('heading', { name: /HU fällig/ }) }), anzahl = Number((await karte.getByRole('heading').innerText()).match(/\((\d+)\)/)[1])
  const monate = async () => (await karte.getByText(/HU fällig \d\d\/\d{4}/).allInnerTexts()).map((x) => x.match(/(\d\d)\/(\d{4})/)).map((m) => m[2] + m[1])
  const vorn = await monate(); expect(vorn.length).toBeGreaterThan(0); expect(vorn).toEqual([...vorn].sort())
  const mehr = karte.getByRole('button', { name: / zeigen/ }); for (let i = 0; i < 9 && await mehr.count(); i++) await mehr.first().click()
  await expect(karte.getByRole('checkbox')).toHaveCount(anzahl)
  await expect(page.locator('main').getByText('RO-MM 123')).toHaveCount(da ? 1 : 0)
}

test('Auto und Kunde stilllegen und wieder aktivieren', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await zu(page, '#/kunden')
  const suche = page.getByLabel('Kunden und Fahrzeuge suchen')
  const zeile = page.locator('tr.klick', { hasText: 'RO-MM 123' })
  await suche.fill('Mustermann')
  const name = (await zeile.locator('td').nth(1).innerText()).trim()
  await zeile.click(); await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  const akte = page.url().split('#')[1]
  const auftraege = await page.getByText(/^AU-\d{4}-\d+/).count(); expect(auftraege).toBeGreaterThan(0)

  await sichtbar(page, true); await zu(page, '#' + akte)

  // Kunde stilllegen
  await page.getByRole('button', { name: 'Bearbeiten' }).first().click()
  await page.getByRole('dialog').getByLabel('Aktiv', { exact: true }).uncheck()
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Dieser Kunde ist stillgelegt')).toBeVisible()
  await expect(page.getByRole('button', { name: '+ Auftrag' })).toHaveCount(0)
  expect(await page.getByText(/^AU-\d{4}-\d+/).count()).toBe(auftraege)

  // Liste: weg, auf Wunsch wieder da
  await zu(page, '#/kunden'); await suche.fill(name)
  await expect(page.getByText('Kein Kunde und kein Auto gefunden')).toBeVisible()
  await page.getByLabel('auch stillgelegte').check()
  await expect(page.locator('tr.klick', { hasText: name })).toContainText('stillgelegt')

  // Auswahl für einen neuen Auftrag: weg
  await zu(page, '#/auftraege?neu=1')
  const dialog = page.getByRole('dialog'); await dialog.getByRole('textbox').first().fill(name)
  await page.waitForTimeout(800); await expect(dialog.getByRole('button', { name: new RegExp(name) })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await sichtbar(page, false)

  // Wieder aktivieren
  await zu(page, '#' + akte); await page.getByRole('button', { name: 'Wieder aktivieren' }).click()
  await expect(page.getByRole('button', { name: '+ Auftrag' })).toBeVisible()

  // Nur das Auto stilllegen: im Check-in nicht mehr zu finden
  await page.locator('tr', { hasText: 'RO-MM 123' }).first().click()
  await dialog.getByLabel('Aktiv', { exact: true }).uncheck(); await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('nicht mehr aktiv')).toBeVisible()
  await sichtbar(page, false)
  await page.setViewportSize({ width: 360, height: 780 }); await zu(page, '#/kunden')
  await expect(page.getByLabel('auch stillgelegte')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
