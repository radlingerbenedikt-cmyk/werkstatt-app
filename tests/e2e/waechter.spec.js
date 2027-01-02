// Plausi-Wächter schlägt fehlende Arbeiten vor: antippen, übernehmen, „Passt so“; am Handy lesbar
import { test, expect } from '@playwright/test'
const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })

test('Auftrag: Vorschlag antippen und übernehmen, „Passt so“ bleibt gemerkt; Rechnung zeigt, was noch fehlt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/#/auftraege?neu=1'); const d = page.getByRole('dialog', { name: 'Neuer Auftrag' }); await expect(d).toBeVisible({ timeout: 90000 })
  await d.getByRole('combobox', { name: 'Kunde *' }).fill('romm123'); await d.getByRole('option', { name: /RO-MM 123/ }).click(); await d.getByLabel('Kundenwunsch / Auftrag').fill('Wächter'); await d.getByRole('button', { name: 'Auftrag anlegen' }).click()
  await expect(page).toHaveURL(/#\/auftraege\/[0-9a-f-]{36}/); const w = page.getByRole('region', { name: 'Vorschläge vom Plausi-Wächter' }), zeilen = page.locator('#positionen .positionen-liste tbody tr, .positionen-liste tbody tr')
  const frei = async (name, preis) => {
    const n = await page.getByLabel('Bezeichnung', { exact: true }).count(); await page.getByRole('button', { name: '+ Freie Position' }).click(); await expect(page.getByLabel('Bezeichnung', { exact: true })).toHaveCount(n + 1)
    const b = page.getByLabel('Bezeichnung', { exact: true }).last(); await b.fill(name); await b.blur(); const p = page.getByLabel('Einzelpreis', { exact: true }).last(); await p.fill(preis); await p.blur()
  }
  await expect(w).toHaveCount(0)
  await frei('Bremsbeläge vorne', '60'); await expect(w.getByRole('button', { name: /Bremsen erneuern/ })).toContainText('1 Std.')
  await frei('Spurstangenkopf', '40'); const achse = w.getByRole('button', { name: /^Achsvermessung/ }); await expect(achse).toContainText('€')
  await expect(w.getByRole('button', { name: 'Übernehmen', exact: true })).toBeDisabled()
  await achse.click(); await w.getByRole('button', { name: /Bremsen erneuern/ }).click(); await expect(achse).toHaveAttribute('aria-pressed', 'true')
  await w.scrollIntoViewIfNeeded(); await bild(page, 'waechter')
  await page.setViewportSize({ width: 360, height: 780 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await w.scrollIntoViewIfNeeded(); await bild(page, 'waechter-handy'); await page.setViewportSize({ width: 1280, height: 900 })
  const vorher = await page.getByLabel('Bezeichnung', { exact: true }).count()
  await w.getByRole('button', { name: '2 übernehmen' }).click(); await expect(page.getByLabel('Bezeichnung', { exact: true })).toHaveCount(vorher + 2)
  await expect(w).toHaveCount(0)   // jetzt steht Arbeit nach Stunden da
  await frei('Reifen 205/55 R16', '80'); await expect(w).toHaveCount(0)   // freie Position ohne Warengruppe: nicht raten
  await page.reload(); await expect(zeilen.first()).toBeVisible({ timeout: 90000 }); await expect(w).toHaveCount(0)
})

test('„Passt so“ blendet den Vorschlag für diesen Auftrag dauerhaft aus', async ({ page }) => {
  await page.goto('/#/auftraege?neu=1'); const d = page.getByRole('dialog', { name: 'Neuer Auftrag' }); await expect(d).toBeVisible({ timeout: 90000 })
  await d.getByRole('combobox', { name: 'Kunde *' }).fill('romm123'); await d.getByRole('option', { name: /RO-MM 123/ }).click(); await d.getByLabel('Kundenwunsch / Auftrag').fill('Wächter 2'); await d.getByRole('button', { name: 'Auftrag anlegen' }).click()
  await expect(page).toHaveURL(/#\/auftraege\/[0-9a-f-]{36}/); await page.getByRole('button', { name: '+ Freie Position' }).click()
  const b = page.getByLabel('Bezeichnung', { exact: true }); await b.fill('Radlager hinten'); await b.blur()
  const w = page.getByRole('region', { name: 'Vorschläge vom Plausi-Wächter' }); await expect(w.getByRole('button', { name: /Radlager erneuern/ })).toBeVisible()
  await w.getByRole('button', { name: 'Passt so' }).click(); await expect(w).toHaveCount(0)
  await page.reload(); await expect(b).toHaveValue('Radlager hinten', { timeout: 90000 }); await page.waitForTimeout(800); await expect(w).toHaveCount(0)
})
