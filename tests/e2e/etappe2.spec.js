// Etappe 2: Team, Arbeitszeit und Nachweise in der Demo.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => (process.env.BILD ? page.screenshot({ path: `${process.env.BILD}/e2-${n}.png`, fullPage: true }) : null)
async function start(page) {
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await page.setViewportSize({ width: 360, height: 780 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  return { fehler, pruefe: async (n) => { await page.waitForTimeout(500)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), n).toBeLessThanOrEqual(360); await bild(page, n)
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => `${n} ${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([]) } }
}

test('Team: nicht da, Kommen und Gehen, Arbeitszeitkonto am schmalen Handy', async ({ page }) => {
  const { fehler, pruefe } = await start(page), fenster = page.getByRole('dialog')
  await gehe(page, '#/plan'); await expect(page.locator('.nicht-da')).toContainText('Anna Winkler'); await pruefe('plan')
  await gehe(page, '#/team'); await page.getByRole('button', { name: '+ Eintragen' }).click(); await fenster.getByLabel('Mitarbeiter').selectOption({ label: 'Stefan Berger' }); await pruefe('eintragen')
  await fenster.getByRole('button', { name: 'Eintragen' }).click(); await expect(fenster).toHaveCount(0); await expect(page.getByRole('button', { name: /^Stornieren: Stefan Berger/ })).toBeVisible(); await pruefe('nicht-da')
  await page.getByRole('button', { name: /^Stornieren: Stefan Berger/ }).click(); await fenster.getByRole('button', { name: 'Eintrag stornieren' }).click(); await expect(page.getByRole('button', { name: /^Stornieren: Stefan Berger/ })).toHaveCount(0)
  await gehe(page, '#/stempeluhr'); await page.getByRole('button', { name: 'Kommen', exact: true }).click(); await expect(page.getByText(/Du bist da seit/)).toBeVisible(); await pruefe('stempeluhr')
  await page.getByRole('button', { name: 'Gehen', exact: true }).click(); await expect(page.getByText('Du bist gerade nicht eingetragen.')).toBeVisible()
  await gehe(page, '#/team?r=zeit'); await page.getByRole('button', { name: /^Lukas Sommer/ }).click(); await expect(page.getByText(/38 Stunden pro Woche/)).toBeVisible(); await pruefe('konto')
  await page.getByRole('button', { name: 'Sollstunden', exact: true }).click(); await fenster.getByLabel('Fr', { exact: true }).fill('8'); await expect(fenster.getByText('Zusammen 40 Stunden')).toBeVisible(); await pruefe('soll')
  await fenster.getByRole('button', { name: 'Speichern' }).click(); await expect(page.getByText(/40 Stunden pro Woche/)).toBeVisible()
  expect(fehler).toEqual([])
})

test('Nachweise: prüfen, ausgeben, unterweisen, unterschreiben und entsorgen am schmalen Handy', async ({ page }) => {
  const { fehler, pruefe } = await start(page), fenster = page.getByRole('dialog'), zeile = (t) => page.locator('.nachweis-liste > li').filter({ hasText: t })
  await page.getByRole('button', { name: /^Noch \d+ zeigen/ }).first().click(); await expect(page.getByText(/Prüfung oder Nachweis fällig/)).toBeVisible()
  await gehe(page, '#/nachweise'); await expect(zeile('Hebebühne 1')).toContainText('in 12 Tagen fällig'); await pruefe('geraete')
  await page.getByRole('button', { name: 'Prüfung eintragen: Hebebühne 1' }).click(); await fenster.getByLabel('Ergebnis').selectOption('mangel'); await fenster.getByLabel('Geprüft von').fill('Prüfdienst'); await fenster.getByRole('button', { name: 'Eintragen' }).click()
  await expect(page.getByText('Bitte eintragen: welcher Mangel.')).toBeVisible(); await fenster.getByLabel('Welcher Mangel?').fill('Tragarm wackelt'); await pruefe('pruefung'); await fenster.getByRole('button', { name: 'Eintragen' }).click(); await expect(zeile('Hebebühne 1')).toContainText('gesperrt')
  await page.getByRole('button', { name: 'Prüfung eintragen: Hebebühne 1' }).click(); await fenster.getByLabel('Ergebnis').selectOption('ok'); await fenster.getByLabel('Geprüft von').fill('Prüfdienst'); await fenster.getByRole('button', { name: 'Eintragen' }).click(); await expect(zeile('Hebebühne 1')).toContainText('in Ordnung')
  await page.getByRole('button', { name: '+ Gerät' }).click(); await fenster.getByLabel('Gerät').fill('Leiter'); await fenster.getByLabel('Monate zwischen Prüfungen').fill('12'); await fenster.getByRole('button', { name: 'Speichern' }).click(); await expect(zeile('Leiter')).toContainText('kein Termin')
  await page.getByRole('button', { name: 'Werkzeugausgabe' }).click(); await expect(zeile('Drehmomentschlüssel')).toContainText('bei Lukas Sommer'); await page.getByLabel('Wer bekommt Diagnosetester?').selectOption({ label: 'Anna Winkler' }); await page.getByRole('button', { name: 'Ausgeben: Diagnosetester' }).click(); await expect(zeile('Diagnosetester')).toContainText('bei Anna Winkler'); await pruefe('werkzeug')
  await page.getByRole('button', { name: 'Zurück: Diagnosetester' }).click(); await fenster.getByRole('button', { name: 'Ja, alles in Ordnung' }).click(); await expect(zeile('Diagnosetester')).toContainText('zuletzt Anna Winkler')
  await page.getByRole('button', { name: 'Unterweisungen' }).click(); await page.getByRole('button', { name: 'Lukas Sommer unterschreibt' }).click()
  const f = fenster.locator('canvas'); await f.scrollIntoViewIfNeeded(); const b = await f.boundingBox(); await page.mouse.move(b.x + 40, b.y + 60); await page.mouse.down(); await page.mouse.move(b.x + 160, b.y + 100, { steps: 5 }); await page.mouse.up(); await pruefe('unterschrift')
  await fenster.getByRole('button', { name: 'Unterschrift speichern' }).click(); await expect(page.getByText('✓ Lukas Sommer')).toBeVisible()
  await page.getByRole('button', { name: '+ Unterweisung' }).click(); await fenster.getByLabel('Thema').fill('Brandschutz'); await fenster.getByLabel('Unterwiesen durch').fill('Stefan'); await fenster.getByLabel('Anna Winkler').check(); await pruefe('unterweisung'); await fenster.getByRole('button', { name: 'Anlegen' }).click(); await expect(zeile('Brandschutz')).toContainText('Anna Winkler unterschreibt')
  await page.getByRole('button', { name: 'Mitarbeiter', exact: true }).click(); await page.getByRole('button', { name: '+ Nachweis' }).click(); await fenster.getByLabel('Mitarbeiter').selectOption({ label: 'Lukas Sommer' }); await fenster.getByLabel('Nachweis', { exact: true }).fill('Hochvolt-Qualifikation'); await fenster.getByLabel('Gültig bis').fill('2020-01-01'); await fenster.getByRole('button', { name: 'Speichern' }).click(); await expect(zeile('Lukas Sommer')).toContainText('überfällig'); await pruefe('mitarbeiter')
  await page.getByRole('button', { name: 'Entsorgung & Kältemittel' }).click(); await page.getByRole('button', { name: '+ Entsorgung' }).click(); await fenster.getByLabel('Was?').fill('Altöl'); await fenster.getByLabel('Menge').fill('20,5'); await fenster.getByLabel('Einheit').selectOption('l'); await fenster.getByRole('button', { name: 'Eintragen' }).click()
  await expect(page.getByText(/Altöl: 200,5 l abgegeben/)).toBeVisible(); await pruefe('entsorgung')
  expect(fehler).toEqual([])
})
