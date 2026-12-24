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
