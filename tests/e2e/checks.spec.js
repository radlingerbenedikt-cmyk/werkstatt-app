// Benannter Check in der Werkstatt: nur seine Punkte, vollständig erst mit allen, Prüfbericht als PDF.
import { test, expect } from '@playwright/test'

test('Winter-Check am Auftrag mit Prüfbericht', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  await page.evaluate(() => { location.hash = '#/auftraege' })
  await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click()
  await page.getByRole('heading', { name: 'Durchsicht', exact: true }).waitFor({ state: 'attached' })
  const karte = page.locator('.card', { has: page.getByRole('heading', { name: 'Durchsicht', exact: true }) })
  await karte.getByRole('button', { name: /Auto durchsehen|Weiter prüfen/ }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Winter-Check' }).click()
  await expect(d.getByRole('group', { name: 'Batterie', exact: true })).toHaveCount(0)      // noch zugeklappt
  await expect(d.getByRole('button', { name: /^Innen und Kofferraum/ })).toHaveCount(0)       // gehört nicht zum Check
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  const rest = d.getByRole('button', { name: '✓ Rest geprüft, in Ordnung' })
  for (let i = 0; i < 5 && await rest.count(); i++) await rest.first().click()
  await expect(d.getByRole('status')).toHaveText('✓ Check vollständig')
  await d.getByRole('button', { name: /^Unter der Haube/ }).click()
  await d.getByRole('button', { name: 'Batterie: jetzt' }).click()
  // Der große Check umfasst mehr und ist deshalb noch offen
  await d.getByRole('button', { name: 'Gebrauchtwagen-Check' }).click(); await expect(d.getByRole('status')).toHaveText(/\d+ von 31 Punkten geprüft/)
  await d.getByRole('button', { name: /^Speichern/ }).click()
  await d.getByRole('button', { name: 'Später' }).click()
  await expect(karte.getByText('✓ Winter-Check')).toBeVisible(); await expect(karte.getByText('✓ Gebrauchtwagen-Check')).toHaveCount(0)
  await karte.getByRole('button', { name: 'Prüfbericht' }).click()
  await expect(page.locator('canvas.pdf-seite')).toHaveCount(1)
})
