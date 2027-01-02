// Ziehen und Ablegen mit Maus und Finger: Tagesplan, Auftragstafel, Positionen, Dateien
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const start = async (page, pfad) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, pfad)
}
const gehe = async (page, pfad) => {
  await page.evaluate((h) => { location.hash = h }, '#' + pfad)
  await expect(page.locator('.laden')).toHaveCount(0)
}
const zurueck = (page) => page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click()
/** Datei auf ein Element ziehen, wie aus dem Finder oder Explorer */
const dateiAblegen = (page, ziel, name, type, inhalt) => page.locator(ziel).first().evaluate((el, [name, type, inhalt]) => {
  const d = new DataTransfer(); d.items.add(new File([inhalt], name, { type }))
  const los = (n) => { const e = new DragEvent(n, { bubbles: true, cancelable: true, dataTransfer: d }); el.dispatchEvent(e); return e.defaultPrevented }
  const ueber = los('dragover'), markiert = document.querySelectorAll('.datei-ziel').length
  return { ueber, markiert, drop: los('drop') }
}, [name, type, inhalt])

test('Auftragstafel: Karte ziehen, Rückgängig, Dateien ablegen', async ({ page }) => {
  await start(page, '/auftraege')
  await page.getByRole('group', { name: 'Ansicht' }).getByRole('button', { name: 'Tafel' }).click()
  const spalte = (n) => page.getByRole('region', { name: n, exact: true })
  const erste = spalte('Kommt bald').locator('.ticket-karte').last()
  const kz = await erste.locator('.kz').innerText()
  const in_ = (n) => spalte(n).locator('.ticket-karte', { hasText: kz })
  // so viele Autos hat ein kleiner Betrieb in der Woche, und sie passen auf einen Bildschirm
  const autos = page.locator('.autos .ticket-karte')
  expect(await autos.count()).toBeGreaterThanOrEqual(12)
  expect(await autos.count()).toBeLessThanOrEqual(18)
  await expect(spalte('Braucht Angebot').locator('.ticket-karte')).toHaveCount(3)
  await expect(spalte('Auf dem Hof').locator('.ticket-karte')).toHaveCount(4)
  const vorher = await in_('Kommt bald').count()
  await erste.dragTo(spalte('Auf dem Hof'))
  await expect(in_('Auf dem Hof')).toHaveCount(1)
  await expect(in_('Auf dem Hof')).toContainText('Noch nicht angefangen')
  await expect(page).toHaveURL(/#\/auftraege$/)         // Loslassen öffnet den Auftrag nicht
  await zurueck(page)
  await expect(in_('Auf dem Hof')).toHaveCount(0)
  await expect(in_('Kommt bald')).toHaveCount(vorher)
  // Tafel lesbar und bedienbar (WCAG AA), auch schmal mit breiter Schrift
  await page.addStyleTag({ content: ':root { font-family: Verdana, "DejaVu Sans", sans-serif !important }' })
  for (const [skin, thema] of [['orange', 'light'], ['orange', 'dark'], ['signalgelb', 'light'], ['klartext', 'light'], ['chiemsee', 'dark']]) {
    await page.evaluate(([s, t]) => { document.documentElement.dataset.skin = s; document.documentElement.dataset.theme = t }, [skin, thema])
    await page.setViewportSize({ width: 360, height: 780 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${skin} schmal`).toBeLessThanOrEqual(360)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(250)
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => `${skin} ${thema} ${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([])
  }
  // Escape bricht ab
  const von = await erste.boundingBox(), nach = await spalte('Fertig').boundingBox()
  await page.mouse.move(von.x + 20, von.y + 20); await page.mouse.down(); await page.mouse.move(nach.x + 40, nach.y + 60, { steps: 5 })
  await expect(page.locator('.zug-bild')).toBeVisible()
  await page.keyboard.press('Escape'); await page.mouse.up()
  await expect(page.locator('.zug-schild, .zug-bild')).toHaveCount(0)
  await expect(in_('Fertig')).toHaveCount(0)

  // Dateien: ohne passendes Feld bleibt die App stehen, mit Feld kommt die Datei an
  expect(await dateiAblegen(page, '.main h1', 'x.csv', 'text/csv', 'a;b')).toEqual({ ueber: true, markiert: 0, drop: true })
  await expect(page.locator('.toast.err')).toContainText('Hier passt diese Datei nicht')
  await gehe(page, '/bank')
  await expect(page.getByRole('button', { name: 'Kontoauszug importieren' })).toBeVisible()
  expect((await dateiAblegen(page, '.main h1', 'foto.jpg', 'image/jpeg', 'x')).markiert).toBe(0)
  const aufruf = page.evaluate(() => new Promise((ok) => document.querySelector('input[type=file]').addEventListener('change', (e) => ok(e.target.files[0].name), { capture: true, once: true })))
  expect((await dateiAblegen(page, '.main h1', 'auszug.csv', 'text/csv', 'kein;auszug')).markiert).toBe(1)
  expect(await aufruf).toBe('auszug.csv')
  await expect(page.locator('.datei-hinweis, .datei-ziel')).toHaveCount(0)
})

test('Tagesplan: Termin auf andere Zeit, Dauer am Rand, ohne Platz; Positionen umsortieren', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 })   // der ganze Tag ohne Blättern
  await start(page, '/plan')
  await page.getByRole('group', { name: 'Kalenderansicht' }).getByRole('button', { name: 'Bühnen', exact: true }).click()
  const block = page.locator('.plan-block.ziehbar')
  // ein Tag nach heute: Die Termine von heute liegen in der Demo um die aktuelle Uhrzeit
  for (let i = 0; i < 10 && (!i || !await block.count()); i++) { await page.getByRole('button', { name: 'weiter' }).click(); await page.waitForTimeout(700) }
  const kz = await block.first().locator('b').innerText()
  const b = page.locator('.plan-block.ziehbar', { hasText: kz }).first(), zeit = () => b.locator('span').first().innerText()
  const alt = await zeit()
  await b.scrollIntoViewIfNeeded()
  const r = await b.boundingBox()
  // 78 Pixel = 60 Minuten nach unten; der Griffpunkt darf den Termin nicht verschieben
  await page.mouse.move(r.x + 30, r.y + 12); await page.mouse.down(); await page.mouse.move(r.x + 30, r.y + 12 + 78, { steps: 6 })
  await expect(page.locator('.zug-schild small')).toContainText('Uhr')
  await expect(page.locator('.zug-bild')).toContainText(kz)          // die Karte selbst hängt am Zeiger
  await expect(page.locator('.plan-hier')).toBeVisible()             // und der neue Platz ist markiert
  await page.mouse.up()
  const plus = (t, m) => { const [h, x] = t.split(':').map(Number), s = h * 60 + x + m; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
  const [a0, a1] = alt.match(/\d\d:\d\d/g)
  await expect.poll(async () => (await zeit()).match(/\d\d:\d\d/g)).toEqual([plus(a0, 60), plus(a1, 60)])
  await zurueck(page)
  await expect.poll(zeit).toBe(alt)
  // unteren Rand 60 Minuten nach unten
  const q = await b.boundingBox()
  await page.mouse.move(q.x + q.width / 2, q.y + q.height - 1); await page.mouse.down(); await page.mouse.move(q.x + q.width / 2, q.y + q.height + 77, { steps: 6 }); await page.mouse.up()
  await expect.poll(async () => (await zeit()).match(/\d\d:\d\d/g)[1]).toBe(plus(a1, 60))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await zurueck(page)
  await expect.poll(zeit).toBe(alt)
  await b.dragTo(page.locator('.plan-ohne h2'))
  await expect(page.locator('.plan-ohne .plan-karte', { hasText: kz })).toBeVisible()

  await gehe(page, '/auftraege')
  // irgendein angenommener Auftrag ohne Positionen: welcher das ist, wechselt mit dem Datum
  await page.locator('tbody tr.klick', { hasText: 'Angenommen' }).filter({ has: page.getByRole('cell', { name: '–', exact: true }) }).first().click()
  for (const n of [1, 2, 3]) { await page.getByRole('button', { name: '+ Arbeitszeit' }).click(); await expect(page.locator('#positionen tbody .griff')).toHaveCount(n === 1 ? 0 : n) }
  const felder = page.locator('#positionen').getByLabel('Bezeichnung')
  for (const [i, t] of ['Eins', 'Zwei', 'Drei'].entries()) { await felder.nth(i).fill(t); await felder.nth(i).blur(); await expect(page.locator('#positionen tbody .griff')).toHaveCount(3); await page.waitForTimeout(300) }
  const namen = () => felder.evaluateAll((l) => l.map((x) => x.value))
  await expect.poll(namen).toEqual(['Eins', 'Zwei', 'Drei'])
  const zeile = page.locator('#positionen tbody tr').nth(2), h = (await zeile.boundingBox()).height
  await page.locator('#positionen tbody .griff').first().dragTo(zeile, { targetPosition: { x: 200, y: h - 4 } })
  await expect.poll(namen).toEqual(['Zwei', 'Drei', 'Eins'])
})

test('Bühnenplan und Woche: Auto auf die Bühne, Termin auf anderen Tag mit neuer Uhrzeit, Halle und Tafel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1500 })
  await start(page, '/plan')
  const wahl = (n) => page.getByRole('group', { name: 'Kalenderansicht' }).getByRole('button', { name: n, exact: true }).click()
  const ziehe = async (von, x, y, waehrend) => {
    const r = await von.boundingBox()
    await page.mouse.move(r.x + 20, r.y + 10); await page.mouse.down(); await page.mouse.move(x, y, { steps: 8 })
    if (waehrend) await waehrend()
    await page.mouse.up()
  }
  // y so, dass die Oberkante der Karte auf der gewünschten Minute liegt (Plan ab 07:00, 1,3 Pixel je Minute)
  const hoehe = async (spalte, min) => { const r = await spalte.boundingBox(); const ab = await page.locator('.plan-zeiten span').first().innerText(); return [r.x + 30, r.y + (min - Number(ab.slice(0, 2)) * 60) * 1.3 + 10] }
  await expect(page.locator('.plan-raster')).toBeVisible()             // der Bühnenplan ist die erste Ansicht
  const karte = page.locator('.plan-karte').first(), kz = await karte.locator('b').innerText()
  const buehne2 = page.locator('.plan-spalte').nth(1)
  await ziehe(karte, ...await hoehe(buehne2, 600), async () => {
    await expect(page.locator('.plan-hier')).toContainText('10:00')
    await expect(page.locator('.zug-schild small')).toHaveText('Bühne 2, 10:00 Uhr')
  })
  await expect(buehne2.locator('.plan-block', { hasText: kz })).toContainText('10:00')
  await expect(page.locator('.plan-karte', { hasText: kz })).toHaveCount(0)
  await expect(page.locator('.zug-bild')).toHaveCount(0)
  // Woche: von 10:00 auf einen anderen Tag, 13:00 bis 14:00. Die alte Uhrzeit bleibt nicht hängen
  await wahl('Woche')
  const block = page.locator('.plan-spalte .plan-block', { hasText: kz }), heute = page.locator('.plan-kopfzeile > .heute')
  await expect(block).toBeVisible()
  const spalten = page.locator('.plan-spalte'), n = await heute.evaluate((e) => [...e.parentElement.children].indexOf(e) - 1), koepfe = await heute.evaluate((e) => [...e.parentElement.children].slice(1).map((x) => x.textContent))
  const ziel = spalten.nth(koepfe.findLastIndex((t, i) => i !== n && i < 5 && t.includes('belegt')))   // ein offener Tag, kein Feiertag
  await ziehe(block, ...await hoehe(ziel, 780))
  await expect(ziel.locator('.plan-block', { hasText: kz })).toContainText('13:00–14:00')
  await zurueck(page)
  await expect(spalten.nth(n).locator('.plan-block', { hasText: kz })).toContainText('10:00–11:00')
  // auf den Knopf einer Bühne: nur der Platz ändert sich
  const knopf = page.locator('[data-ziel^="platz:"]', { hasText: 'Reifenplatz' }), k = await knopf.boundingBox()
  await ziehe(block, k.x + 20, k.y + 20)
  await expect(block).toContainText('10:00–11:00')
  await expect(page.locator('.toast.ok').last()).toContainText('10:00')

  for (const pfad of ['/halle', '/leitstand', '/']) {
    await gehe(page, pfad)
    const brett = page.getByRole('group', { name: 'Bühnen' }), b1 = brett.getByRole('region', { name: 'Bühne 1' }), b2 = brett.getByRole('region', { name: 'Bühne 2' })
    await expect(b1).toContainText('RO-MM 123')
    await b1.locator('.buehnen-auto', { hasText: 'RO-MM 123' }).dragTo(b2)
    await expect(b2).toContainText('RO-MM 123')
    await zurueck(page)
    await expect(b1).toContainText('RO-MM 123')
  }
})

test('Auftrag: Einkaufspreis eintragen und ausblenden, am Handy in Reitern', async ({ page }) => {
  await start(page, '/')
  await page.locator('.ticket-karte', { hasText: 'RO-MM 123' }).click()
  const pos = page.locator('#positionen')
  const ek = pos.getByLabel('Einkaufspreis').first()
  await ek.fill('5,50'); await ek.blur()
  await expect(pos.locator('tbody tr').first()).toContainText('Ertrag 15,51')   // 5,5 l × 8,32 € − 5,5 × 5,50 €
  await pos.getByRole('button', { name: 'EK ausblenden' }).click()
  await expect(pos.getByLabel('Einkaufspreis')).toHaveCount(0)
  await expect(pos).not.toContainText(/Ertrag|Wareneinsatz/)
  await pos.getByRole('button', { name: 'EK anzeigen' }).click()
  await expect(ek).toHaveValue('5,50')
  for (const breite of [1440, 1080, 916, 768, 390, 360]) {
    await page.setViewportSize({ width: breite, height: 900 })
    const raus = await pos.evaluate((p) => { const r = p.querySelector('.card').getBoundingClientRect().right; return [...p.querySelectorAll('td, input, select, button')].filter((e) => e.getBoundingClientRect().right > r + 1).length })
    expect(raus, `Positionen bei ${breite}`).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `Seite bei ${breite}`).toBeLessThanOrEqual(breite)
  }
  const reiter = page.getByRole('group', { name: 'Bereich' }), annahme = page.getByRole('heading', { name: 'Fahrzeugannahme' })
  await expect(annahme).toBeHidden()
  await reiter.getByRole('button', { name: 'Auto & Kunde' }).click()
  await expect(annahme).toBeVisible()
  await expect(pos).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(annahme).toBeVisible(); await expect(pos).toBeHidden()   // am PC dieselben Reiter
  await reiter.getByRole('button', { name: 'Alles' }).click(); await expect(annahme).toBeVisible(); await expect(pos).toBeVisible()
})

test('Mit dem Finger: halten und ziehen verschiebt, wischen blättert', async ({ browser, baseURL }) => {
  const k = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, baseURL })
  const page = await k.newPage(), cdp = await k.newCDPSession(page)
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await start(page, '/auftraege')
  await page.getByRole('group', { name: 'Ansicht' }).getByRole('button', { name: 'Tafel' }).click()
  const reiter = page.getByRole('group', { name: 'Spalte' }).getByRole('button'), zahl = async (i) => Number(await reiter.nth(i).locator('b').innerText())
  const karte = page.locator('.ticket-spalte .ticket-karte').first()
  await expect(karte).toBeVisible()
  await page.evaluate(() => scrollTo(0, 0))
  const vorher = [await zahl(0), await zahl(3)], r = await karte.boundingBox(), z = await reiter.nth(3).boundingBox()
  const x = r.x + 60, y = r.y + 30
  // Halten, dann auf den Reiter „Fertig“
  await finger('touchStart', x, y); await page.waitForTimeout(500)
  await expect(page.locator('.zug-bild')).toBeVisible()
  for (let i = 1; i <= 8; i++) await finger('touchMove', x + (z.x + z.width / 2 - x) * i / 8, y + (z.y + z.height / 2 - y) * i / 8)
  await finger('touchEnd')
  await page.getByRole('button', { name: 'Alles Offene entfällt' }).click(); await page.getByRole('button', { name: 'Auto ist fertig' }).click()   // Endkontrolle
  await expect.poll(async () => [await zahl(0), await zahl(3)]).toEqual([vorher[0] - 1, vorher[1] + 1])
  await zurueck(page)
  await expect.poll(async () => [await zahl(0), await zahl(3)]).toEqual(vorher)
  // Schnell wischen: Seite blättert, nichts wird verschoben
  await finger('touchStart', x, 600)
  for (let i = 1; i <= 8; i++) { await finger('touchMove', x, 600 - i * 40); await page.waitForTimeout(16) }
  await finger('touchEnd')
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
  expect([await zahl(0), await zahl(3)]).toEqual(vorher)
  await k.close()
})

test('Angebot: vom Wunsch über PDF und Zusage bis zum Termin', async ({ page }) => {
  await start(page, '/')
  const spalte = (n) => page.getByRole('region', { name: n, exact: true })
  await spalte('Braucht Angebot').locator('.ticket-karte', { hasText: 'Zahnriemen' }).click()
  await page.getByRole('button', { name: 'Zum Angebot' }).click()
  await page.getByRole('button', { name: 'PDF ansehen' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Kostenvoranschlag AN-')
  const laden = page.waitForEvent('download')
  await dialog.getByRole('button', { name: /speichern|herunterladen/i }).first().click()
  expect((await laden).suggestedFilename()).toMatch(/^Kostenvoranschlag_AN-.*\.pdf$/)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Per E-Mail senden' }).click()
  await dialog.getByLabel('An', { exact: true }).fill('kunde@example.org')
  await dialog.getByRole('button', { name: 'Vorschau (Demo)' }).click()
  await expect(page.getByRole('dialog')).toContainText('Kostenvoranschlag_AN-')
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).last().click()
  await page.getByRole('button', { name: 'Schon verschickt' }).click()
  await page.getByRole('button', { name: 'Kunde sagt zu' }).click()
  await expect(page.getByText('Jetzt oben einen Termin eintragen.')).toBeVisible()
  await gehe(page, '/')
  await expect(spalte('Kommt bald').locator('.ticket-karte', { hasText: 'Zahnriemen' })).toContainText('Termin fehlt')
})

test('Stempeluhr: einstempeln, wechseln, überall sichtbar, Chef sieht wer woran arbeitet', async ({ page }) => {
  await start(page, '/')
  const wer = page.locator('.card', { hasText: 'Wer arbeitet gerade' })
  await expect(page.getByRole('region', { name: 'Auf dem Hof', exact: true }).locator('.ticket-karte', { hasText: 'RO-MM 123' })).toContainText('Gerade dran: Lukas, Stefan')
  await page.getByRole('button', { name: 'Auswertung' }).click(); await expect(wer.locator('.stempel-liste li')).toHaveCount(2); await expect(wer).toContainText('Stefan')
  await expect(page.locator('.stempel-leiste')).toHaveCount(0)

  await gehe(page, '/stempeluhr')
  await page.getByRole('button', { name: 'Einstempeln: RO-MM 123' }).click()
  const leiste = page.locator('.stempel-leiste')
  await expect(leiste).toContainText('RO-MM 123')
  await expect(wer.locator('.stempel-liste li')).toHaveCount(3)      // drei am selben Auto, jeder mit eigener Uhr
  // Wechseln: genau eine eigene Uhr läuft, das neue Auto ist jetzt in Arbeit
  const anderes = page.locator('.autos-liste li', { hasNotText: 'RO-MM 123' }).first(), kz = await anderes.locator('.kz').innerText()
  await anderes.getByRole('button', { name: /^Einstempeln/ }).click()
  await expect(leiste).toHaveCount(1)
  await expect(leiste).toContainText(kz)
  await gehe(page, '/rechnungen')
  await expect(leiste).toContainText(kz)
  await leiste.getByRole('button', { name: 'Ausstempeln' }).click()
  await expect(leiste).toHaveCount(0)
  // Der Chef stempelt jemanden aus, der es vergessen hat
  await gehe(page, '/stempeluhr')
  await page.getByRole('button', { name: 'Stefan ausstempeln' }).click()
  await expect(wer.locator('li', { hasText: 'Stefan' })).toContainText('gerade nicht eingestempelt')
  await expect(wer.locator('li', { hasText: 'Lukas' }).locator('.kz')).toHaveText('RO-MM 123')
})
