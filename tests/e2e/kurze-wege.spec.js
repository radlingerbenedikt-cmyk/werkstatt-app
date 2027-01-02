// Weniger Klicks: Kennzeichen überall, Lupe, „Muss heute“, Kontakt am Handy, Check-in springt zum leeren Feld
import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/#/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })
const quer = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test('Kennzeichen wählt Kunde und Auto: Auftrag, Rechnung, Reifenhotel, Leihwagen; Kundenliste mit einem Feld', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await start(page)
  for (const [weg, knopf] of [['#/auftraege?neu=1'], ['#/rechnungen', /Neue Rechnung/], ['#/reifenhotel', /inlagern/]]) {
    await geh(page, weg); if (knopf) await page.getByRole('button', { name: knopf }).first().click()
    const d = page.getByRole('dialog'), feld = d.getByRole('combobox', { name: 'Kunde *' }); await feld.click(); await feld.fill('romm123')
    const t = d.getByRole('option', { name: /RO-MM 123/ }); await expect(t, weg).toContainText('Max Mustermann'); await t.click()
    await expect(feld).toHaveValue(/Max Mustermann/); await expect(d.getByLabel('Fahrzeug', { exact: true }).locator('option:checked'), weg).toContainText('RO-MM 123')
    if (weg.includes('auftr')) await bild(page, 'auftrag-kennzeichen')
    await feld.click(); await feld.fill('Mustermann'); await expect(d.getByRole('option', { name: /^Max Mustermann/ })).toBeVisible()   // Name geht weiter
    await page.goto('/#/'); await page.reload(); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 })
  }
  await geh(page, '#/kunden'); const suche = page.getByLabel('Kunden und Fahrzeuge suchen'); await suche.fill('ro-mm 123')
  await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody tr')).toContainText('RO-MM 123'); await bild(page, 'kunden-suche'); await suche.press('Enter'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Mustermann')
})

test('Heute zu tun: zuerst was heute sein muss, der Rest zugeklappt mit Zahl', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await start(page)
  const k = page.locator('.heute-karte'); await expect(k.getByRole('heading', { name: 'Muss heute' })).toBeVisible()
  const rest = k.getByRole('button', { name: /^Wenn Zeit ist \(\d+\)/ }), n = Number((await rest.innerText()).match(/\d+/)[0]), da = await k.locator('li').count(); await bild(page, 'heute')
  await rest.click(); await expect(k.locator('li')).toHaveCount(da + n); await expect(rest).toHaveAttribute('aria-expanded', 'true')
})

test('Handy: Lupe auf jeder Seite, Kontakt knapp, Aufträge unten', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await start(page)
  await expect(page.locator('.mobil-leiste')).toContainText('Aufträge')
  for (const s of ['#/kunden', '#/auftraege', '#/plan', '#/lager', '#/einstellungen', '#/halle']) {
    await geh(page, s); const l = page.locator('.seiten-lupe:visible'); await expect(l, s).toHaveCount(1); const b = await l.boundingBox(); expect(b.width).toBeGreaterThanOrEqual(44); expect(await quer(page), s).toBeLessThanOrEqual(0)
    const h = await page.getByRole('heading', { level: 1 }).first().evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right }); expect(h, s).toBeLessThanOrEqual(b.x + 1)
  }
  await bild(page, 'lupe-halle'); await page.locator('.seiten-lupe:visible').click(); await page.getByLabel('Suchbegriff').fill('RO-MM 123'); await page.locator('.suche-treffer', { hasText: 'RO-MM 123' }).first().click()
  await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).first().click()
  const k = page.locator('.kontakt-knoepfe:visible').first(); await expect(k.getByRole('link', { name: 'Anrufen' })).toBeVisible(); await expect(k.getByRole('link', { name: 'Signal' })).toHaveCount(0); await bild(page, 'auftrag-handy')
  await k.getByRole('button', { name: 'Mehr' }).click(); await expect(k.getByRole('link', { name: 'Signal' })).toBeVisible(); await expect(k.getByRole('button', { name: 'E-Mail' })).toBeVisible()
})

test('Check-in am Handy: fehlt etwas, springt er zum Feld und „Weiter“ bleibt frei', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await start(page); await geh(page, '#/checkin')
  await page.getByRole('button', { name: /[Nn]euer? Kunde|[Nn]eu anlegen/ }).first().click(); const weiter = page.getByRole('button', { name: 'Weiter →' }); await weiter.click()
  await expect(page.locator('.toast.err')).toContainText('Name des Kunden fehlt'); await expect(page.getByLabel('Nachname')).toBeFocused(); await bild(page, 'checkin-fehlt')
  const t = await page.locator('.toast.err').last().boundingBox(), w = await weiter.boundingBox(); expect(t.y + t.height).toBeLessThan(200); expect(w.y).toBeGreaterThan(600)
  await page.keyboard.type('Testfrau'); await weiter.click(); await expect(page.getByLabel('Kennzeichen', { exact: true })).toBeFocused()
})
