// Karten ohne Maus verschieben: Leertaste, Pfeile, Enter, Esc
import { test, expect } from '@playwright/test'
const gehe = async (page, pfad) => { await page.evaluate((h) => { location.hash = h }, '#' + pfad); await expect(page.locator('.laden')).toHaveCount(0) }

test('Tastatur: Auto auf andere Bühne, Termin auf andere Zeit, Abbrechen ändert nichts', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '/halle')
  const brett = page.getByRole('group', { name: 'Bühnen' }), b1 = brett.getByRole('region', { name: 'Bühne 1' }), b2 = brett.getByRole('region', { name: 'Bühne 2' })
  const karte = b1.locator('.buehnen-auto', { hasText: 'RO-MM 123' }), ansage = page.locator('#zug-ansage')
  await karte.focus()
  await page.keyboard.press('Space'); await expect(ansage).toHaveText('RO-MM 123: Bühne 1')
  await page.keyboard.press('ArrowRight'); await expect(b2).toHaveClass(/ueber/); await expect(ansage).toHaveText('RO-MM 123: Bühne 2')
  await page.keyboard.press('Escape')
  await expect(b2).not.toHaveClass(/ueber/); await expect(karte).toBeVisible(); await expect(page.locator('.zug-bild')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/halle$/)                             // Anheben ist kein Klick
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter')
  await expect(b2).toContainText('RO-MM 123')
  await expect(b2.locator('.buehnen-auto')).toBeFocused()                // Fokus folgt der Karte
  await page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click()
  await expect(b1).toContainText('RO-MM 123')

  // Terminplan: von „Ohne Platz“ auf eine Bühne, dann eine Stufe später
  await gehe(page, '/plan')
  const los = page.locator('.plan-karte').first(), kz = await los.locator('b').innerText()
  await los.focus(); await page.keyboard.press('Space')
  const spalte = page.locator('.plan-spalte').first(), schild = page.locator('.zug-schild small')
  for (let i = 0; i < 6 && !/ueber/.test(await spalte.getAttribute('class')); i++) await page.keyboard.press('Tab')
  await expect(schild).toContainText('Bühne 1, ')
  const zeit = async () => (await schild.innerText()).match(/\d\d:\d\d/)[0], vorher = await zeit()
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown')
  const nachher = await zeit(); expect(nachher > vorher).toBe(true)
  await page.keyboard.press('Enter')
  await expect(spalte.locator('.plan-block', { hasText: kz })).toContainText(nachher)
  // Enter ohne Anheben öffnet weiterhin
  await spalte.locator('.plan-block', { hasText: kz }).focus(); await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('Tastatur: Dialog fängt den Fokus, Tab bleibt drin, Schließen führt zurück, Kunde ohne Maus wählbar', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '/auftraege')
  const dialog = page.getByRole('dialog'), drin = () => dialog.last().evaluate((d) => d.contains(document.activeElement))
  const neu = page.getByRole('button', { name: '+ Neuer Auftrag' })
  await neu.focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect.poll(drin).toBe(true)
  const n = await dialog.evaluate((d) => d.querySelectorAll('a[href], button, input, select, textarea').length)
  for (const taste of ['Tab', 'Shift+Tab']) for (let i = 0; i < n + 3; i++) { await page.keyboard.press(taste); expect(await drin(), `${taste} ${i}`).toBe(true) }
  // Kunde nur mit Tasten: tippen, Pfeil, Enter
  const kunde = dialog.getByRole('combobox', { name: 'Kunde' })
  await kunde.focus(); await page.keyboard.type('Beispiel')
  await expect(dialog.getByRole('option', { name: /Beispiel/ }).first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator('.search-select li[aria-selected=true]')).toHaveText(/Beispiel/)
  await page.keyboard.press('Escape'); await expect(dialog).toBeVisible(); await expect(dialog.locator('.search-select li[aria-selected=true]')).toHaveCount(0)
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible(); await expect(dialog.locator('.search-select li')).toHaveCount(0); await expect(kunde).toHaveValue(/Beispiel/)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0); await expect(neu).toBeFocused()

  // Suche und Rückfrage genauso
  await page.keyboard.press('/')
  await expect(page.getByLabel('Suchbegriff')).toBeFocused()
  await page.keyboard.press('Shift+Tab'); expect(await drin()).toBe(true)
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(neu).toBeFocused()
})

test('Tastatur: Teil wählen und dem Auftrag zuordnen, Zeile mit Enter öffnen, Datumsfeld zeigt den Fokus', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '/teile-zuordnen')
  const karte = page.locator('.teil-karte').first(), ziel = page.locator('.auftrag-ziel:focus')
  await karte.focus(); await page.keyboard.press('Enter')
  await expect(karte).toHaveClass(/gewaehlt/); await expect(ziel).toHaveCount(1)
  await page.keyboard.press('Enter')
  const meldung = page.locator('.zuordnung-popup')
  await expect(meldung).toContainText('hinzugefügt zu')
  await meldung.getByRole('button', { name: 'Rückgängig' }).focus(); await page.keyboard.press('Enter')
  await expect(page.getByText('Zuordnung zurückgenommen')).toBeVisible()

  await gehe(page, '/auftraege')
  const zeile = page.locator('tr.klick').first()
  await zeile.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab')
  await expect(zeile).toBeFocused(); await expect(zeile).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter'); await expect(page).toHaveURL(/#\/auftraege\/[0-9a-f-]{36}/)

  await gehe(page, '/plan')
  const tag = page.locator('main input[type=date]').first()
  await tag.focus(); await page.keyboard.press('Tab')
  await expect.poll(() => tag.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none')
})
