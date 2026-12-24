// Fenster mit angefangenen Eingaben: Esc, ✕, Klick daneben und Zurück fragen nach. Ohne Eingaben geht es sofort zu
import { test, expect } from '@playwright/test'

test('Fenster: fragt nur nach, wenn Getipptes verloren ginge', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/kunden' })
  const neu = page.getByRole('button', { name: '+ Neuer Kunde' }), fenster = page.getByRole('dialog', { name: 'Neuer Kunde' }), frage = page.getByRole('dialog', { name: 'Eingaben verwerfen?' })
  const name = fenster.getByLabel('Nachname', { exact: false }).first(), daneben = () => page.mouse.click(8, 400)
  const wege = { Esc: () => page.keyboard.press('Escape'), Kreuz: () => fenster.getByRole('button', { name: 'Schließen' }).click(), Daneben: daneben, Zurueck: () => page.goBack() }

  for (const [weg, schliessen] of Object.entries(wege)) {
    await neu.click(); await expect(fenster).toBeVisible(); await schliessen(); await expect(fenster, `${weg}: leer`).toHaveCount(0); await expect(frage).toHaveCount(0)
    await neu.click(); await name.fill('Testmann'); await schliessen(); await expect(frage, `${weg}: getippt`).toBeVisible()
    await frage.getByRole('button', { name: 'Weiter bearbeiten' }).click(); await expect(frage).toHaveCount(0); await expect(name).toHaveValue('Testmann')
    await page.waitForTimeout(400)   // der Merker im Verlauf wird neu gesetzt
    await schliessen(); await expect(frage, `${weg}: zweites Mal`).toBeVisible(); await frage.getByRole('button', { name: 'Verwerfen' }).click(); await expect(fenster).toHaveCount(0); await expect(page).toHaveURL(/#\/kunden$/)
  }
  // Wieder leer geräumt: nichts zu verlieren. Esc in der Nachfrage heißt weiter bearbeiten
  await neu.click(); await name.fill('X'); await name.fill(''); await page.keyboard.press('Escape'); await expect(fenster).toHaveCount(0)
  await neu.click(); await name.fill('X'); await page.keyboard.press('Escape'); await expect(frage).toBeVisible(); await page.keyboard.press('Escape'); await expect(frage).toHaveCount(0); await expect(fenster).toBeVisible()
  // „Abbrechen“ ist eindeutig, da wird nicht nachgefragt
  await fenster.getByRole('button', { name: 'Abbrechen' }).click(); await expect(fenster).toHaveCount(0); await expect(frage).toHaveCount(0)
})

test('Fenster: Kreuze der Durchsicht zählen mit, Suchfelder nicht', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const frage = page.getByRole('dialog', { name: 'Eingaben verwerfen?' })
  await page.evaluate(() => { location.hash = '#/auftraege?neu=1' })
  const auftrag = page.getByRole('dialog', { name: 'Neuer Auftrag' }); await auftrag.getByRole('combobox', { name: 'Kunde' }).fill('Beisp')
  await page.keyboard.press('Escape'); await expect(auftrag).toHaveCount(0); await expect(frage).toHaveCount(0)

  await page.locator('tr.klick').first().click()
  const karte = page.locator('.card', { has: page.getByRole('heading', { name: 'Durchsicht', exact: true }) }).first()
  await karte.getByRole('button', { name: /durchsehen|ankreuzen|prüfen|ändern|starten|ergänzen/i }).first().click()
  const d = page.getByRole('dialog', { name: 'Durchsicht' }); await expect(d).toBeVisible()
  await page.keyboard.press('Escape'); await expect(d).toHaveCount(0)
  await karte.getByRole('button', { name: /durchsehen|ankreuzen|prüfen|ändern|starten|ergänzen/i }).first().click()
  await d.locator('.pruef-kreuze button[aria-pressed="false"]').first().click()
  await page.keyboard.press('Escape'); await expect(frage).toBeVisible(); await frage.getByRole('button', { name: 'Weiter bearbeiten' }).click(); await expect(d).toBeVisible()
})
