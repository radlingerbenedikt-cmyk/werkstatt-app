// Aufträge zusammenführen, Chat löschen, Einwilligung im Portal, zweites Fenster, Beträge verbergen, Halle als Bild
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = async (page, name) => { if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/${name}.png` }) }
const breite = (page) => page.evaluate(() => document.documentElement.scrollWidth)

test('Zwei Aufträge zum selben Auto zusammenführen: Positionen kommen mit, der andere verweist', async ({ page }) => {
  await start(page); await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Doppelt'); await page.getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Fahrzeug' }).click(); await page.getByRole('dialog').getByLabel('Kennzeichen').fill('RO-ZZ 1'); await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  const kunde = page.url(), nummern = []
  for (const wunsch of ['Bremse quietscht', 'Inspektion']) {
    await page.goto(kunde); await page.getByRole('button', { name: '+ Auftrag' }).click()
    const d = page.getByRole('dialog'); await expect(d.getByLabel('Fahrzeug')).not.toHaveValue('')
    await d.getByLabel(/Kundenwunsch/).fill(wunsch); await d.getByRole('button', { name: /anlegen|Speichern/i }).last().click()
    await expect(page).toHaveURL(/#\/auftraege\/[0-9a-f-]{36}/); await expect(page.locator('h1')).toHaveText(/AU-\d+-\d+/); nummern.push(/AU-\d+-\d+/.exec(await page.locator('h1').innerText())[0])
    if (nummern.length === 1) {
      await page.getByRole('button', { name: 'Weitere Aktionen' }).click(); await page.getByRole('button', { name: /In Arbeit$/ }).first().click()
      await page.locator('.zusatz-karte').getByRole('button', { name: /^Alle \d+ zeigen/ }).click()
      await page.locator('.zusatz-karte').getByRole('button', { name: /Wasserablauf/ }).click(); await page.getByRole('button', { name: '1 in den Auftrag' }).click()
      await expect(page.locator('#positionen input[value="Wasserablauf gereinigt"]')).toHaveCount(1)
    }
  }
  const h = page.locator('.auftrag-zusammen'); await expect(h).toContainText(nummern[0]); await expect(h).toContainText('Bremse quietscht'); await bild(page, 'zusammen')
  await h.getByRole('button', { name: 'Hierher übernehmen' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Zusammenführen' }).click()
  await expect(page.locator('#positionen input[value="Wasserablauf gereinigt"]')).toHaveCount(1); await expect(h).toHaveCount(0)
  await expect(page.getByLabel(/Interne Notiz/)).toHaveValue(new RegExp(`Zusammengeführt mit ${nummern[0]}[\\s\\S]*Bremse quietscht`))
})

test('Kunden-Chat löschen: nur mit Grund und Bestätigung, danach leer und mit Vermerk', async ({ page }) => {
  await start(page); await zu(page, '#/kunden'); await page.getByPlaceholder(/Name/).first().fill('Mustermann'); await page.locator('tbody tr.klick', { hasText: 'Mustermann' }).first().click()
  await page.getByPlaceholder(/Nachricht an/).fill('Kommt weg'); await page.getByRole('button', { name: 'Senden', exact: true }).click(); await expect(page.locator('.blase', { hasText: 'Kommt weg' })).toBeVisible()
  await zu(page, '#/chat?r=kunden'); await page.locator('.gespraech', { hasText: 'Mustermann' }).first().click()
  await expect(page.locator('.blase').first()).toBeVisible()
  await page.getByRole('button', { name: 'Chat löschen …' }).click()
  const d = page.getByRole('dialog'), los = d.getByRole('button', { name: 'Endgültig löschen' }); await expect(los).toBeDisabled()
  await d.getByLabel('Grund').fill('Wunsch des Kunden'); await expect(los).toBeDisabled(); await d.getByRole('checkbox').check(); await bild(page, 'chat-loeschen')
  await los.click(); await expect(page.locator('.blase')).toHaveCount(0); await expect(page.getByText('Noch keine Nachrichten')).toBeVisible()
  await zu(page, '#/datenschutz'); await expect(page.getByText('Kunden-Chat gelöscht').first()).toBeVisible()
})

test('Portal: Einwilligung ist nie vorangekreuzt, Zurücknehmen geht genauso leicht, Werkstatt sieht den Nachweis', async ({ page }) => {
  await start(page); await zu(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /RO-MM 123/ }).first().click()
  await page.getByRole('group', { name: 'Ausgewählt' }).getByRole('button', { name: 'Kundenportal' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Ansehen/ }).click()
  await page.locator('.portal-einwilligung > summary').click()
  const teil = page.locator('.portal-einwilligung'), mail = teil.getByRole('checkbox', { name: /per E-Mail/ })
  await expect(teil).toBeVisible(); await expect(teil.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await mail.click(); await expect(mail).toBeChecked(); await expect(teil).toContainText('Seit ')
  await page.setViewportSize({ width: 360, height: 780 }); expect(await breite(page)).toBeLessThanOrEqual(360); await teil.scrollIntoViewIfNeeded(); await bild(page, 'portal-einwilligung')
  await page.reload(); await page.locator('.portal-einwilligung > summary').click({ timeout: 120000 }); await expect(mail).toBeChecked(); await mail.click(); await expect(mail).not.toBeChecked()
  await page.setViewportSize({ width: 1280, height: 800 }); await zu(page, '#/kunden'); await page.getByPlaceholder(/Name/).first().fill('Mustermann'); await page.locator('tbody tr.klick', { hasText: 'Mustermann' }).first().click()
  await expect(page.getByText(/Im Kundenportal angekreuzt/).first()).toBeVisible(); await expect(page.getByText(/^widerrufen /).first()).toBeVisible()
})

test('Halle als Bild und als Liste, Beträge verbergen', async ({ page }) => {
  await start(page); await page.getByRole('button', { name: 'Auswertung' }).click()
  await page.locator('.side').getByRole('button', { name: 'Beträge verbergen' }).click()
  await expect.poll(() => page.locator('.stat-value').first().evaluate((e) => getComputedStyle(e).filter)).toContain('blur'); await bild(page, 'betraege')
  await page.locator('.side').getByRole('button', { name: 'Beträge zeigen' }).click(); await expect(page.locator('.stat-value').first()).toHaveCSS('filter', 'none')
  await zu(page, '#/halle'); const plan = page.locator('.hallenplan'); await expect(plan.locator('.auto-oben').first()).toBeVisible(); await plan.scrollIntoViewIfNeeded(); await bild(page, 'halle-bild')
  await page.setViewportSize({ width: 360, height: 780 }); await page.locator('.halle-plan summary').click(); await expect(plan).toBeVisible(); expect(await breite(page)).toBeLessThanOrEqual(360); await plan.scrollIntoViewIfNeeded(); await bild(page, 'halle-bild-handy')
  await plan.getByRole('button', { name: 'Liste' }).click(); await expect(plan.locator('.auto-oben')).toHaveCount(0)
})
