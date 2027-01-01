import { test, expect } from '@playwright/test'

// Hauptseiten aus App.jsx. Neue Seiten hier ergänzen.
const SEITEN = ['/', '/kunden', '/artikel', '/lager', '/lieferanten', '/wareneingang', '/teile-zuordnen', '/leihwagen', '/dokumente', '/auftraege', '/rechnungen', '/bank',
  '/reifenhotel', '/kooperation', '/hu', '/mobil', '/halle', '/leitstand', '/chat', '/mahnwesen', '/nachkalkulation',
  '/plan', '/plan?r=erinnern', '/tagesabschluss', '/team', '/team?r=zeit', '/nachweise', '/nachweise?r=werkzeug', '/nachweise?r=unterweisung', '/nachweise?r=mitarbeiter', '/nachweise?r=entsorgung', '/bestellungen', '/retouren', '/kundenbindung', '/pakete', '/inventur', '/posteingang', '/checkin',
  '/steuerberater', '/datenuebernahme', '/einstellungen', '/neues', '/tickets', '/stempeluhr', '/scannen', '/datenschutz', '/datenschutz?r=fristen', '/datenschutz?r=verzeichnis', '/datenschutz?r=angaben', '/datenschutz?r=widerruf', '/termin', '/datenschutz-hinweis', '/impressum', '/widerruf']

// Listen, deren erste Zeile zur Detailseite führt
const DETAILS = [['/kunden', /#\/kunden\/[0-9a-f-]{36}$/], ['/auftraege', /#\/auftraege\/[0-9a-f-]{36}$/],
  ['/rechnungen', /#\/rechnungen\/[0-9a-f-]{36}$/], ['/wareneingang', /#\/wareneingang\/[0-9a-f-]{36}$/]]

function fehlerSammler(page) {
  const fehler = []
  page.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text().slice(0, 300)) })
  page.on('pageerror', (e) => fehler.push('pageerror: ' + e.message))
  return fehler
}

async function seiteOhneFehler(page, fehler, hash) {
  fehler.length = 0
  await page.evaluate((h) => { location.hash = h }, '#' + hash)
  await expect(page.locator('.laden')).toHaveCount(0)
  await page.waitForTimeout(400)
  const anzeigen = await page.locator('.fehler').allTextContents()
  expect.soft(anzeigen, `Fehleranzeige auf ${hash}`).toEqual([])
  expect.soft(fehler, `Konsolenfehler auf ${hash}`).toEqual([])
}

test('Demo startet frisch und alle Seiten laufen ohne Fehler', async ({ page }) => {
  const fehler = fehlerSammler(page)
  await page.goto('/')
  // Erster Start erzeugt ein Jahr Musterbetrieb im Browser
  const kaputt = page.getByText('konnte in diesem Browser nicht starten')
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).or(kaputt).first()).toBeVisible({ timeout: 8 * 60 * 1000 })
  expect(await kaputt.allTextContents(), 'Demo startet nicht').toEqual([])
  expect(fehler, 'Fehler beim Aufbau der Demo').toEqual([])

  for (const s of SEITEN) await test.step(s, () => seiteOhneFehler(page, fehler, s))

  for (const [liste, ziel] of DETAILS) {
    await test.step(`${liste} → Detail`, async () => {
      await seiteOhneFehler(page, fehler, liste)
      await page.locator('table tbody tr').first().click()
      await expect(page).toHaveURL(ziel)
      await seiteOhneFehler(page, fehler, new URL(page.url()).hash.slice(1))
    })
  }

  await test.step('Rundgang von der Übersicht bis zum Ende', async () => {
    await seiteOhneFehler(page, fehler, '/')
    await page.getByRole('button', { name: 'Rundgang starten' }).click()
    const leiste = page.getByRole('region', { name: 'Rundgang durch die Demo' })
    for (const [i, ziel] of ['plan?r=anfragen', 'checkin', 'halle', 'teile-zuordnen', 'auftraege', 'rechnungen'].entries()) {
      await expect(leiste).toContainText(`Schritt ${i + 1} von 6`)
      await expect.poll(() => new URL(page.url()).hash).toBe('#/' + ziel)
      await expect(page.locator('.laden')).toHaveCount(0)
      await leiste.getByRole('button', { name: i === 5 ? 'Fertig' : 'Weiter' }).click()
    }
    await expect(leiste).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Heute zu tun' })).toBeVisible()
    expect(fehler, 'Konsolenfehler im Rundgang').toEqual([])
  })

  await test.step('Ein Ölfilter von fünf auf einen Auftrag ziehen', async () => {
    await seiteOhneFehler(page, fehler, '/teile-zuordnen')
    const teil = page.locator('.teile-zuordnen .teil-karte', { hasText: 'LS-104812' }).filter({ hasText: 'Ölfilter BMW N47' })
    const ziel = page.locator('.auftrag-ziel', { hasText: 'RO-MM 123' })
    const popup = page.locator('.zuordnung-popup')
    for (const [rest, drin] of [[4, 1], [3, 2]]) {
      await teil.dragTo(ziel)
      await expect(popup).toContainText('1 × Ölfilter BMW N47')
      await expect(popup).toContainText('RO-MM 123')
      await expect(popup).toContainText(`Noch ${rest} übrig`)
      await expect(ziel.locator('.we-chip.neu')).toHaveText(`${drin} × Ölfilter BMW N47`)
    }
    await popup.getByRole('button', { name: 'Rückgängig' }).click()
    await expect(ziel.locator('.we-chip', { hasText: 'Ölfilter BMW N47' })).toHaveText('1 × Ölfilter BMW N47')
    await expect(teil).toContainText('noch 4 von 5')
  })

  await test.step('Austauschteil steht von selbst unter Rückgabe', async () => {
    await seiteOhneFehler(page, fehler, '/retouren')
    const zeile = page.locator('tbody tr', { hasText: 'Austausch-Lichtmaschine' }).first()
    await expect(zeile).toContainText('LS-104812')
    await expect(zeile).toContainText('45,00')
  })

  await test.step('Kalender: alle Ansichten, Termin im Monat verschieben', async () => {
    await seiteOhneFehler(page, fehler, '/plan')
    const wahl = page.getByRole('group', { name: 'Kalenderansicht' })
    for (const n of ['Bühnen', 'Liste', 'Woche', 'Agenda', 'Monat']) {
      await wahl.getByRole('button', { name: n, exact: true }).click()
      await expect(page.locator('.laden')).toHaveCount(0)
      await expect(wahl.getByRole('button', { name: n, exact: true })).toHaveAttribute('aria-pressed', 'true')
    }
    // auf einen Termin nach heute warten, dann einen Tag weiter ziehen
    const tage = page.locator('.kal-tag'), mit = tage.filter({ has: page.locator('.kal-eintrag.st-angenommen.ziehbar') })
    await expect(mit.first()).toBeVisible()
    const von = await mit.first().evaluate((e) => [...document.querySelectorAll('.kal-tag')].indexOf(e))
    const eintrag = tage.nth(von).locator('.kal-eintrag.st-angenommen.ziehbar').first()
    const text = await eintrag.locator('b').innerText(), zeit = await eintrag.locator('.mono').innerText()
    await eintrag.dragTo(tage.nth(von + 8 < await tage.count() ? von + 8 : von - 1))
    // Im Monat sieht man keine Uhrzeiten: die App fragt danach
    const neu = zeit.trim() === '10:30' ? '13:30' : '10:30'
    await page.getByRole('dialog').locator('.wann-zeiten button', { hasText: neu }).click()
    await expect(page.locator('.toast.ok', { hasText: text })).toContainText(neu)
    await expect(tage.nth(von).locator('.kal-eintrag', { hasText: text }).filter({ hasText: zeit })).toHaveCount(0)
    expect(fehler, 'Konsolenfehler im Kalender').toEqual([])
    await page.getByRole('button', { name: 'Liste', exact: true }).click()
  })

  await test.step('Datenschutz: Kunde mit Einwilligung, Auskunft und Löschen', async () => {
    await seiteOhneFehler(page, fehler, '/kunden')
    await page.getByRole('button', { name: '+ Neuer Kunde' }).click()
    await page.getByRole('dialog').getByLabel('Nachname').fill('Löschtest')
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('heading', { name: 'Löschtest' })).toBeVisible()
    await page.getByRole('button', { name: '+ Einwilligung eintragen' }).click()
    await page.getByLabel('Wie wurde sie erteilt?').fill('Formular')
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByText('Werbung per E-Mail')).toBeVisible()
    const laden = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Auskunft als PDF' }).click()
    expect((await laden).suggestedFilename()).toMatch(/^auskunft-.*\.pdf$/)
    await page.getByRole('button', { name: 'Kundendaten löschen …' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Endgültig löschen' })).toBeDisabled()
    await dialog.getByRole('checkbox').check()
    await dialog.getByRole('button', { name: 'Endgültig löschen' }).click()
    await expect(page.getByText(/anonymisiert\. Nur Unterlagen/)).toBeVisible()
    await expect(page.getByText('Löschtest')).toHaveCount(0)
    expect(fehler, 'Konsolenfehler beim Datenschutz').toEqual([])
  })

  await test.step('Freigabe beauftragen, widerrufen und in der Werkstatt sehen', async () => {
    await seiteOhneFehler(page, fehler, '/auftraege')
    await page.locator('table tbody tr', { hasText: 'Mustermann' }).first().click()
    await page.getByRole('button', { name: '+ Freigabe anfragen' }).click()
    await page.getByLabel('Was ist zu tun?').fill('Widerrufstest Bremse')
    await page.getByLabel('Preis netto (€)').fill('100')
    await page.getByRole('button', { name: 'Anfrage erstellen' }).click()
    await page.getByRole('dialog', { name: 'Freigabe-Anfrage an den Kunden' }).getByRole('button', { name: 'Schließen' }).first().click()
    const auftrag = new URL(page.url()).hash.slice(1)
    await page.locator('.freigabe-zeile', { hasText: 'Widerrufstest' }).getByRole('button', { name: 'Als Kunde öffnen' }).click()
    await expect(page.getByText('Widerrufsbelehrung für Verbraucher')).toBeVisible()
    await page.getByLabel('Ihr Name').fill('Max Mustermann')
    await page.getByRole('button', { name: '✔ Freigeben' }).click()
    await expect(page.getByText('Freiwillig. Ohne Haken')).toBeVisible()
    await page.getByRole('button', { name: 'Ja, kostenpflichtig beauftragen' }).click()
    await expect(page.getByText(/Wir beginnen nach dem/)).toBeVisible()
    await page.getByRole('link', { name: 'Vertrag widerrufen' }).click()
    await expect(page.getByLabel('Welcher Vertrag?')).toHaveValue(/Widerrufstest Bremse/)
    await expect(page.getByLabel('Ihr Name')).toHaveValue('')   // der Link verrät keinen Namen
    await page.getByLabel('Ihr Name').fill('Max Mustermann')
    await page.getByLabel('E-Mail für die Eingangsbestätigung').fill('max@beispiel.example')
    await page.getByRole('button', { name: 'Weiter' }).click()
    await page.getByRole('button', { name: 'Widerruf bestätigen' }).click()
    await expect(page.getByText(/Ihr Widerruf ist am .* eingegangen/)).toBeVisible()
    await seiteOhneFehler(page, fehler, auftrag)
    await expect(page.locator('.freigabe-zeile', { hasText: 'Widerrufstest' }).getByText(/^widerrufen/)).toBeVisible()
    await seiteOhneFehler(page, fehler, '/datenschutz?r=widerruf')
    const zeile = page.locator('.dok-zeile', { hasText: 'Auftrag' }).filter({ hasText: 'Widerrufstest Bremse' }).first()
    await zeile.getByRole('button', { name: 'Eingang bestätigen' }).click()
    await expect(zeile.getByRole('button', { name: 'Eingang bestätigen' })).toHaveCount(0)
    expect(fehler, 'Konsolenfehler beim Widerruf').toEqual([])
  })

  await test.step('Bewertungen nur mit Einwilligung', async () => {
    await seiteOhneFehler(page, fehler, '/kundenbindung')
    await page.getByRole('button', { name: 'Bewertungen' }).click()
    const ohne = page.locator('.freigabe-zeile', { hasText: 'Keine Einwilligung für E-Mail-Werbung' }).first()
    await expect(ohne.getByRole('checkbox')).toBeDisabled()
  })

  await test.step('Am Handy ragt nichts über den Rand', async () => {
    const groesse = page.viewportSize()
    await page.setViewportSize({ width: 360, height: 780 })
    await page.addStyleTag({ content: '* { letter-spacing: .12em !important }' })   // breite Schrift wie auf anderen Geräten
    for (const s of ['/', '/neues', '/tickets', '/tickets?neu=1', '/auftraege', '/rechnungen', '/kunden', '/plan', '/halle', '/stempeluhr', '/scannen', '/checkin', '/retouren', '/teile-zuordnen', '/datenschutz', '/datenschutz?r=fristen', '/datenschutz?r=verzeichnis', '/datenschutz-hinweis', '/datenschutz?r=angaben', '/datenschutz?r=widerruf', '/impressum', '/widerruf', '/kundenbindung']) {
      await seiteOhneFehler(page, fehler, s)
      const breite = await page.evaluate(() => ({
        seite: document.documentElement.scrollWidth,
        karten: Math.max(0, ...[...document.querySelectorAll('.karten')].map((e) => e.scrollWidth - e.clientWidth)),
      }))
      expect.soft(breite.seite, `Breite von ${s}`).toBeLessThanOrEqual(360)
      expect.soft(breite.karten, `Liste auf ${s}`).toBeLessThanOrEqual(0)
    }
    await seiteOhneFehler(page, fehler, '/plan')
    for (const n of ['Bühnen', 'Woche', 'Monat', 'Agenda']) {
      await page.getByRole('group', { name: 'Kalenderansicht' }).getByRole('button', { name: n, exact: true }).click()
      await page.waitForTimeout(500)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `Kalender ${n}`).toBeLessThanOrEqual(360)
    }
    // Antippen am Handy: Aufträge stehen direkt unter dem gewählten Teil
    await seiteOhneFehler(page, fehler, '/teile-zuordnen')
    await page.locator('.teil-karte .teil-kopf').first().click()
    await expect(page.locator('.teil-karte:visible')).toHaveCount(1)
    await expect(page.locator('.auftrag-ziel').first()).toBeInViewport()
    if (groesse) await page.setViewportSize(groesse)
  })

  await test.step('Zähler, Tickets und selbst gebaute Übersicht', async () => {
    await page.setViewportSize({ width: 1360, height: 900 })
    await expect(page.locator('.side').getByRole('link', { name: 'Einkauf' }).locator('.nav-zahl')).toContainText('1')
    await seiteOhneFehler(page, fehler, '/tickets?neu=1')
    await page.getByLabel('Worum geht es?').fill('Testticket E2E')
    await page.getByRole('button', { name: 'Anlegen', exact: true }).click()
    const spalte = (n) => page.getByRole('region', { name: n, exact: true })
    const karte = (n) => spalte(n).locator('.ticket-karte', { hasText: 'Testticket E2E' })
    await karte('Neu').dragTo(spalte('Wartet'))
    await expect(karte('Wartet')).toBeVisible()

    await seiteOhneFehler(page, fehler, '/')
    await page.setViewportSize({ width: 1360, height: 1200 })   // sonst rollt die Seite je nach Schrift mitten im Ziehen
    await page.getByRole('button', { name: 'Übersicht umbauen' }).click()
    await page.locator('.baustein', { hasText: 'Tickets' }).dragTo(page.locator('[data-baustein=heute]'), { targetPosition: { x: 80, y: 20 } })
    const reihe = () => page.locator('[data-baustein]').evaluateAll((l) => l.map((x) => x.dataset.baustein).slice(0, 4))
    await expect.poll(reihe).toEqual(['tickets', 'heute', 'termine', 'autos'])
    await page.getByRole('button', { name: 'Rückgängig' }).click()
    await expect.poll(reihe).toEqual(['heute', 'termine', 'autos'])
    await page.getByLabel('Größe von Heute zu tun').selectOption('12')
    await page.getByRole('button', { name: 'Fertig', exact: true }).click()
    await expect(page.locator('.dash-raster > section').nth(0)).toHaveClass(/g12/)
    expect(fehler, 'Konsolenfehler bei Tickets und Übersicht').toEqual([])
  })

  await test.step('Check-in mit Durchsicht: ankreuzen, anbieten, unterschreiben', async () => {
    await page.setViewportSize({ width: 360, height: 780 })
    await seiteOhneFehler(page, fehler, '/checkin')
    const weiter = () => page.getByRole('button', { name: 'Weiter →' }).click()
    const schmal = async (n) => expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `Check-in ${n}`).toBeLessThanOrEqual(360)
    await page.getByLabel('Kennzeichen oder Name').fill('RO-AB 456')
    await page.locator('.trefferliste button').first().click()
    await page.locator('.kz').first().waitFor()
    await weiter()
    await schmal('Zustand')
    // Warnleuchten klappen erst auf, wenn eine an ist
    await expect(page.getByRole('button', { name: 'Öldruck' })).toHaveCount(0)
    await page.getByRole('button', { name: /Leuchtet eine Warnleuchte/ }).click()
    await page.getByRole('button', { name: 'Öldruck' }).click()
    await expect(page.getByRole('button', { name: /Leuchtet eine Warnleuchte\? 1 an/ })).toBeVisible()
    // Ohne km-Stand wird einmal nachgefragt
    await weiter(); await page.getByRole('dialog').getByRole('button', { name: 'Eintragen' }).click()
    await page.getByLabel(/^km-Stand/).fill('250000')
    await weiter()
    await expect(page.getByRole('button', { name: /Innenraumfilter.*empfohlen, bei uns noch nicht gemacht/ })).toBeVisible()
    await page.getByRole('button', { name: 'Wischer vorn: jetzt' }).click()
    // Rest in Ordnung: Der Bereich geht zu, der nächste geht auf, der Mangel bleibt sichtbar
    await page.getByRole('button', { name: '✓ Rest geprüft, in Ordnung' }).click()
    await expect(page.getByRole('button', { name: /^Vorn ✓ geprüft · 1 aufgefallen/ })).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: /^Reifen 0 von 4/ })).toHaveAttribute('aria-expanded', 'true')
    await page.getByLabel('Profil Reifen vorn rechts in mm').fill('1,4')
    await expect(page.getByRole('button', { name: 'Reifen vorn rechts: jetzt' })).toHaveAttribute('aria-pressed', 'true')
    await schmal('Durchsicht')
    // Handy wirft die Seite weg: Der angefangene Check-in ist noch da
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(page.getByText('Angefangener Check-in: RO-AB 456')).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: 'Weitermachen' }).click()
    await expect(page.getByRole('button', { name: 'Reifen vorn rechts: jetzt' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Profil Reifen vorn rechts in mm')).toHaveValue('1,4')
    await weiter()
    // Zur Auswahl steht nur, was man bei der Annahme schon weiß
    await expect(page.getByText('Ölwechsel-Paket')).toBeVisible()
    await page.getByRole('button', { name: /weitere Pakete/ }).click()
    await expect(page.getByText('Batterie wechseln')).toBeVisible()
    await expect(page.getByText('Radschraube fest, gelöst')).toHaveCount(0)
    await page.getByLabel('Kundenwunsch').fill('Durchsicht E2E')
    const angebot = (n) => page.getByRole('group', { name: n, exact: true })
    await expect(page.locator('.angebot-antwort [aria-pressed=true]')).toHaveCount(0)
    await angebot('Wischer vorn').getByRole('button', { name: /Ja, machen/ }).click()
    await angebot('Wischer vorn').getByLabel(/Preis/).fill('9999999')
    await angebot('Reifen vorn').getByRole('button', { name: 'Überlegt noch' }).click()
    await schmal('Angebote')
    await weiter()
    const c = page.locator('canvas.unterschrift')
    const unterschreiben = async () => {
      await c.scrollIntoViewIfNeeded()
      const r = await c.boundingBox()
      await page.mouse.move(r.x + 40, r.y + 60)
      await page.mouse.down()
      await page.mouse.move(r.x + 160, r.y + 100)
      await page.mouse.move(r.x + 220, r.y + 40)
      await page.mouse.up()
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: /Annehmen/ }).click()
    }
    // Die Datenbank lehnt den Preis ab, danach berichtigt: Es darf nur ein Auftrag entstehen
    await unterschreiben()
    await expect(page.getByText(/Der Preis für .* ist ungültig/).first()).toBeVisible()
    await page.getByRole('button', { name: '← Zurück' }).click()
    await angebot('Wischer vorn').getByLabel(/Preis/).fill('40')
    await weiter()
    await expect(page.locator('dl')).toContainText('Wischerblätter vorn erneuern · 40,00 €')
    await unterschreiben()
    await expect(page.getByRole('heading', { name: 'RO-AB 456 angenommen' })).toBeVisible()
    await expect(page.getByText('Eine Empfehlung wartet')).toBeVisible()
    await page.getByRole('button', { name: /mailen/ }).click()
    await expect(page.getByLabel('Nachricht')).toHaveValue(/2 Reifen vorn.*260,00\s€\s+http\S+freigabe/)
    await page.getByRole('button', { name: 'Abbrechen' }).click()
    expect(fehler.filter((f) => !/400|ungültig/.test(f)), 'Konsolenfehler beim Check-in').toEqual([])
    fehler.length = 0
    await page.getByRole('button', { name: /Nächster Check-in/ }).click()
    await expect(page.getByLabel('Kennzeichen oder Name')).toBeVisible()
    await page.waitForTimeout(800)
    await expect(page.getByText('Angefangener Check-in')).toHaveCount(0)
    // Neuer Kunde: Nach dem Fehler berichtigter Name kommt an, ohne zweiten Kunden
    await page.getByRole('button', { name: '+ Neuer Kunde mit Fahrzeug' }).click()
    await page.getByLabel('Nachname').fill('Vertipptmann')
    await page.getByLabel('Kennzeichen', { exact: true }).fill('E2E-X 79')
    await weiter(); await page.getByLabel(/^km-Stand/).fill('1000'); await weiter()
    await page.getByRole('button', { name: 'Wischer vorn: jetzt' }).click()
    await weiter()
    await page.getByLabel('Kundenwunsch').fill('Neukunde E2E')
    await angebot('Wischer vorn').getByLabel(/Preis/).fill('9999999')
    await angebot('Wischer vorn').getByRole('button', { name: /Ja, machen/ }).click()
    await weiter()
    await page.getByLabel('Name', { exact: true }).fill('Kunde')
    await unterschreiben()
    await expect(page.getByText(/Der Preis für .* ist ungültig/).first()).toBeVisible()
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '← Zurück' }).click()
    await page.getByLabel('Nachname').fill('Richtigmann')
    for (let i = 0; i < 3; i++) await weiter()
    await angebot('Wischer vorn').getByLabel(/Preis/).fill('40')
    await weiter()
    await unterschreiben()
    await expect(page.getByRole('heading', { name: 'E2E-X 79 angenommen' })).toBeVisible()
    await expect(page.locator('.erfolg')).toContainText('Richtigmann')
    fehler.length = 0
    await page.setViewportSize({ width: 1360, height: 900 })
    await seiteOhneFehler(page, fehler, '/auftraege')
    await expect(page.locator('table tbody tr', { hasText: 'Durchsicht E2E' })).toHaveCount(1)
    await page.setViewportSize({ width: 1360, height: 900 })
  })

  await test.step('Nicht vorhandene Rechnung', async () => {
    await page.evaluate(() => { location.hash = '#/rechnungen/00000000-0000-0000-0000-000000000000' })
    await expect(page.locator('.fehler')).toContainText('Nicht gefunden')
  })
})

test('Tablet bleibt über Nacht an: nach Mitternacht zeigt der Plan den neuen Tag, angefangene Eingaben bleiben', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-24T23:50:00+02:00') })   // Nacht der Zeitumstellung
  await page.goto('/#/plan')
  const kopf = page.locator('main')
  await expect(kopf.getByText(/24\.\s?(10\.|Oktober)/).first()).toBeVisible({ timeout: 120000 })
  await page.clock.fastForward('09:00:00')                                    // 25.10., 7:50 Uhr Winterzeit
  await expect(kopf.getByText(/25\.\s?(10\.|Oktober)/).first()).toBeVisible()
  await expect(kopf.getByText(/24\.\s?(10\.|Oktober)/).and(page.locator(':not(.kal-google)'))).toHaveCount(0)   // „Google: Stand 24.10.“ darf bleiben: da wurde zuletzt abgerufen
  // Offenes Fenster mit Eingaben: über Mitternacht bleibt es stehen
  await page.getByRole('button', { name: '+ Termin' }).click()
  const feld = page.getByRole('dialog').locator('textarea, input[type=text], input:not([type])').first()
  await feld.fill('angefangen')
  await page.clock.fastForward('24:00:00')
  await expect(feld).toHaveValue('angefangen')
})
