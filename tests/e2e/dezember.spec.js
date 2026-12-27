// Rückmeldungen vom 25.12.: Suche im Check-in, Portal-Link, Protokoll, Stempelzeiten
import { test, expect } from '@playwright/test'
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }

test('Check-in: nach der Wahl neu suchen, Kunde ohne Auto, nichts gefunden', async ({ page }) => {
  await start(page)
  await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Ohneauto'); await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('heading', { name: 'Ohneauto' })).toBeVisible()
  await zu(page, '#/checkin')
  const feld = page.getByLabel('Kennzeichen oder Name'), treffer = page.locator('.trefferliste button')
  await feld.fill('RO-AB 456'); await treffer.first().click(); await expect(page.getByRole('button', { name: 'ändern' })).toBeVisible()
  await feld.fill('RO'); await expect(treffer.first()).toBeVisible()
  await treffer.first().click()   // lädt noch: weitertippen zählt mehr
  await feld.fill('Ohneauto'); await expect(treffer).toHaveText(/noch ohne Auto/)
  await feld.fill('gibtsnicht77'); await expect(page.getByText(/Nichts gefunden zu/)).toBeVisible()
})

test('Portal-Link gehört immer dem geöffneten Kunden', async ({ page }) => {
  await start(page)
  const link = async (name) => {
    await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
    await page.getByLabel('Nachname').fill(name); await page.getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await page.getByRole('button', { name: 'Erstellen und senden' }).click()
    const t = await page.getByRole('dialog').locator('textarea').inputValue()
    await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click()
    await expect(page.locator('.mono').filter({ hasText: '#/portal/' })).toHaveText(/portal/)
    const auf = await page.locator('.mono').filter({ hasText: '#/portal/' }).innerText()
    expect(t).toContain(auf.trim()); return { auf: auf.trim(), url: page.url() }
  }
  const a = await link('Portaleins'), b = await link('Portalzwei')
  expect(a.auf).not.toBe(b.auf)
  // Angefangene Nachricht bleibt beim Wechsel nicht im Feld des nächsten Kunden stehen
  await page.getByPlaceholder(/Nachricht an/).fill('nur für zwei')
  await page.evaluate((u) => { location.href = u }, a.url)
  await expect(page.getByRole('heading', { name: 'Portaleins' })).toBeVisible()
  await expect(page.getByPlaceholder(/Nachricht an/)).toHaveValue('')
  await expect(page.locator('.mono').filter({ hasText: '#/portal/' })).toHaveText(a.auf)
})

test('Neuer Auftrag: das einzige Auto ist gleich gewählt', async ({ page }) => {
  await start(page); await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Eineinziges'); await page.getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Fahrzeug' }).click()
  await page.getByRole('dialog').getByLabel('Kennzeichen').fill('RO-EA 1'); await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Auftrag' }).click()
  await expect(page.getByRole('dialog').getByLabel('Fahrzeug')).not.toHaveValue('')
})

test('Fahrzeug: HU als Monat, Datum frei getippt, km-Datum von selbst, FIN-Prüfziffer', async ({ page }) => {
  await start(page); await page.setViewportSize({ width: 360, height: 780 })
  await zu(page, '#/kunden'); await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
  await page.getByLabel('Nachname').fill('Eingabe'); await page.getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('button', { name: '+ Fahrzeug' }).click()
  const d = page.getByRole('dialog'), feld = (n) => d.getByLabel(n)
  await feld('Kennzeichen').fill('RO-EI 7'); await feld(/^FIN/).fill('A1BS31Z0430336179'); await expect(d.getByText(/Prüfziffer 4/)).toBeVisible()
  await feld('Erstzulassung').fill('31.2.18'); await feld('Nächste HU').click(); await expect(d.getByText(/Bitte ein Datum/)).toBeVisible()
  await d.getByRole('button', { name: 'Speichern' }).click(); await expect(page.getByText(/ist kein Datum/)).toBeVisible()
  await feld('Erstzulassung').fill('010318'); await feld('Nächste HU').fill('1129'); await feld(/^km-Stand$/).fill('54321')
  await expect(feld('Erstzulassung')).toHaveValue('01.03.2018')
  await expect(feld('Nächste HU')).toHaveValue('11/2029')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await d.getByRole('button', { name: 'Speichern' }).click(); await expect(d).toHaveCount(0)
  await expect(page.getByText('11/2029').first()).toBeVisible()
  await page.locator('tr.klick').getByText('RO-EI 7').first().click()
  const heute = await page.evaluate(() => new Date().toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }))
  await expect(feld(/^km-Stand vom/)).toHaveValue(heute); await expect(feld('Nächste HU')).toHaveValue('11/2029')
})

test('Einstellungen: IBAN in Vierergruppen und geprüft, BIC groß', async ({ page }) => {
  await start(page); await zu(page, '#/einstellungen')
  const iban = page.getByLabel(/^IBAN/), bic = page.getByLabel(/^BIC/)
  await iban.fill('de89370400440532013001'); await bic.fill('cobadeffxxx'); await iban.click()
  await expect(bic).toHaveValue('COBADEFFXXX'); await expect(page.getByText(/Diese IBAN stimmt nicht/)).toBeVisible()
  await iban.fill('de89370400440532013000'); await bic.click(); await expect(iban).toHaveValue('DE89 3704 0044 0532 0130 00')
  await expect(page.getByText(/Diese IBAN stimmt nicht/)).toHaveCount(0)
})

test('Freigabe: Textbaustein, mehrere zusammen, alle Wege, erneut anfragen', async ({ page }) => {
  await start(page); await page.setViewportSize({ width: 360, height: 780 })
  await zu(page, '#/auftraege'); await page.locator('tr.klick', { hasText: /in Arbeit/i }).filter({ hasText: /RO-[A-Z]{1,2} \d/ }).first().click()
  const d = page.getByRole('dialog'), text = `Test ${Date.now()}`
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: '+ Freigabe anfragen' }).click()
    if (n === 1) { await d.getByLabel('Befund aus der Durchsicht').selectOption('oel'); await expect(d.getByLabel('Was ist zu tun?')).not.toHaveValue('') }
    await d.getByLabel('Was ist zu tun?').fill(`${text} ${n}`); await d.getByLabel('Preis netto (€)').fill('100')
    await d.getByRole('button', { name: 'Anfrage erstellen' }).click()
    await expect(d.locator('textarea')).toHaveValue(new RegExp(`${text} ${n}[\\s\\S]*#/freigabe/`))
    await d.getByRole('button', { name: 'Abbrechen' }).click()
  }
  await page.getByRole('button', { name: /^Alle \d+ zusammen senden$/ }).click()
  const t = await d.locator('textarea').inputValue(); expect(t).toContain(`${text} 1`); expect(t).toContain(`${text} 2`)
  await expect(d.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/49\d+\?text=/)
  await expect(d.getByRole('link', { name: 'Telegram' })).toHaveAttribute('href', /^https:\/\/t\.me\/\+49\d+\?text=/)
  await expect(d.getByRole('link', { name: 'Signal' })).toHaveAttribute('href', /^https:\/\/signal\.me\/#p\/\+49\d+$/)
  await expect(d.getByRole('button', { name: 'Text kopieren' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await d.getByRole('button', { name: 'Abbrechen' }).click()
  const zeile = page.locator('.freigabe-zeile', { hasText: `${text} 1` })
  await zeile.getByRole('button', { name: 'Zurückziehen' }).click()
  await zeile.getByRole('button', { name: 'Neu anfragen' }).click()
  await expect(d.getByLabel('Was ist zu tun?')).toHaveValue(`${text} 1`); await expect(d.getByLabel('Preis netto (€)')).toHaveValue('100')
  await d.getByRole('button', { name: 'Anfrage erstellen' }).click(); await d.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(zeile).toHaveCount(2)   // die alte bleibt mit ihrem Stand stehen
})

test('Check-in: nur Mängel antippen, Profil unter 2,5 rot, ohne Preis keine Summe, Anfrage gleich senden', async ({ page }) => {
  await start(page); await page.setViewportSize({ width: 360, height: 780 })
  await zu(page, '#/checkin'); await page.getByRole('button', { name: 'Ausführlich', exact: true }).click()
  await page.getByLabel('Kennzeichen oder Name').fill('RO-AB 456'); await page.locator('.trefferliste button').first().click()
  await expect(page.getByRole('button', { name: 'ändern' })).toBeVisible()
  const weiter = () => page.getByRole('button', { name: 'Weiter →' }).click()
  await weiter(); await page.getByLabel(/^km-Stand/).fill('999222'); await weiter()
  const mm = page.getByLabel(/^Profil .* in mm$/).first()
  if (!await mm.isVisible()) await page.locator('.pruef-titel', { hasText: /Reifen/ }).click()
  await mm.fill('2,4'); await expect(page.locator('.pruef-kachel.jetzt')).toHaveCount(1)
  await page.getByRole('button', { name: /^✓ Angesehen: übrige \d+ in Ordnung$/ }).click()
  await expect(page.getByRole('button', { name: /^✓ Angesehen/ })).toHaveCount(0)
  await expect(page.getByText('Aufgefallen (1)')).toBeVisible()   // der Mangel bleibt
  await weiter(); await page.getByLabel('Kundenwunsch').fill('Dezember E2E')
  const angebot = page.locator('.angebot-zeile').filter({ hasText: 'jetzt nötig' }).first(), preis = angebot.getByLabel(/^Preis/)
  await preis.fill(''); await angebot.getByRole('button', { name: /Ja, machen/ }).click()
  await expect(page.locator('.angebot-summe')).toContainText('Ein Preis fehlt noch'); await expect(page.locator('.angebot-summe')).not.toContainText('€')
  await preis.fill('300'); await expect(page.locator('.angebot-summe')).toContainText('300,00')
  await angebot.getByRole('button', { name: 'Überlegt noch' }).click(); await weiter()
  const c = page.locator('canvas.unterschrift'); await c.scrollIntoViewIfNeeded(); const r = await c.boundingBox()
  await page.mouse.move(r.x + 40, r.y + 60); await page.mouse.down(); await page.mouse.move(r.x + 160, r.y + 100); await page.mouse.move(r.x + 220, r.y + 40); await page.mouse.up()
  await page.getByRole('checkbox').check(); await page.getByRole('button', { name: /Annehmen/ }).click()
  await page.getByRole('button', { name: 'Anfrage jetzt senden' }).click()
  await expect(page.getByRole('dialog').locator('textarea')).toHaveValue(/#\/freigabe\//)
})
