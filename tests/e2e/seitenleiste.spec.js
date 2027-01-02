import { test, expect } from '@playwright/test'

const start = async (page) => { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 90000 }) }
const geh = (page, h) => page.evaluate((x) => { location.hash = x }, h)

const voll = async (page) => { await geh(page, '#/einstellungen?b=menue'); await page.getByRole('button', { name: 'Ausführlich' }).click() }

test('Übersichtliches Menü: fünf Bereiche, verwandte Seiten als Reiter, Suche findet jede Seite, umschaltbar', async ({ page }) => {
  await start(page)
  const seite = page.locator('.side'), aktiv = seite.locator('a.active:not(.brand)'), ueber = page.getByRole('heading', { level: 1 })
  await expect(seite.locator('button.gruppe')).toHaveText([/^Heute/, /^Werkstatt/, /^Kunden/, /^Lager & Einkauf/, /^Büro/]); await expect(seite.locator('a:not(.brand)')).toHaveCount(16)
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/menue-neu.png` })
  await expect(page.locator('.vorgangs-reiter')).toHaveCount(0)   // die Übersicht hat keine
  await seite.getByRole('link', { name: 'Einkauf' }).click(); const reiter = page.getByRole('navigation', { name: 'Einkauf' })
  for (const n of ['Wareneingang', 'Lieferanten', 'Bestellungen']) { await reiter.getByRole('link', { name: n }).click(); await expect(ueber).toContainText(n); await expect(reiter.locator('[aria-current]')).toHaveText(n); await expect(aktiv).toContainText('Einkauf') }
  await geh(page, '#/auftraege'); await page.locator('tr.klick').first().click(); await expect(page.locator('#positionen')).toBeVisible(); await expect(page.locator('.vorgangs-reiter')).toHaveCount(0); await expect(aktiv).toHaveText(['Vorgänge'])
  // Handy: wenige Kacheln, die Suche findet trotzdem jede einzelne Seite, der offene Reiter ist zu sehen
  await page.setViewportSize({ width: 360, height: 780 }); await page.locator('.mobil-leiste').getByRole('button', { name: /Mehr/ }).click(); const d = page.getByRole('dialog', { name: 'Alle Bereiche' })
  await expect(d.locator('.kacheln a')).toHaveCount(16); await page.waitForTimeout(400); if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/menue-neu-handy.png` })
  await d.getByLabel('Bereich finden').fill('rückgabe'); await d.locator('.kacheln a').click(); await expect(page.locator('.vorgangs-reiter .hier')).toBeInViewport({ ratio: 0.95 })
  if (process.env.BILD) await page.screenshot({ path: `${process.env.BILD}/reiter-handy.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 1280, height: 800 }); await voll(page); await expect(seite.getByRole('link', { name: 'Aufträge' })).toBeVisible()
  await page.waitForTimeout(1200); await page.reload(); await expect(seite.getByRole('link', { name: 'Aufträge' })).toBeVisible({ timeout: 90000 })
  await page.getByRole('button', { name: 'Übersichtlich' }).click(); await expect(seite.getByRole('link', { name: 'Aufträge' })).toHaveCount(0)
})

test('Ausführliches Menü: Angebote, Aufträge und Rechnungen direkt, Gruppen klappen und bleiben gemerkt', async ({ page }) => {
  await start(page); await voll(page)
  const seite = page.locator('.side'), aktiv = seite.locator('a.active:not(.brand)'), gruppe = (n) => seite.getByRole('button', { name: new RegExp(`^${n}`) })
  for (const [n, adresse] of [['Angebote', /vorgaenge\?art=angebote/], ['Aufträge', /#\/auftraege/], ['Rechnungen', /#\/rechnungen/], ['Alle Vorgänge', /#\/vorgaenge$/]]) {
    await seite.getByRole('link', { name: n, exact: true }).click(); await expect(page).toHaveURL(adresse); await expect(aktiv).toHaveText([n])
  }
  await expect(gruppe('Geld')).toHaveAttribute('aria-expanded', 'false'); await expect(seite.getByRole('link', { name: 'Bank' })).toHaveCount(0)
  await gruppe('Geld').click(); await expect(seite.getByRole('link', { name: 'Bank' })).toBeVisible()
  await gruppe('Werkstatt').click(); await expect(seite.getByRole('link', { name: 'Leitstand' })).toHaveCount(0)
  await page.reload(); await expect(gruppe('Geld')).toHaveAttribute('aria-expanded', 'true', { timeout: 90000 }); await expect(gruppe('Werkstatt')).toHaveAttribute('aria-expanded', 'false')
  await geh(page, '#/leitstand'); await expect(aktiv).toHaveText(['Leitstand'])   // die Gruppe der offenen Seite geht von selbst auf
  await geh(page, '#/bank'); await expect(gruppe('Werkstatt')).toHaveAttribute('aria-expanded', 'false')
})

test('Auftrag am Computer: Reiter statt langer Seite, „Alles“ bleibt möglich', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege')
  await expect(page.locator('.auftrags-abschnitte h3, .auftrags-abschnitte h2').first()).toContainText('Abrechnen')
  await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  const block = (id) => page.locator(`[data-block="${id}"]`)
  await expect(block('positionen')).toBeVisible(); await expect(block('unfall')).toBeHidden(); await expect(block('fotos')).toBeHidden()
  await page.getByRole('button', { name: 'Auto & Kunde' }).click(); await expect(block('auftrag')).toBeVisible(); await expect(block('positionen')).toBeHidden()
  await page.waitForTimeout(400); await page.keyboard.press('t'); await expect(page.locator('input[data-taste="t"]')).toBeFocused(); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Fotos & Chat' }).click(); await page.waitForTimeout(400); await page.keyboard.press('e'); await expect(page.getByRole('dialog')).toContainText('Etikett'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Alles', exact: true }).click()
  for (const b of ['auftrag', 'positionen', 'teile', 'fotos']) await expect(block(b)).toBeVisible()
})

test('Ohne Umwege: vom laufenden Auftrag mit einem Klick zum Rechnungsentwurf, festgeschrieben wird nichts', async ({ page }) => {
  await start(page); await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click()
  await page.getByRole('button', { name: 'Fertig & Rechnung erstellen' }).click()
  await page.getByRole('button', { name: 'Alles Offene entfällt' }).click(); await page.getByRole('button', { name: 'Auto ist fertig' }).click()
  await expect(page).toHaveURL(/#\/rechnungen\/[0-9a-f-]{36}/); await expect(page.getByRole('heading', { name: 'Rechnung – Entwurf' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Festschreiben', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Auftrag AU-/ }).first().click(); await expect(page.locator('.page-sub, header, main').first()).toContainText('Fertig')
  await expect(page.getByRole('button', { name: 'Fertig & Rechnung erstellen' })).toHaveCount(0)
  // aus der Liste heraus
  await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasNotText: 'RO-MM 123' }).getByRole('button', { name: 'Abrechnen' }).first().click()   // welches Auto fertig ist, wechselt mit dem Datum
  await expect(page.getByRole('heading', { name: 'Rechnung – Entwurf' })).toBeVisible()
})

test('Startseite mit drei Blöcken, Auswertung eine Ebene tiefer; ein großer Knopf im Auftrag; Ansicht je Rolle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await start(page); const bild = (n) => process.env.BILD && page.screenshot({ path: `${process.env.BILD}/${n}.png` })
  const karten = page.locator('.dash-raster > section'), h1 = page.getByRole('heading', { level: 1 }), seite = page.locator('.side')
  await expect(karten).toHaveCount(3); await expect(page.getByText('Termine heute')).toBeVisible(); await expect(page.getByText('Umsatz netto (Monat)')).toHaveCount(0); await bild('start')
  await page.getByRole('button', { name: 'Auswertung' }).click(); await expect(h1).toHaveText('Auswertung'); await expect(page.getByText('Umsatz netto (Monat)')).toBeVisible()
  await geh(page, '#/auftraege'); await expect(h1).toHaveText('Aufträge'); await geh(page, '#/'); await expect(h1).toHaveText('Übersicht')   // zurück auf der Startseite zählt wieder der Tag
  // Auftrag: der nächste Schritt ist der größte Knopf, Seltenes liegt unter „Weitere Aktionen“
  await geh(page, '#/auftraege'); await page.locator('tr.klick', { hasText: 'RO-MM 123' }).click(); const gross = page.locator('.naechster .btn')
  await expect(gross).toHaveText('✔ Fertig'); await expect(page.locator('.page-head .btn.primary:visible')).toHaveCount(1); await bild('auftrag')
  expect((await gross.boundingBox()).height).toBeGreaterThanOrEqual(54); await expect(page.getByRole('button', { name: 'Angebot nötig' })).toBeHidden(); await page.getByRole('button', { name: 'Weitere Aktionen' }).click(); await expect(page.getByRole('button', { name: 'Angebot nötig' })).toBeVisible()
  // Rolle: ordnet nur um, gesperrt wird nichts
  await geh(page, '#/einstellungen?b=menue'); await page.getByLabel('Ansicht für').selectOption('werkstatt'); await bild('rolle')
  await geh(page, '#/auftraege'); await expect(seite.getByRole('button', { name: /^Büro/ })).toHaveAttribute('aria-expanded', 'false'); await geh(page, '#/'); await expect(karten).toHaveCount(3); await expect(page.getByRole('region', { name: 'Schnellzugriffe' })).toBeVisible(); await bild('start-werkstatt')
  await page.setViewportSize({ width: 360, height: 780 }); await expect(page.locator('.mobil-leiste a')).toHaveText([/Übersicht/, /Halle/, /Stempeluhr/, /Scannen/]); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await bild('start-handy')
  await geh(page, '#/bank'); await expect(h1).toContainText('Bank')
  await page.setViewportSize({ width: 1440, height: 900 }); await geh(page, '#/einstellungen?b=menue'); await page.getByLabel('Ansicht für').selectOption(''); await geh(page, '#/auftraege'); await expect(seite.getByRole('button', { name: /^Büro/ })).toHaveAttribute('aria-expanded', 'true')
})
