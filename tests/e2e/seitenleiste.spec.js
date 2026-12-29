import { test, expect } from '@playwright/test'

const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Seitenleiste: Angebote, Aufträge und Rechnungen direkt, Gruppen klappen und bleiben gemerkt', async ({ page }) => {
  await start(page)
  const seite = page.locator('.side'), aktiv = seite.locator('a.active:not(.brand)'), gruppe = (n) => seite.getByRole('button', { name: new RegExp(`^${n}`) })
  for (const [n, adresse] of [['Angebote', /vorgaenge\?art=angebote/], ['Aufträge', /#\/auftraege/], ['Rechnungen', /#\/rechnungen/], ['Alle Vorgänge', /#\/vorgaenge$/]]) {
    await seite.getByRole('link', { name: n, exact: true }).click(); await expect(page).toHaveURL(adresse); await expect(aktiv).toHaveText([n])
  }
  await expect(gruppe('Geld')).toHaveAttribute('aria-expanded', 'false'); await expect(seite.getByRole('link', { name: 'Bank' })).toHaveCount(0)
  await gruppe('Geld').click(); await expect(seite.getByRole('link', { name: 'Bank' })).toBeVisible()
  await gruppe('Werkstatt').click(); await expect(seite.getByRole('link', { name: 'Leitstand' })).toHaveCount(0)
  await page.reload(); await expect(gruppe('Geld')).toHaveAttribute('aria-expanded', 'true', { timeout: 90000 }); await expect(gruppe('Werkstatt')).toHaveAttribute('aria-expanded', 'false')
  await geh(page, '#/leitstand'); await expect(aktiv).toHaveText(['Leitstand'])   // die Gruppe der offenen Seite geht von selbst auf
  await geh(page, '#/bank'); await expect(gruppe('Werkstatt')).toHaveAttribute('aria-expanded', 'false')
})

test('Auftrag am Computer: Reiter statt langer Seite, „Alles“ bleibt möglich', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege')
  await expect(page.locator('.auftrags-abschnitte h3, .auftrags-abschnitte h2').first()).toContainText('Abrechnen')
  await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  const block = (id) => page.locator(`[data-block="${id}"]`)
  await expect(block('positionen')).toBeVisible(); await expect(block('unfall')).toBeHidden(); await expect(block('fotos')).toBeHidden()
  await page.getByRole('button', { name: 'Auto & Kunde' }).click(); await expect(block('auftrag')).toBeVisible(); await expect(block('positionen')).toBeHidden()
  await page.waitForTimeout(400); await page.keyboard.press('t'); await expect(page.locator('input[data-taste="t"]')).toBeFocused(); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Fotos & Chat' }).click(); await page.waitForTimeout(400); await page.keyboard.press('e'); await expect(page.getByRole('dialog')).toContainText('Etikett'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Alles', exact: true }).click()
  for (const b of ['auftrag', 'positionen', 'teile', 'fotos']) await expect(block(b)).toBeVisible()
})

test('Ohne Umwege: vom laufenden Auftrag mit einem Klick zum Rechnungsentwurf, festgeschrieben wird nichts', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  await page.getByRole('button', { name: 'Fertig & Rechnung erstellen' }).click()
  await page.getByRole('button', { name: 'Alles Offene entfällt' }).click(); await page.getByRole('button', { name: 'Auto ist fertig' }).click()
  await expect(page).toHaveURL(/#\/rechnungen\/[0-9a-f-]{36}/); await expect(page.getByRole('heading', { name: 'Rechnung – Entwurf' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Festschreiben', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Auftrag AU-/ }).first().click(); await expect(page.locator('.page-sub, header, main').first()).toContainText('Fertig')
  await expect(page.getByRole('button', { name: 'Fertig & Rechnung erstellen' })).toHaveCount(0)
  // aus der Liste heraus
  await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasNotText: 'RO-MM 123' }).getByRole('button', { name: 'Abrechnen' }).first().click()   // welches Auto fertig ist, wechselt mit dem Datum
  await expect(page.getByRole('heading', { name: 'Rechnung – Entwurf' })).toBeVisible()
})
