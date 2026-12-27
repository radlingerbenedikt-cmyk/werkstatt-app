import { test, expect } from '@playwright/test'
const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const breit = (page) => page.evaluate(() => document.documentElement.scrollWidth)
const bild = (page, n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png`, fullPage: true })

test('Kundenportal: Ansicht einstellen, der Kunde sieht sie, alle Ansichten passen aufs Handy', async ({ page }) => {
  await start(page); await geh(page, '#/einstellungen?b=kunden')
  const wahl = page.getByRole('radiogroup', { name: 'Ansicht des Kundenportals' }); await expect(wahl.getByRole('radio')).toHaveCount(4)
  await expect(wahl.getByRole('radio', { name: /Klassisch/ })).toBeChecked(); await wahl.getByRole('radio', { name: /Kacheln/ }).click(); await bild(page, 'stil-wahl')
  await page.locator('.card', { has: wahl }).getByRole('button', { name: 'Speichern' }).click(); await expect(wahl.getByRole('radio', { name: /Kacheln aktiv/ })).toBeVisible()
  await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  await page.getByRole('button', { name: 'Kundenportal' }).first().click(); const link = await page.locator('.portal-link').innerText(), hash = link.slice(link.indexOf('#'))
  await geh(page, hash); const portal = page.locator('.portal'); await expect(portal).toHaveClass(/stil-kacheln/)
  await page.setViewportSize({ width: 390, height: 844 })
  const kachel = portal.locator('.portal-klapp', { hasText: 'Rechnungen' }).first(), zu = await kachel.boundingBox(); expect(zu.width).toBeLessThan(200)
  await expect(portal.getByText('Vertrag widerrufen')).toBeVisible(); await bild(page, 'portal-kacheln'); await kachel.locator('summary').click(); await expect.poll(async () => (await kachel.boundingBox()).width).toBeGreaterThan(300)
  for (const s of ['klassisch', 'schlicht', 'markant']) {
    await geh(page, '#/auftraege'); await geh(page, `${hash}?ansicht=${s}`); await expect(portal).toHaveClass(new RegExp(`stil-${s}`))
    for (const b of [390, 360, 320]) { await page.setViewportSize({ width: b, height: 844 }); expect(await breit(page), `${s} ${b}`).toBeLessThanOrEqual(b) }
    await page.setViewportSize({ width: 390, height: 844 }); await bild(page, `portal-${s}`)
    await expect(portal.getByRole('button', { name: 'Termin auswählen' })).toBeVisible(); await expect(portal.getByText('Vertrag widerrufen')).toBeVisible()
    const autos = portal.locator('.portal-klapp', { hasText: 'Meine Fahrzeuge' })
    if (s === 'schlicht') { await expect(autos).toHaveCount(0); await portal.getByRole('button', { name: /^Mehr/ }).click() }
    await expect(autos).toBeVisible()
  }
})

test('Google Kalender: Termine in allen Ansichten, ausblenden, Einzelheiten', async ({ page }) => {
  await start(page); await geh(page, '#/plan'); const an = (n) => page.getByRole('group', { name: 'Kalenderansicht' }).getByRole('button', { name: n }).click()
  await an('Bühnen'); await expect(page.locator('.plan-block.google', { hasText: 'Steuerberater anrufen' })).toBeVisible(); await expect(page.locator('.kal-google')).toContainText('Büro (Google): Stand'); await bild(page, 'google-tag')
  await an('Liste'); await expect(page.locator('.agenda-zeile', { hasText: 'Steuerberater anrufen' })).toBeVisible()
  await an('Agenda'); await expect(page.locator('.kal-eintrag.art-google', { hasText: 'Schulung Hochvolt' })).toHaveCount(2); await expect(page.locator('.kal-eintrag.art-google', { hasText: 'Schulung Hochvolt' }).first()).toContainText('ganztägig')
  await page.locator('.kal-eintrag', { hasText: 'Prüfer Hebebühnen' }).click(); const d = page.getByRole('dialog'); await expect(d).toContainText('15:00 bis 16:30 Uhr'); await expect(d).toContainText('Halle'); await expect(d).toContainText('online nichts buchen'); await d.getByRole('button', { name: 'Schließen' }).last().click()
  await an('Woche'); await bild(page, 'google-woche'); await expect(page.locator('.plan-block.google, .kal-eintrag.art-google').first()).toBeVisible()
  await page.getByRole('checkbox', { name: 'Google Kalender' }).uncheck(); await expect(page.locator('.plan-block.google, .kal-eintrag.art-google')).toHaveCount(0); await page.getByRole('checkbox', { name: 'Google Kalender' }).check()
  await page.setViewportSize({ width: 360, height: 780 }); for (const n of ['Bühnen', 'Liste', 'Woche', 'Monat', 'Agenda']) { await an(n); await page.waitForTimeout(150); expect(await breit(page), n).toBeLessThanOrEqual(360) }
})

test('Google Kalender: verbinden mit falscher und richtiger Adresse, einstellen, trennen', async ({ page }) => {
  await start(page); await geh(page, '#/plan?r=einstellungen'); const karte = page.locator('.card', { has: page.getByRole('heading', { name: 'Google Kalender' }) })
  await expect(karte.locator('.google-quelle')).toHaveCount(1); await karte.getByRole('button', { name: '+ Kalender verbinden' }).click()
  await karte.getByLabel('Name im Terminplan').fill('Privat'); await karte.getByLabel(/Privatadresse/).fill('https://calendar.google.com/calendar/embed?src=ich'); await karte.getByRole('button', { name: 'Verbinden', exact: true }).click()
  await expect(page.getByText(/nicht die iCal-Adresse von Google/)).toBeVisible(); await bild(page, 'google-einrichten')
  await karte.getByLabel(/Privatadresse/).fill(' https://calendar.google.com/calendar/ical/ich%40example.org/private-0123456789abcdef/basic.ics '); await karte.getByRole('button', { name: 'Verbinden', exact: true }).click()
  const neu = karte.locator('.google-quelle', { hasText: 'Privat' }); await expect(neu).toBeVisible(); await expect(karte).not.toContainText('private-')
  await neu.getByLabel(/Nur „Belegt“/).click(); await expect(neu.getByLabel(/Nur „Belegt“/)).toBeChecked()
  await neu.getByRole('button', { name: 'Trennen' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Trennen' }).click(); await expect(neu).toHaveCount(0); await expect(karte.locator('.google-quelle')).toHaveCount(1)
})

test('Kundenportal: „gelesen“ erst, wenn der Kunde den Verlauf öffnet', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  await page.getByRole('button', { name: 'Kundenportal' }).first().click(); const link = await page.locator('.portal-link').innerText(), hash = link.slice(link.indexOf('#'))
  await page.keyboard.press('Escape'); await geh(page, '#/kunden'); await page.getByPlaceholder(/Name/).first().fill('Mustermann'); await page.locator('tbody tr.klick', { hasText: 'Mustermann' }).first().click()
  await expect(page.getByPlaceholder(/Nachricht an/)).toBeVisible(); const karte = await page.evaluate(() => location.hash)
  await page.getByPlaceholder(/Nachricht an/).fill('Ihr Auto ist fertig'); await page.getByRole('button', { name: 'Senden', exact: true }).click()
  const meine = page.locator('.blase', { hasText: 'Ihr Auto ist fertig' }); await expect(meine).toContainText('✓')
  await page.setViewportSize({ width: 390, height: 500 })   // der Verlauf steht unterhalb des Bildschirms
  await geh(page, hash); await page.evaluate(() => scrollTo(0, 0)); const neu = page.getByRole('button', { name: /[Nn]eue Nachricht/ }); await expect(neu).toBeVisible()
  await geh(page, karte); await expect(page.locator('.portal')).toHaveCount(0); await page.setViewportSize({ width: 1280, height: 800 }); await expect(meine).toBeVisible(); await expect(meine).not.toContainText('gelesen')
  await page.setViewportSize({ width: 390, height: 500 }); await geh(page, hash); await page.evaluate(() => scrollTo(0, 0)); await neu.click(); await expect(page.locator('.portal-chat .blase', { hasText: 'Ihr Auto ist fertig' })).toBeInViewport(); await expect(neu).toBeHidden(); await page.waitForTimeout(800)
  await geh(page, karte); await expect(page.locator('.portal')).toHaveCount(0); await page.setViewportSize({ width: 1280, height: 800 }); await expect(meine).toContainText('gelesen')
})
