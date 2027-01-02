// Kundenakte und Rechnung am Handy: kurz, nichts fehlt, am PC alles sichtbar
import { test, expect } from '@playwright/test'

test('Handy: Kundenakte in Reitern, feste Rechnungspositionen in zwei Zeilen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const titel = { Akte: ['Kontakt', 'Fahrzeuge', 'Aufträge', 'Rechnungen'], Technik: ['Technische Fahrzeugakte', 'Wartungsintervalle', 'Technisches Archiv'], Nachrichten: ['Kundenportal', 'Datenschutz', 'Erinnerungen & Nachrichten'] }
  const karte = (n) => page.locator('.page .card h2').filter({ hasText: new RegExp(`^${n}$`) })
  await page.evaluate(() => { location.hash = '#/kunden' })
  await page.locator('tbody tr').nth(2).click()
  for (const n of Object.values(titel).flat()) await expect(karte(n)).toBeVisible()          // PC: alles auf einmal
  await page.setViewportSize({ width: 390, height: 844 })
  const reiter = page.getByRole('group', { name: 'Bereich' })
  for (const [r, namen] of Object.entries(titel)) {
    await reiter.getByRole('button', { name: r }).click()
    for (const [r2, l] of Object.entries(titel)) for (const n of l) await expect(karte(n)).toBeVisible({ visible: r2 === r })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect(namen.length).toBeGreaterThan(0)
  }
  await page.evaluate(() => { location.hash = '#/rechnungen' })
  await page.locator('tbody tr', { hasText: 'RE-' }).first().click()
  const zeilen = page.locator('.positionen-liste.fest tbody tr')
  await expect(zeilen.first()).toBeVisible()
  for (const breite of [390, 360]) {
    await page.setViewportSize({ width: breite, height: 844 })
    const m = await zeilen.evaluateAll((l) => l.map((z) => ({ hoehe: z.offsetHeight - z.querySelector('.f-bezeichnung').offsetHeight, raus: [...z.children].some((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'none') })))
    for (const z of m) { expect(z.hoehe).toBeLessThan(70); expect(z.raus).toBe(false) }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(breite)
  }
})

test('Speisekarte: Einzelne Arbeiten ergeben die Monatssumme, auch in älteren Monaten', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/pakete' })
  const karte = page.locator('.zusatz-ertrag'), cent = (t) => Math.round(Number(t.replace(/[^\d,-]/g, '').replace(',', '.')) * 100)
  const [monate, einzeln] = [karte.locator('table').nth(0).locator('tbody tr'), karte.locator('table').nth(1).locator('tbody tr')]
  await expect(monate).toHaveCount(6)
  for (const i of [1, 5]) {
    const z = monate.nth(i), name = await z.getByRole('button').innerText()
    await z.getByRole('button').click()
    await expect(karte.locator('h3')).toHaveText(`Im Einzelnen, ${name}`)
    const summe = cent(await z.locator('td').nth(3).innerText())
    expect(summe).toBeGreaterThan(0)
    expect((await einzeln.locator('td:last-child').allInnerTexts()).reduce((s, t) => s + cent(t), 0)).toBe(summe)
    expect(cent(await z.locator('td').nth(1).innerText()) + cent(await z.locator('td').nth(2).innerText())).toBe(summe)
    expect(cent(await karte.locator('.gross-zahl').innerText())).toBe(summe)
  }
})

test('Lange Listen: erst der Anfang, die Suche findet trotzdem alles', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/rechnungen' })
  const zeilen = page.locator('tbody tr'), mehr = page.locator('.mehr-zeigen button')
  await expect(zeilen).toHaveCount(30)
  const noch = Number((await mehr.innerText()).match(/noch (\d+)/)[1])
  await mehr.click()
  await expect(zeilen).toHaveCount(80)
  await expect(mehr).toHaveText(noch - 50 > 50 ? `Weitere 50 zeigen (noch ${noch - 50})` : /Restliche|Noch 1/)
  while (await mehr.count()) await mehr.click()
  await expect(zeilen).toHaveCount(30 + noch)
  const letzte = (await zeilen.last().innerText()).match(/RE-\d{4}-\d+/)[0]
  // Neu geöffnet steht wieder nur der Anfang da, die Suche findet die letzte Rechnung trotzdem
  await page.evaluate(() => { location.hash = '#/kunden' }); await expect(page.locator('.page-head h1')).toContainText('Kunden')
  await page.evaluate(() => { location.hash = '#/rechnungen' }); await expect(zeilen).toHaveCount(30)
  await page.getByPlaceholder('Nr., Kunde …').fill(letzte)
  await expect(zeilen).toHaveCount(1); await expect(zeilen).toContainText(letzte); await expect(mehr).toHaveCount(0)
})

test('Handy: Einstellungen in Bereichen, Eingaben bleiben beim Zuklappen, Links führen ans Ziel', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/einstellungen' })
  const karte = (n) => page.locator('.page .card h2', { hasText: n }).first(), alle = ['Firma', 'Arbeitszeit pro Woche', 'Darstellung', 'Mahnwesen', 'Datensicherung', 'Änderungsprotokoll']
  // PC: links das Menü, rechts nur der gewählte Bereich; die Suche findet auch Beschriftungen in den Bereichen
  const menue = page.getByRole('navigation', { name: 'Bereiche der Einstellungen' }); await expect(karte('Firma')).toBeVisible(); await expect(karte('Mahnwesen')).toBeHidden()
  await menue.getByLabel('Einstellung suchen').fill('basiszins'); await expect(menue.getByRole('button')).toHaveCount(1); await menue.getByRole('button', { name: 'Mahnungen' }).click(); await expect(karte('Mahnwesen')).toBeVisible(); await expect(karte('Firma')).toBeHidden()
  await menue.getByLabel('Einstellung suchen').fill(''); for (const [b, n] of [['Datensicherung', 'Datensicherung'], ['Prüfung und Protokoll', 'Änderungsprotokoll'], ['Firma', 'Firma']]) { await menue.getByRole('button', { name: b }).click(); await expect(karte(n)).toBeVisible() }
  await page.evaluate(() => { location.hash = '#/kunden' }); await page.evaluate(() => { location.hash = '#/einstellungen' })
  await expect(page.locator('.bereich-knopf').first()).toBeHidden()
  await page.setViewportSize({ width: 360, height: 780 })
  for (const n of alle) await expect(karte(n)).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(1600)
  const firma = page.getByRole('button', { name: /^Firma Anschrift/ })
  await firma.click()
  await page.getByLabel('Website').fill('www.beispiel.test')
  await firma.click(); await expect(karte('Firma')).toBeHidden(); await firma.click()
  await expect(page.getByLabel('Website')).toHaveValue('www.beispiel.test')
  await page.evaluate(() => { location.hash = '#/kunden' })
  await expect(page.getByRole('heading', { name: 'Kunden', level: 1 })).toBeVisible()
  await page.evaluate(() => { location.hash = '#/einstellungen?b=sicherung' })
  await expect(karte('Datensicherung')).toBeInViewport()
  await expect(karte('Firma')).toBeHidden()
})

test('Handy: Nachkalkulation und Steuerberater kurz, alle Zeilen und Angaben erreichbar', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  const hoehe = () => page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth])
  await page.evaluate(() => { location.hash = '#/steuerberater' })
  const karte = page.locator('.card', { hasText: 'Ausgangsrechnungen buchen' }), zeilen = karte.locator('tbody tr')
  await expect(zeilen).toHaveCount(15)
  await expect(zeilen.first()).toContainText(/RE-\d{4}-\d+.*\d{4,5} [SH] \/ \d{4}/)
  let [h, b] = await hoehe(); expect(h).toBeLessThan(4500); expect(b).toBeLessThanOrEqual(360)
  for (const c of await karte.locator('input[type=checkbox]').all()) expect((await c.boundingBox()).width).toBeGreaterThanOrEqual(20)
  const zahl = Number(await karte.locator('.stat', { hasText: 'Buchungen' }).first().locator('.stat-value').innerText())
  while (await karte.locator('.mehr-zeigen button').count()) await karte.locator('.mehr-zeigen button').click()
  await expect(zeilen).toHaveCount(zahl)
  await page.evaluate(() => { location.hash = '#/nachkalkulation' })
  await expect(page.locator('.card', { hasText: 'Rentabilität nach' }).locator('tbody tr')).toHaveCount(10)
  ;[h, b] = await hoehe(); expect(h).toBeLessThan(5000); expect(b).toBeLessThanOrEqual(360)
})

test('Übersicht: Listen kurz, aber jede sagt, wie viel noch kommt', async ({ page }) => {
  await page.goto('/')
  const heute = page.locator('.heute-karte'), rechnungen = page.locator('.card', { has: page.getByRole('heading', { name: 'Überfällige Rechnungen' }) })
  await expect(heute.locator('li').first()).toBeVisible({ timeout: 120000 })
  // Wie viele Rechnungen überfällig sind, hängt vom Tag ab: Bei höchstens vier darf kein Knopf stehen. Den Knopf prüft dann die HU-Liste.
  const hu = page.locator('.card', { has: page.getByRole('heading', { name: /^HU fällig in 30 Tagen/ }) })
  const pruefen = async ([karte, zeilen, kurz]) => {
    await expect(karte.locator(zeilen)).toHaveCount(kurz)
    const knopf = karte.getByRole('button', { name: /^(Noch|Restliche) \d+ zeigen$/ }), rest = Number((await knopf.innerText()).match(/\d+/)[0])
    await knopf.click()
    await expect(karte.locator(zeilen)).toHaveCount(kurz + rest)
  }
  const spaeter = heute.getByRole('button', { name: /^Wenn Zeit ist \(\d+\)/ }), vorher = await heute.locator('li').count(), n = Number((await spaeter.innerText()).match(/\d+/)[0]); await spaeter.click(); await expect(heute.locator('li')).toHaveCount(vorher + n); await page.getByRole('button', { name: 'Auswertung' }).click()
  await expect(rechnungen.locator('tbody tr').first()).toBeVisible(); await expect(hu.locator('tbody tr').first()).toBeVisible()
  const mitKnopf = []
  for (const karte of [rechnungen, hu]) {
    const n = await karte.locator('tbody tr').count(); expect(n).toBeLessThanOrEqual(4)
    if (n === 4 && await karte.getByRole('button', { name: /zeigen$/ }).count()) mitKnopf.push([karte, 'tbody tr', 4])
  }
  expect(mitKnopf.length).toBeGreaterThan(0)
  for (const x of mitKnopf) await pruefen(x)
  expect(new URL(page.url()).hash).toMatch(/^(#\/)?$/)   // Knopf öffnet keine Rechnung
})

test('Aktion an Kunden: auch Treffer nach den ersten 50 sind wählbar', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/kundenbindung' })
  await page.locator('.tabs, .chips, .page').getByRole('button', { name: /Aktion/ }).first().click()
  await page.getByLabel('Einwilligung in Werbung').selectOption('egal')
  await page.getByLabel('Letzter Besuch älter als').selectOption('0')
  const karte = page.locator('.card', { hasText: 'Aktion an ausgewählte Kunden' }), zeilen = karte.locator('tbody tr')
  await expect(zeilen).toHaveCount(50)
  await zeilen.first().getByRole('checkbox').check()
  await karte.locator('.mehr-zeigen button').click()
  await expect(zeilen).toHaveCount(100)
  await zeilen.nth(80).getByRole('checkbox').check()
  await expect(zeilen.first().getByRole('checkbox')).toBeChecked()
  // Demokunden haben meist keine E-Mail: Die Zahl am Knopf zählt nur, wer wirklich etwas bekommt
  const alle = Number((await karte.getByText(/^\d+ Kunden passen/).innerText()).match(/\d+/)[0])
  while (await karte.locator('.mehr-zeigen button').count()) await karte.locator('.mehr-zeigen button').click()
  await expect(zeilen).toHaveCount(alle)
})

test('Handy: Artikel und Speisekarte kompakt, Lagerknopf und Preise erreichbar', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 780 })
  for (const [s, was] of [['/artikel', /EK [\d.,]+\s€ · VK [\d.,]+\s€/], ['/pakete', /EK [\d.,]+\s€/]]) {
    await page.evaluate((h) => { location.hash = h }, '#' + s)
    const zeilen = page.locator('.karten tr.klick')
    await expect(zeilen.first()).toContainText(was)
    const hoehen = await zeilen.evaluateAll((l) => l.map((z) => z.offsetHeight).sort((a, b) => a - b))
    expect(hoehen[Math.floor(hoehen.length / 2)]).toBeLessThan(145)   // auf Linux ist die Schrift breiter, da bricht eine Zeile mehr um
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  }
  await page.evaluate(() => { location.hash = '#/artikel' })
  const lager = page.locator('.karten tr.klick').getByRole('button', { name: 'Lager' }).first()
  expect(await lager.evaluate((b) => b.offsetHeight)).toBeGreaterThanOrEqual(44)
  await lager.click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('Handy: Tippflächen groß genug, nichts verdeckt seinen Nachbarn', async ({ page }) => {
  test.setTimeout(180000)
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 390, height: 844 })
  for (const s of ['/', '/stempeluhr', '/halle', '/auftraege', '/teile-zuordnen', '/kundenbindung', '/plan?r=einstellungen', '/leihwagen', '/tickets']) {
    await page.evaluate((h) => { location.hash = h }, '#' + s)
    await expect(page.locator('main')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    const fehler = await page.evaluate(() => {
      const l = []
      for (const e of [...document.querySelectorAll('main :is(button, input, select, summary)')].slice(0, 150)) {
        const z = e.matches('[type=checkbox], [type=radio]') ? e.closest('label') || e : e
        const r = z.getBoundingClientRect()
        if (!r.width || !r.height || e.disabled) continue
        const wer = `${e.tagName}.${e.className} „${(z.innerText || e.getAttribute('aria-label') || '').slice(0, 30)}“`
        if (!e.matches('.link, td input, .zelle input') && r.height < 43.5) l.push(`${wer} nur ${Math.round(r.height)} px hoch`)
        e.scrollIntoView({ block: 'center', inline: 'center' })
        const m = e.getBoundingClientRect(), o = document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2)
        if (o?.matches('.link') && o !== e && !o.contains(e) && !e.contains(o)) l.push(`${wer} verdeckt von „${o.innerText}“`)
      }
      return l
    })
    expect(fehler, s).toEqual([])
  }
})

test('Handy: Dialog behält Titel, Schließen und Speichern im Bild, Esc schließt nur den obersten', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.setViewportSize({ width: 360, height: 560 })
  await page.evaluate(() => { location.hash = '#/pakete' })
  await page.locator('.karten tr.klick', { hasText: 'Ölwechsel-Paket' }).click()
  const dialog = page.getByRole('dialog', { name: 'Paket: Ölwechsel-Paket' })
  await expect(dialog).toBeVisible()
  await dialog.evaluate((d) => { d.scrollTop = d.scrollHeight })
  expect(await dialog.evaluate((d) => d.scrollTop)).toBeGreaterThan(100)
  for (const n of ['Schließen', 'Speichern']) await expect(dialog.getByRole('button', { name: n, exact: true })).toBeInViewport({ ratio: 1 })
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).last().click()
  await expect(page.getByRole('dialog')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Schließen', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.karten tr.klick', { hasText: 'Ölwechsel-Paket' })).toBeVisible()
})

test('Kunden binden: lange Erinnerungsliste erst kurz, der Rest auf Knopfdruck', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => { location.hash = '#/kundenbindung' })
  const karte = page.locator('.card', { hasText: 'HU fällig (' }), zeilen = karte.locator('.freigabe-zeile')
  await expect(zeilen).toHaveCount(15)
  const alle = Number(/HU fällig \((\d+)\)/.exec(await karte.innerText())[1])
  expect(alle).toBeGreaterThan(15)
  while (await karte.locator('.mehr-zeigen button').count()) await karte.locator('.mehr-zeigen button').click()
  await expect(zeilen).toHaveCount(alle)
})

test('Handy mit großer Schrift: Schrift wächst mit, nichts ragt aus dem Bild oder aus seinem Knopf', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  const schrift = (px) => cdp.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: px } })   // wie in den Browser-Einstellungen
  await cdp.send('Page.enable')
  await page.goto('/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const grund = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
  expect(await grund()).toBe(15)                                          // normale Einstellung im Standarddesign
  await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important }' })   // breite Geräteschrift
  for (const px of [16, 21, 32]) {
    await schrift(px)
    await expect.poll(grund).toBeCloseTo(px * 0.9375, 1)
    for (const h of ['/', '/halle', '/auftraege', '/plan', '/mahnwesen', '/checkin', '/mobil', '/bestellungen']) {
      await page.evaluate((x) => { location.hash = '#' + x }, h)
      await expect(page.locator('.laden')).toHaveCount(0)
      const m = await page.evaluate(() => ({ breite: document.documentElement.scrollWidth, raus: [...document.querySelectorAll('.btn, .mobil-leiste a, .mobil-leiste button')].filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 2).map((e) => e.innerText) }))
      expect.soft(m.breite, `${h} bei ${px}`).toBeLessThanOrEqual(390)
      expect.soft(m.raus, `${h} bei ${px}`).toEqual([])
    }
  }
})

test('Zurück-Taste schließt zuerst das offene Fenster und führt sonst wie gewohnt eine Seite zurück', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/')
  await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  const geh = (h) => page.evaluate((x) => { const a = document.createElement('a'); a.href = '#' + x; document.body.append(a); a.click(); a.remove() }, h)
  const zurueck = () => page.evaluate(() => window.history.back()), fenster = page.getByRole('dialog')
  await geh('/plan')
  const neu = page.getByRole('button', { name: '+ Termin' })
  // offen → Zurück schließt nur das Fenster
  await neu.click(); await expect(fenster).toBeVisible()
  await zurueck(); await expect(fenster).toHaveCount(0)
  await expect(page).toHaveURL(/#\/plan$/); await expect(neu).toBeVisible()
  // mehrmals mit ✕ geschlossen → ein einziges Zurück verlässt die Seite
  for (let i = 0; i < 3; i++) { await neu.click(); await fenster.getByRole('button', { name: 'Schließen' }).click(); await expect(fenster).toHaveCount(0) }
  await zurueck(); await expect(page).toHaveURL(/#\/$/)
  // Adresse von Hand geändert, nachdem ein Fenster offen war: neue Seite bleibt stehen
  const tippe = (h) => page.evaluate((x) => { location.hash = '#' + x }, h)
  await tippe('/plan'); await neu.click(); await fenster.getByRole('button', { name: 'Schließen' }).click(); await expect(fenster).toHaveCount(0)
  await tippe('/kunden'); await page.waitForTimeout(400); await expect(page).toHaveURL(/#\/kunden$/)
  await geh('/')
  // Menü „Mehr“ → andere Seite → Zurück zur vorigen, ohne dass das Menü wieder aufgeht
  await page.locator('.mobil-leiste button').last().click(); await expect(fenster).toBeVisible()
  await fenster.getByLabel('Bereich finden').fill('Tickets'); await fenster.getByRole('link', { name: 'Tickets' }).click()
  await expect(page).toHaveURL(/#\/tickets$/); await expect(fenster).toHaveCount(0)
  // Ticket öffnen und mit ✕ schließen: Zurück öffnet es nicht noch einmal
  await geh('/tickets?neu=1'); await expect(fenster).toBeVisible()
  await fenster.getByRole('button', { name: 'Schließen' }).click(); await expect(fenster).toHaveCount(0)
  await zurueck(); await page.waitForTimeout(400)
  await expect(fenster).toHaveCount(0); await expect(page).toHaveURL(/#\/tickets$/)
  await zurueck(); await expect(page).toHaveURL(/#\/$/); await expect(fenster).toHaveCount(0)
})

test('Drucken: nur der Inhalt, hell, auch im Nachtmodus und aus einem Dialog', async ({ page }) => {
  await page.goto('/#/rechnungen')
  await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 120000 })
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: 703, height: 1000 })   // A4 ohne Ränder
  for (const w of ['.side', '.mobil-leiste', '.demo-leiste', '.page-nav', '.btn']) await expect(page.locator(w).filter({ visible: true }), w).toHaveCount(0)
  await expect(page.locator('tbody tr').first()).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.card')).backgroundColor)).toBe('rgb(255, 255, 255)')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(703)
  await page.emulateMedia({ media: 'screen' }); await page.setViewportSize({ width: 1200, height: 900 })
  await page.goto('/#/kunden'); await page.getByRole('button', { name: 'Neuer Kunde' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('dialog').getByRole('heading').first()).toBeVisible()
  await expect(page.locator('tbody tr').first()).toBeHidden()
})
