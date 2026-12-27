// Leiste unten mit Ziffern: drücken oder anklicken, nie aus einem Feld heraus und nie beim Scannen
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('Kurzbefehle: Ziffern, Klick, Felder, Fenster, Scanner, Abschalten', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const leiste = page.getByRole('navigation', { name: 'Kurzbefehle' }), druecke = (k) => page.keyboard.press(k)
  await expect(leiste).toBeVisible(); await expect(leiste.locator('[aria-current]')).toHaveText('1Übersicht')
  await druecke('3'); await expect(page).toHaveURL(/#\/plan$/); await expect(leiste.locator('[aria-current]')).toHaveText('3Terminplan')
  await page.waitForTimeout(400)
  await druecke('4'); const suche = page.getByRole('dialog', { name: 'Suche' }); await expect(suche).toBeVisible()
  await page.keyboard.type('12'); await page.waitForTimeout(500)
  await expect(suche.getByRole('textbox').or(suche.getByRole('combobox')).first()).toHaveValue('12'); await expect(page).toHaveURL(/#\/plan$/)
  await druecke('Escape'); await expect(suche).toHaveCount(0)

  // Neuer Auftrag öffnet das Fenster. Solange es offen ist, wirken die Ziffern nicht
  await page.waitForTimeout(400); await druecke('5')
  const neu = page.getByRole('dialog', { name: 'Neuer Auftrag' }); await expect(neu).toBeVisible()
  await neu.locator('h2').click(); await druecke('1'); await page.waitForTimeout(500); await expect(neu).toBeVisible()
  await druecke('Escape'); await expect(neu).toHaveCount(0); await expect(page).toHaveURL(/#\/auftraege/)

  // Scanner ohne Enter und schnell getippte Zahl: Seite bleibt
  await page.keyboard.type('4006381333931', { delay: 15 }); await page.waitForTimeout(500); await expect(page).toHaveURL(/#\/auftraege/)
  await leiste.getByRole('link', { name: 'Kunden' }).click(); await expect(page).toHaveURL(/#\/kunden$/)

  // Übersicht der Tasten, lesbar und ohne seitliches Blättern
  // Hier steht der Cursor schon im Suchfeld: Ziffer gehört ins Feld, Esc führt heraus, der Text bleibt
  const feld = page.locator('.main input:focus'); await expect(feld).toHaveCount(1); await page.keyboard.type('3'); await page.waitForTimeout(500)
  await expect(page).toHaveURL(/#\/kunden$/); await expect(feld).toHaveValue('3'); await druecke('Escape'); await expect(feld).toHaveCount(0)
  await page.waitForTimeout(400); await page.keyboard.press('?'); const hilfe = page.getByRole('dialog', { name: 'Kurzbefehle' }); await expect(hilfe).toContainText('Neuer Auftrag')
  await druecke('Escape'); await expect(hilfe).toHaveCount(0)
  for (const w of [1001, 1180, 1440]) {
    await page.setViewportSize({ width: w, height: 800 })
    expect(await leiste.evaluate((el) => ({ rand: el.scrollWidth <= el.clientWidth, zu: [...el.querySelectorAll('span')].filter((s) => s.scrollWidth > s.clientWidth).map((s) => s.textContent) })), `Breite ${w}`).toEqual({ rand: true, zu: [] })
  }
  expect((await new AxeBuilder({ page }).include('.tasten').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 390, height: 800 }); await expect(leiste).toBeHidden(); await page.setViewportSize({ width: 1280, height: 800 }); await expect(leiste).toBeVisible()
  await page.waitForTimeout(400)   // „?“ war gerade erst, zwei Tasten kurz nacheinander zählen als Scanner

  // Check-in: unten sitzen die großen Knöpfe, keine Ziffer führt mitten in der Annahme heraus
  await druecke('6'); await expect(page).toHaveURL(/#\/checkin/); await expect(leiste).toBeHidden()
  await druecke('Escape'); await druecke('1'); await page.waitForTimeout(500); await expect(page).toHaveURL(/#\/checkin/)
  await page.locator('.side').getByRole('link', { name: 'Vorgänge' }).click(); await expect(leiste).toBeVisible()

  // Abschalten gilt für Leiste und Tasten und bleibt gespeichert
  await druecke('9'); await expect(page).toHaveURL(/einstellungen/)
  await page.getByRole('checkbox', { name: /Kurzbefehle/ }).uncheck(); await expect(leiste).toHaveCount(0)
  await page.locator('h1').click(); await page.waitForTimeout(400); await druecke('1'); await page.waitForTimeout(500); await expect(page).toHaveURL(/einstellungen/)
  await page.reload(); await expect(page.locator('h1')).toBeVisible({ timeout: 120000 }); await expect(leiste).toHaveCount(0)
})
