// Praxistests: ein Betrieb fängt mit leerer Datenbank an und arbeitet einen Fall komplett durch.
// Echte App, echte Rechte (nachgebautes Supabase). Beschreibung aller Fälle: TESTFAELLE.md
import { test, expect } from '@playwright/test'
import { code2fa, nachbauStarten } from './supabase-nachbau.mjs'
import { seitenRecht } from '../../src/lib/rechte.js'

const CHEF = ['chef@test.example', 'Chef-Testwort-1'], MIT = ['geselle@test.example', 'Geselle-Testwort-1']
const SEITEN = ['/', '/stempeluhr', '/scannen', '/neues', '/halle', '/mobil', '/leitstand', '/plan', '/plan?r=erinnern', '/tagesabschluss', '/team', '/nachweise', '/checkin', '/auftraege', '/leihwagen', '/dokumente', '/rechnungen', '/chat', '/tickets', '/kunden', '/reifenhotel', '/kundenbindung',
  '/bank', '/mahnwesen', '/nachkalkulation', '/kooperation', '/hu', '/artikel', '/lager', '/bestellungen', '/retouren', '/wareneingang', '/teile-zuordnen', '/posteingang', '/lieferanten', '/inventur', '/pakete',
  '/steuerberater', '/datenuebernahme', '/datenschutz', '/datenschutz?r=fristen', '/datenschutz?r=verzeichnis', '/datenschutz?r=angaben', '/datenschutz?r=widerruf', '/einstellungen']
// 1×1-Pixel-JPEG reicht als Foto nicht (App verkleinert es), darum ein kleines PNG
const BILD = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==', 'base64')

test.describe.configure({ mode: 'serial' })
/** @type {Awaited<ReturnType<typeof nachbauStarten>>} */
let s
let seite, kontext, fehler
const wert = {}

test.beforeAll(async () => { s = await nachbauStarten() })
test.afterAll(async () => { await s?.beenden() })

/** Unumkehrbares wirkt erst nach dem Halten */
const HALTEN = { delay: 950 }
async function neuesGeraet(browser, opt = {}) {
  const k = await browser.newContext({ baseURL: s.adresse, viewport: { width: 1360, height: 900 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', ...opt })
  const p = await k.newPage(), f = []
  p.on('console', (m) => { if (m.type() === 'error') f.push(m.text().slice(0, 300)) })
  p.on('pageerror', (e) => f.push('pageerror: ' + e.message))
  return { k, p, f }
}
async function anmelden(p, [mail, wort]) {
  await p.goto('/')
  await p.getByLabel('E-Mail').fill(mail)
  await p.getByLabel('Passwort').fill(wort)
  await p.getByRole('button', { name: 'Anmelden' }).click()
}
async function gehe(p, hash) {
  await p.evaluate((h) => { location.hash = h }, '#' + hash)
  await expect(p.locator('.laden')).toHaveCount(0)
  await p.waitForTimeout(150)
}
const dialog = (p) => p.getByRole('dialog').last()
const knopf = (p, name) => p.getByRole('button', { name, exact: true })

test.beforeEach(async ({ browser }) => {
  if (!kontext) ({ k: kontext, p: seite, f: fehler } = await neuesGeraet(browser))
  fehler.length = 0; s.protokoll.length = 0
})

/** Alle Gruppen der Seitenleiste aufklappen. Sonst fehlt ein Punkt nur, weil seine Gruppe zu ist */
const gruppenAuf = async (menue) => { const zu = menue.locator('.gruppe[aria-expanded="false"]'); while (await zu.count()) await zu.first().click() }

test('A1 Falsches Passwort: verständliche Meldung, kein Zugang', async () => {
  await s.kontoAnlegen(...CHEF)
  await anmelden(seite, [CHEF[0], 'falsch'])
  await expect(seite.locator('.fehler')).toHaveText('E-Mail oder Passwort falsch.')
})

test('A2 Erstes Konto ist Chef und wird zu den Firmendaten geführt', async () => {
  await anmelden(seite, CHEF)
  await expect(seite.getByText('Willkommen! Bitte zuerst die Firmendaten eintragen.')).toBeVisible()
  expect((await s.sql('select rolle from mitarbeiter_zugang'))[0].rolle).toBe('chef')
})

test('A3 Firmendaten speichern', async () => {
  for (const [l, w] of [['Firmenname *', 'Testwerkstatt'], ['Inhaber', 'Toni Test'], ['Straße', 'Teststr. 1'], ['PLZ', '83022'], ['Ort', 'Teststadt'], ['Telefon', '08031 000000'], ['E-Mail', 'werkstatt@test.example'], ['Steuernummer', '156/000/00000'], ['IBAN', 'DE02120300000000202051']]) await seite.getByLabel(l, { exact: true }).fill(w)
  // Eingetipptes bleibt beim Wechsel des Bereichs stehen, gespeichert wird alles zusammen
  await seite.getByRole('navigation', { name: 'Bereiche der Einstellungen' }).getByRole('button', { name: 'Preise und Steuern' }).click(); await seite.getByLabel('Stundensatz netto (€)', { exact: true }).fill('95,50')
  await knopf(seite, 'Speichern').first().click()
  await expect(seite.getByText('Firmendaten gespeichert')).toBeVisible()
  const [f] = await s.sql('select name, stundensatz_netto, iban from firma')
  expect(f).toEqual({ name: 'Testwerkstatt', stundensatz_netto: 95.5, iban: 'DE02120300000000202051' })
  expect(fehler).toEqual([])
})

test('A4 Alle Seiten öffnen mit leerem Betrieb ohne Fehler', async () => {
  // Leere Listen sagen, wie es weitergeht, statt nur „Keine Einträge“
  for (const [h, was] of [['/kunden', 'Noch keine Kunden.'], ['/auftraege', 'Gerade ist kein Auftrag offen.'], ['/rechnungen', 'Noch keine Rechnungen.'], ['/artikel', 'Noch keine Artikel.'], ['/lieferanten', 'Noch keine Lieferanten.'],
    ['/wareneingang', 'Noch kein Wareneingang.'], ['/reifenhotel', 'Gerade sind keine Reifen eingelagert.'], ['/leihwagen?r=vertraege', 'Gerade ist kein Leihwagen reserviert']]) {
    await gehe(seite, h)
    await expect.soft(seite.locator('td.leer', { hasText: was }), h).toBeVisible()
  }
  await gehe(seite, '/kunden')
  await seite.getByLabel('Kunden und Fahrzeuge suchen').fill('gibt es nicht')
  await expect(seite.getByText('Kein Kunde und kein Auto gefunden.')).toBeVisible()
  for (const h of SEITEN) {
    fehler.length = 0; s.protokoll.length = 0
    await gehe(seite, h)
    expect.soft(await seite.locator('.fehler').allTextContents(), `Fehleranzeige ${h}`).toEqual([])
    expect.soft(fehler, `Konsole ${h}`).toEqual([])
    expect.soft(s.protokoll, `Abgelehnt ${h}`).toEqual([])
  }
})

test('B1 Kunde und Fahrzeug anlegen', async () => {
  await gehe(seite, '/kunden')
  await knopf(seite, '+ Neuer Kunde').click()
  for (const [l, w] of [['Vorname', 'Petra'], ['Nachname', "O'Prüfer-Ä"], ['Straße', 'Kundenweg 2'], ['PLZ', '83022'], ['Ort', 'Teststadt'], ['Mobil', '0170 0000000'], ['E-Mail', 'kundin@test.example']]) await dialog(seite).getByLabel(l, { exact: true }).fill(w)
  await knopf(dialog(seite), 'Speichern').click()
  await expect(seite.getByRole('heading', { name: /O'Prüfer-Ä/ })).toBeVisible()
  wert.kunde = seite.url().split('/').pop()
  await knopf(seite, '+ Fahrzeug').click()
  for (const [l, w] of [['Kennzeichen *', 'RO-TP 77'], ['Marke', 'VW'], ['Modell', 'Golf'], ['FIN', 'WVWZZZ1KZAW000001'], ['km-Stand', '120000']]) await dialog(seite).getByLabel(l, { exact: true }).fill(w)
  await knopf(dialog(seite), 'Speichern').click()
  await expect(seite.getByText('RO-TP 77', { exact: true })).toBeVisible()
  expect((await s.sql('select kundennr from kunde'))[0].kundennr).toBeTruthy()
  expect(fehler).toEqual([])
})

test('B2 Artikel, Lieferant und Wareneingang: Bestand stimmt', async () => {
  await gehe(seite, '/lieferanten')
  await knopf(seite, '+ Neuer Lieferant').click()
  await dialog(seite).getByLabel('Name *').fill('Teile Test GmbH')
  await knopf(dialog(seite), 'Speichern').click()
  await expect(seite.getByText('Teile Test GmbH')).toBeVisible()
  await gehe(seite, '/artikel')
  await knopf(seite, '+ Neuer Artikel').click()
  for (const [l, w] of [['Artikelnummer *', 'T-100'], ['Bezeichnung *', 'Ölfilter Test'], ['EK netto (€)', '10,00'], ['Fester VK netto (€)', '19,99']]) await dialog(seite).getByLabel(l, { exact: true }).fill(w)
  await knopf(dialog(seite), 'Speichern').click()
  await expect(seite.getByText('Ölfilter Test').first()).toBeVisible()
  await gehe(seite, '/wareneingang')
  await knopf(seite, '+ Neuer Wareneingang').click()
  await dialog(seite).getByLabel('Lieferant').selectOption({ label: 'Teile Test GmbH' })
  await dialog(seite).getByLabel('Lieferschein-Nr.').fill('LS-1')
  await knopf(dialog(seite), 'Anlegen').click()
  await seite.getByLabel('Artikel hinzufügen').fill('Ölfilter')
  await seite.locator('.search-select li').first().click()
  const zeile = seite.locator('tbody tr', { hasText: 'Ölfilter Test' })
  await zeile.locator('input').first().fill('5')
  await zeile.locator('input').first().blur()
  await expect.poll(async () => (await s.sql('select menge from wareneingang_position'))[0]?.menge).toBe(5)
  await knopf(seite, 'Ins Lager buchen').click()
  await knopf(dialog(seite), 'Buchen').click()
  await expect(seite.getByText('Wareneingang gebucht')).toBeVisible()
  expect((await s.sql("select bestand from v_lagerbestand where artikelnr = 'T-100'"))[0].bestand).toBe(5)
  expect(fehler).toEqual([])
})

test('B3 Check-in am Handy mit Foto und Unterschrift', async ({ browser }) => {
  const h = await neuesGeraet(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await anmelden(h.p, CHEF)
  await expect(h.p.locator('.mobil-leiste')).toBeVisible()
  await gehe(h.p, '/checkin')
  await h.p.getByLabel('Kennzeichen oder Name').fill('ro tp 77')
  await h.p.locator('.trefferliste button').first().click()
  const weiter = () => knopf(h.p, 'Weiter →').click()
  await weiter()
  await h.p.getByLabel(/^km-Stand/).fill('120500')
  // Tachofoto ohne eingerichtetes Auslesen: deutscher Hinweis, von Hand geht es weiter
  await h.p.locator('.halle-karte', { hasText: 'Tacho fotografieren' }).locator('input[type=file]').setInputFiles({ name: 'tacho.png', mimeType: 'image/png', buffer: BILD })
  await expect(h.p.locator('.toast.err')).toContainText('Das automatische Auslesen antwortet nicht. Bitte von Hand eintragen.')
  await expect(h.p.getByLabel(/^km-Stand/)).toHaveValue('120500')
  h.f.length = 0
  await h.p.locator('.rundum input[type=file]').first().setInputFiles({ name: 'vorne.png', mimeType: 'image/png', buffer: BILD })
  await expect(h.p.locator('.rundum img').first()).toBeVisible()
  await weiter()
  await weiter()
  await h.p.getByLabel('Kundenwunsch').fill('Ölwechsel bitte')
  await weiter()
  const c = h.p.locator('canvas.unterschrift')
  await c.scrollIntoViewIfNeeded()
  const r = await c.boundingBox()
  await h.p.mouse.move(r.x + 30, r.y + 40); await h.p.mouse.down(); await h.p.mouse.move(r.x + 120, r.y + 80); await h.p.mouse.move(r.x + 180, r.y + 30); await h.p.mouse.up()
  await h.p.getByRole('checkbox').check()
  await h.p.getByRole('button', { name: /Annehmen/ }).click()
  await expect(h.p.getByRole('heading', { name: 'RO-TP 77 angenommen' })).toBeVisible()
  const [a] = await s.sql('select id, km_stand, kundenwunsch, unterschrieben_am from auftrag')
  expect([a.km_stand, a.kundenwunsch, !!a.unterschrieben_am]).toEqual([120500, 'Ölwechsel bitte', true])
  expect((await s.sql('select count(*)::int n from auftrag_foto where auftrag_id = $1', [a.id]))[0].n).toBe(2)
  wert.auftrag = a.id
  expect(s.protokoll).toEqual([]); expect(h.f).toEqual([])
  await h.k.close()
})

test('B4 Auftrag abrechnen: Preise, Steuer und Bestand', async () => {
  await gehe(seite, `/auftraege/${wert.auftrag}`)
  await knopf(seite, 'Weitere Aktionen').click(); await knopf(seite, '▶ In Arbeit').click()
  await seite.getByLabel('Artikel / Teil hinzufügen').fill('T-100')
  await seite.locator('.search-select li').first().click()
  await expect.poll(async () => (await s.sql('select count(*)::int n from auftragsposition'))[0].n).toBe(1)
  await knopf(seite, '+ Arbeitszeit').click()
  await expect.poll(async () => (await s.sql('select count(*)::int n from auftragsposition'))[0].n).toBe(2)
  await expect(knopf(seite, '✔ Fertig')).toBeEnabled()
  await seite.waitForTimeout(700)   // derselbe Knopf wie „In Arbeit“: kurz gesperrt (E14)
  await knopf(seite, '✔ Fertig').click(); await seite.getByRole('dialog', { name: 'Endkontrolle' }).getByRole('button', { name: 'Alles Offene entfällt' }).click(); await knopf(seite, 'Auto ist fertig').click()
  await expect(seite.getByText('Kunde: abholbereit')).toBeVisible()
  // Der orange Knopf ist immer der nächste Schritt
  await expect(seite.locator('.ablauf [aria-current=step]')).toHaveText('Rechnung')
  await expect(seite.locator('.page-head .btn.primary')).toHaveText('Rechnung erstellen')
  await seite.waitForTimeout(700)
  await knopf(seite, 'Rechnung erstellen').click()
  await expect(seite).toHaveURL(/#\/rechnungen\/[0-9a-f-]{36}$/)
  wert.rechnung = seite.url().split('/').pop()
  // 19,99 + 95,50 = 115,49 netto, 19 % = 21,94, brutto 137,43
  await expect(seite.locator('.summen .gesamt')).toContainText('137,43')
  expect(fehler).toEqual([])
})

test('B4a Ohne Steuernummer oder Anschrift der Werkstatt kein Festschreiben', async () => {
  const [alt] = await s.sql('select steuernummer, strasse from firma')
  await s.sql("update firma set steuernummer = null, strasse = ' '")
  await seite.reload()
  await expect(seite.locator('.hinweis', { hasText: 'Straße, Steuernummer oder USt-IdNr.' })).toBeVisible()
  await knopf(seite, 'Festschreiben').click()
  await expect(seite.locator('.toast.err')).toContainText('Noch nicht möglich. In den Einstellungen fehlt: Straße, Steuernummer')
  expect((await s.sql('select status from rechnung where id = $1', [wert.rechnung]))[0].status).toBe('entwurf')
  await expect(s.sql('select rechnung_festschreiben($1)', [wert.rechnung])).rejects.toThrow(/In den Einstellungen fehlt: Straße, Steuernummer/)
  await s.sql('update firma set steuernummer = $1, strasse = $2', [alt.steuernummer, alt.strasse])
  await seite.reload()
  await expect(seite.locator('.summen .gesamt')).toContainText('137,43')
  await expect(seite.getByText('müssen auf jeder Rechnung stehen')).toHaveCount(0)
})

test('B5 Festschreiben: Nummer, PDF in der Ablage, Original unverändert', async () => {
  await knopf(seite, 'Festschreiben').click()
  // Das Fenster darf sich nicht bewegen, sonst rutscht der Knopf unter der Maus weg und das Halten bricht ab
  expect(await dialog(seite).evaluate((d) => [document.documentElement.hasAttribute('data-bewegung'), getComputedStyle(d).animationName])).toEqual([true, 'none'])
  await dialog(seite).getByRole('button', { name: /estschreiben$/ }).click(HALTEN)
  await expect(seite.getByText('Rechnung festgeschrieben')).toBeVisible()
  const [r] = await s.sql('select rechnungsnr, summe_brutto, pdf_pfad, pdf_sha256 from rechnung where id = $1', [wert.rechnung])
  expect(r.summe_brutto).toBe(137.43)
  const pdf = s.dateien.get(`belege/${r.pdf_pfad}`)
  expect(pdf.typ).toBe('application/pdf')
  expect(pdf.inhalt.subarray(0, 5).toString()).toBe('%PDF-')
  await knopf(seite, 'Original prüfen').click()
  await expect(seite.getByText('Das gespeicherte PDF ist unverändert')).toBeVisible()
  expect((await s.sql("select bestand from v_lagerbestand where artikelnr = 'T-100'"))[0].bestand).toBe(4)
  wert.nr = r.rechnungsnr
  // Ausgetauschte Datei fällt auf
  const echt = pdf.inhalt
  pdf.inhalt = Buffer.from('%PDF-1.4 gefälscht'); fehler.length = 0
  await seite.waitForTimeout(1000)   // Schutz vor Doppeltippen abwarten, sonst zählt der zweite Klick nicht
  await knopf(seite, 'Original prüfen').click()
  await expect(seite.locator('.toast.err').filter({ hasText: /Archiv|SHA|Prüfsumme|PDF/ }).first()).toBeVisible()
  pdf.inhalt = echt
})

test('B6 Festgeschriebene Rechnung lässt sich nicht ändern oder löschen, auch nicht an der App vorbei', async () => {
  const antwort = await seite.evaluate(async (id) => {
    const t = JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('-auth-token'))[1]).access_token
    const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }
    const ruf = async (m, p, b) => { const r = await fetch(`/rest/v1/${p}`, { method: m, headers: h, body: b && JSON.stringify(b) }); return [r.status, await r.text()] }
    return [await ruf('PATCH', `rechnung?id=eq.${id}`, { kopftext: 'x', summe_brutto: 1 }), await ruf('DELETE', `rechnung?id=eq.${id}`), await ruf('DELETE', `rechnungsposition?rechnung_id=eq.${id}`)]
  }, wert.rechnung)
  for (const [status] of antwort) expect(status).toBeGreaterThanOrEqual(400)
  expect((await s.sql('select summe_brutto from rechnung where id = $1', [wert.rechnung]))[0].summe_brutto).toBe(137.43)
})

test('B7 Teilzahlung, Rest und Storno', async () => {
  await gehe(seite, '/rechnungen'); await gehe(seite, `/rechnungen/${wert.rechnung}`)
  for (const [betrag, art] of [['100', 'bar'], [null, 'karte']]) {
    await knopf(seite, 'Zahlung erfassen').click()
    if (betrag) await dialog(seite).getByLabel('Betrag (€)').fill(betrag)
    else await expect(dialog(seite).getByLabel('Betrag (€)')).toHaveValue('37,43')
    await dialog(seite).getByLabel('Art').selectOption(art)
    await knopf(dialog(seite), 'Speichern').click()
    await expect(seite.getByRole('dialog')).toHaveCount(0)
    await expect(seite.locator('tbody tr', { hasText: art === 'bar' ? 'Bar' : 'Karte' })).toBeVisible()
  }
  await expect(knopf(seite, 'Zahlung erfassen')).toHaveCount(0)
  await expect(seite.locator('.ablauf')).toContainText('Bezahlt. Hier ist alles erledigt.')
  await knopf(seite, 'Stornieren').click()
  await dialog(seite).getByLabel('Stornogrund').fill('Testfall')
  await dialog(seite).getByRole('button', { name: 'Stornieren' }).click(HALTEN)
  await expect(seite.getByRole('heading', { name: /Stornorechnung/ })).toBeVisible()
  const alle = await s.sql("select rechnungsnr, summe_brutto from rechnung where status = 'festgeschrieben' order by festgeschrieben_am")
  expect(alle.map((x) => x.summe_brutto)).toEqual([137.43, -137.43])
  expect(new Set(alle.map((x) => x.rechnungsnr)).size).toBe(2)
  expect(fehler).toEqual([])
})

test('B8 Prüfung der Rechnungskette und Export', async () => {
  await gehe(seite, '/einstellungen?b=pruefung')
  await knopf(seite, 'Hash-Kette prüfen').click()
  await expect(seite.getByText('Keine Abweichung in der gespeicherten Hash-Kette')).toBeVisible()
  const laden = seite.waitForEvent('download')
  await knopf(seite, 'Rechnungen als CSV').click()
  expect((await laden).suggestedFilename()).toMatch(/^rechnungen_\d{4}\.csv$/)
  expect(fehler).toEqual([])
})

test('B9 Ablage gestört: Rechnung bleibt gültig, klare Meldung, PDF wird nachgeholt', async () => {
  const [r] = await s.sql(`insert into rechnung (kunde_id, leistungsdatum) values ('${wert.kunde}', current_date) returning id`)
  await s.sql("insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ($1, 1, 'Test', 1, 'Stk', 10, 19)", [r.id])
  await gehe(seite, `/rechnungen/${r.id}`)
  s.steuerung.dateiFehler = true
  await knopf(seite, 'Festschreiben').click()
  await dialog(seite).getByRole('button', { name: /estschreiben$/ }).click(HALTEN)
  await expect(seite.getByText(/bereits festgeschrieben; PDF-Archivierung fehlgeschlagen/).first()).toBeVisible()
  s.steuerung.dateiFehler = false
  await knopf(seite, 'PDF ansehen').click()
  await expect.poll(async () => !!(await s.sql('select pdf_sha256 from rechnung where id = $1', [r.id]))[0].pdf_sha256).toBe(true)
})

test('B10 Halterwechsel am Check-in: Käufer mit bekannter FIN', async ({ browser }) => {
  const FIN = 'WVWZZZ1KZAW770077'
  await s.sql("update fahrzeug set fin = $1 where kennzeichen = 'RO-TP 77'", [FIN])
  const [alt] = await s.sql("select id, kunde_id from fahrzeug where kennzeichen = 'RO-TP 77'")
  const h = await neuesGeraet(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await anmelden(h.p, CHEF)
  await expect(h.p.locator('.mobil-leiste')).toBeVisible()
  await gehe(h.p, '/checkin')
  await h.p.getByRole('button', { name: '+ Neuer Kunde mit Fahrzeug' }).click()
  await h.p.getByLabel('Nachname').fill('Kaufmann')
  await h.p.getByLabel('Kennzeichen', { exact: true }).fill('RO-KF 1')
  await h.p.getByLabel('FIN', { exact: true }).fill(FIN)
  const weiter = () => knopf(h.p, 'Weiter →').click()
  await weiter()
  await expect(h.p.locator('.toast.err')).toContainText('Dieses Auto ist schon hinterlegt')
  await h.p.getByRole('checkbox', { name: /Neuer Halter/ }).check()
  await weiter(); await h.p.getByLabel(/^km-Stand/).fill('121000'); await weiter(); await weiter()
  await h.p.getByLabel('Kundenwunsch').fill('Durchsicht nach Kauf')
  await weiter()
  const c = h.p.locator('canvas.unterschrift')
  await c.scrollIntoViewIfNeeded()
  const r = await c.boundingBox()
  await h.p.mouse.move(r.x + 30, r.y + 40); await h.p.mouse.down(); await h.p.mouse.move(r.x + 120, r.y + 80); await h.p.mouse.move(r.x + 180, r.y + 30); await h.p.mouse.up()
  await h.p.getByRole('checkbox').check()
  await h.p.getByRole('button', { name: /Annehmen/ }).click()
  await expect(h.p.getByRole('heading', { name: 'RO-KF 1 angenommen' })).toBeVisible()
  const autos = await s.sql('select f.id, f.aktiv, k.nachname from fahrzeug f join kunde k on k.id = f.kunde_id where f.fin = $1 order by f.aktiv', [FIN])
  expect(autos.map((x) => x.aktiv)).toEqual([false, true])
  expect(autos[0].id).toBe(alt.id); expect(autos[1].nachname).toBe('Kaufmann')
  const [a] = await s.sql("select kunde_id, fahrzeug_id from auftrag where kundenwunsch = 'Durchsicht nach Kauf'")
  expect(a.fahrzeug_id).toBe(autos[1].id); expect(a.kunde_id).not.toBe(alt.kunde_id)
  // Ausgangslage für die weiteren Fälle
  await s.sql("update fahrzeug set aktiv = false where id = $1", [autos[1].id])
  await s.sql("update fahrzeug set aktiv = true where id = $1", [alt.id])
  await h.k.close()
})

test('C1 Neues Konto sieht nichts, bis der Chef es freischaltet', async ({ browser }) => {
  wert.mit = await s.kontoAnlegen(...MIT)
  wert.g = await neuesGeraet(browser)
  await anmelden(wert.g.p, MIT)
  await expect(wert.g.p.getByText(/nicht freigeschaltet|wartet/i).first()).toBeVisible()
  await expect(wert.g.p.getByText('Aufträge')).toHaveCount(0)
  await gehe(seite, '/kunden'); await gehe(seite, '/einstellungen?b=sicherheit')
  await seite.locator('tr', { hasText: MIT[0] }).getByRole('button', { name: 'Freischalten' }).click()
  await expect(seite.locator('.toast.ok', { hasText: 'Konto freigeschaltet' })).toBeVisible()
  // Neue Konten beginnen ohne Rechte, die Auswahl geht gleich auf. Für die nächsten Fälle: alles
  await seite.getByRole('group', { name: 'Rechte von ' + MIT[0] }).getByRole('button', { name: 'Alles' }).click()
  await knopf(seite, 'Rechte speichern').click()
  await expect(seite.locator('.toast.ok', { hasText: 'Rechte gespeichert' })).toBeVisible()
  await wert.g.p.reload()
  await expect(wert.g.p.getByRole('link', { name: 'Vorgänge' }).first()).toBeVisible()
})

test('C2 Mitarbeiter: alle Seiten laufen, Chef-Sachen bleiben zu', async () => {
  const { p, f } = wert.g
  for (const h of SEITEN) {
    f.length = 0; s.protokoll.length = 0
    await gehe(p, h)
    expect.soft(await p.locator('.fehler').allTextContents(), `Fehleranzeige ${h}`).toEqual([])
    expect.soft(f, `Konsole ${h}`).toEqual([])
    expect.soft(s.protokoll, `Abgelehnt ${h}`).toEqual([])
  }
  await gehe(p, '/einstellungen')
  await expect(p.getByRole('button', { name: 'Alles sperren' })).toHaveCount(0)
  await p.getByLabel('IBAN', { exact: true }).fill('DE89370400440532013000')
  await knopf(p, 'Speichern').first().click()
  await expect(p.getByText(/nur ein Chef/i).first()).toBeVisible()
  expect((await s.sql('select iban from firma'))[0].iban).toBe('DE02120300000000202051')
})

test('C3 Zwei schreiben gleichzeitig fest: keine doppelte Nummer', async () => {
  const ids = []
  for (let i = 0; i < 2; i++) {
    const [r] = await s.sql(`insert into rechnung (kunde_id, leistungsdatum) values ('${wert.kunde}', current_date) returning id`)
    await s.sql("insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ($1, 1, 'Gleichzeitig', 1, 'Stk', 10, 19)", [r.id])
    ids.push(r.id)
  }
  const seiten = [seite, wert.g.p]
  await Promise.all(seiten.map(async (p, i) => { await gehe(p, `/rechnungen/${ids[i]}`); await knopf(p, 'Festschreiben').click() }))
  await Promise.all(seiten.map((p) => dialog(p).getByRole('button', { name: /estschreiben$/ }).click(HALTEN)))
  for (const p of seiten) await expect(p.getByText('Rechnung festgeschrieben')).toBeVisible()
  const nrn = (await s.sql("select rechnungsnr from rechnung where status = 'festgeschrieben'")).map((x) => x.rechnungsnr)
  expect(nrn.length).toBe(5)
  expect(new Set(nrn).size).toBe(5)
  const laufend = nrn.map((n) => Number(n.match(/\d+$/)[0])).sort((a, b) => a - b)
  expect(laufend.at(-1) - laufend[0]).toBe(4)
})

test('C4 Heikle Aktion nach 30 Minuten fragt erneut nach dem Passwort', async ({ browser }) => {
  const h = await neuesGeraet(browser)
  s.steuerung.anmeldungVor = 45 * 60
  await anmelden(h.p, CHEF)
  await expect(h.p.getByRole('link', { name: 'Vorgänge' }).first()).toBeVisible()
  s.steuerung.anmeldungVor = 0
  await gehe(h.p, '/einstellungen?b=sicherheit')
  await h.p.locator('tr', { hasText: MIT[0] }).getByRole('button', { name: /^Sperren$/ }).click()
  await knopf(dialog(h.p), 'Sperren').click()
  await expect(h.p.getByRole('dialog', { name: 'Bist du es?' })).toBeVisible()
  expect((await s.sql('select count(*)::int n from mitarbeiter_zugang'))[0].n).toBe(2)
  await dialog(h.p).getByLabel(/Passwort/).fill(CHEF[1])
  await knopf(dialog(h.p), 'Bestätigen').click()
  await expect(h.p.getByText('Zugang gesperrt')).toBeVisible()
  await h.k.close()
})

test('C5 Gesperrter Mitarbeiter kommt sofort an nichts mehr', async () => {
  await wert.g.p.reload()
  await expect(wert.g.p.getByText(/nicht freigeschaltet|wartet/i).first()).toBeVisible()
  await gehe(seite, '/kunden'); await gehe(seite, '/einstellungen?b=sicherheit')
  await seite.locator('tr', { hasText: MIT[0] }).getByRole('button', { name: 'Freischalten' }).click()
  await expect(seite.locator('.toast.ok', { hasText: 'Konto freigeschaltet' })).toBeVisible()
})

test('C6 Notsperre: Mitarbeiter und Kundenlinks zu, Chef arbeitet weiter', async ({ browser }) => {
  await seite.getByRole('button', { name: 'Alles sperren' }).click()
  await dialog(seite).getByRole('button', { name: 'Ändern' }).click()
  await expect(seite.getByText('Notsperre ist an').first()).toBeVisible()
  await wert.g.p.reload()
  await expect(wert.g.p.getByRole('link', { name: 'Vorgänge' })).toHaveCount(0)
  const gast = await neuesGeraet(browser)
  await gast.p.goto('/#/termin')
  await expect(gast.p.getByText('Die Terminbuchung ist gerade nicht erreichbar. Bitte rufen Sie uns an.')).toBeVisible()
  await gast.k.close()
  await seite.waitForTimeout(700)   // derselbe Knopf wie „Alles sperren“, siehe Schutz gegen Doppeltippen (E14)
  await seite.getByRole('button', { name: 'Notsperre aufheben' }).click()
  await dialog(seite).getByRole('button', { name: 'Ändern' }).click()
  await expect(seite.getByRole('button', { name: 'Alles sperren' })).toBeVisible()
})

test('C7 Zwei-Faktor einrichten und beim nächsten Anmelden abfragen', async ({ browser }) => {
  await wert.g.k.close()
  const h = await neuesGeraet(browser)
  await anmelden(h.p, MIT)
  await gehe(h.p, '/einstellungen?b=sicherheit')
  await h.p.getByRole('button', { name: /einrichten/i }).first().click()
  await h.p.getByText('Scannen geht nicht?').click()
  const geheim = (await h.p.locator('details p.mono').innerText()).trim()
  await h.p.getByLabel('6-stelliger Code').fill('000000')
  await knopf(h.p, 'Bestätigen').click()
  await expect(h.p.getByText('Der Code stimmt nicht').first()).toBeVisible()
  await h.p.getByLabel('6-stelliger Code').fill(code2fa(geheim))
  await knopf(h.p, 'Bestätigen').click()
  await expect(h.p.getByText('Zwei-Faktor-Anmeldung ist aktiv').first()).toBeVisible()
  await h.k.close()
  const n = await neuesGeraet(browser)
  await anmelden(n.p, MIT)
  await expect(n.p.getByRole('heading', { name: 'Code eingeben' })).toBeVisible()
  await expect(n.p.getByRole('link', { name: 'Vorgänge' })).toHaveCount(0)
  await n.p.getByLabel('6-stelliger Code').fill(code2fa(geheim))
  await knopf(n.p, 'Weiter').click()
  await expect(n.p.getByRole('link', { name: 'Vorgänge' }).first()).toBeVisible()
  await n.k.close()
})

test('D1 Kunde gibt ohne Anmeldung frei, sieht aber sonst nichts', async ({ browser }) => {
  const [a] = await s.sql(`insert into auftrag (kunde_id, kundenwunsch) values ('${wert.kunde}', 'Freigabetest') returning id`)
  await gehe(seite, `/auftraege/${a.id}`)
  await knopf(seite, '+ Freigabe anfragen').click()
  await seite.getByLabel('Was ist zu tun?').fill('Bremsen vorn')
  await seite.getByLabel('Preis netto (€)').fill('200')
  await knopf(seite, 'Anfrage erstellen').click()
  const [f] = await s.sql('select token from freigabe where auftrag_id = $1', [a.id])
  const gast = await neuesGeraet(browser, { viewport: { width: 390, height: 844 } })
  await gast.p.goto(`/#/freigabe/${f.token}`)
  await expect(gast.p.getByText('Bremsen vorn').first()).toBeVisible()
  await gast.p.getByLabel('Ihr Name').fill('Petra Prüfer')
  await gast.p.getByRole('button', { name: '✔ Freigeben' }).click()
  await gast.p.getByRole('button', { name: 'Ja, kostenpflichtig beauftragen' }).click()
  await expect.poll(async () => (await s.sql('select status from freigabe where auftrag_id = $1', [a.id]))[0].status).not.toBe('offen')
  expect(gast.f).toEqual([])
  const zu = await gast.p.evaluate(async () => Promise.all(['kunde', 'auftrag', 'rechnung', 'freigabe', 'firma', 'v_offene_posten'].map(async (t) => (await fetch(`/rest/v1/${t}?select=*`, { headers: { apikey: 'x' } })).status)))
  expect(zu).toEqual([401, 401, 401, 401, 401, 401])
  await gast.p.goto('/#/freigabe/00000000-0000-0000-0000-000000000000')
  await expect(gast.p.getByText('Bremsen vorn')).toHaveCount(0)
  await gast.k.close()
})

test('D2 Datensicherung mit Passwort: laden, wieder einlesen, vollständig', async () => {
  await gehe(seite, '/einstellungen?b=sicherung')
  await seite.getByLabel(/^Passwort \(empfohlen\)/).fill('Sicherung-Testwort-1')
  const laden = seite.waitForEvent('download')
  await seite.getByRole('button', { name: /Sicherung jetzt erstellen/ }).click()
  const datei = await laden.catch(() => { throw new Error('Keine Datei. Abgelehnt: ' + JSON.stringify(s.protokoll)) })
  expect(datei.suggestedFilename()).toMatch(/^sicherung-testwerkstatt-.*-verschluesselt\.zip$/)
  await expect(seite.locator('.toast.ok', { hasText: 'Sicherung erstellt' })).toBeVisible()
  await seite.getByLabel('Sicherung prüfen').setInputFiles(await datei.path())
  await expect(seite.getByText(/ist vollständig: \d+ Tabellen, \d+ Datensätze, \d+ /)).toBeVisible()
  const [d] = await s.sql('select tabellen, datensaetze, verschluesselt from datensicherung')
  expect(d.verschluesselt).toBe(true)
  expect(d.tabellen).toBe((await s.sql("select count(*)::int n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')"))[0].n)
  expect(fehler).toEqual([])
})

test('D3 Ohne Netz: Halle zeigt den letzten Stand, Speichern meldet sich verständlich', async () => {
  await gehe(seite, '/halle')
  await expect(seite.getByText("O'Prüfer-Ä").first()).toBeVisible()
  await gehe(seite, '/kunden')
  await kontext.setOffline(true)
  try {
    await gehe(seite, '/halle')
    await expect(seite.getByText("O'Prüfer-Ä").first()).toBeVisible()
    await gehe(seite, '/kunden')
    await knopf(seite, '+ Neuer Kunde').click()
    await dialog(seite).getByLabel('Nachname', { exact: true }).fill('Ohne Netz')
    await knopf(dialog(seite), 'Speichern').click()
    await expect(seite.locator('.toast.err')).toContainText('Keine Verbindung zum Server')
    await expect(dialog(seite).getByLabel('Nachname', { exact: true })).toHaveValue('Ohne Netz')
  } finally { await kontext.setOffline(false) }
  await knopf(dialog(seite), 'Speichern').click()
  await expect(seite.getByRole('heading', { name: 'Ohne Netz' })).toBeVisible()
  expect((await s.sql("select count(*)::int n from kunde where nachname = 'Ohne Netz'"))[0].n).toBe(1)
})

test('D4 Abmelden löscht zwischengespeicherte Kundendaten vom Gerät', async () => {
  // Alles, was die App im Browser ablegt: localStorage, sessionStorage, IndexedDB und Zwischenspeicher
  const rest = () => seite.evaluate(async () => {
    const teile = [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((ok, nein) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = nein })
      for (const st of db.objectStoreNames) teile.push(JSON.stringify(await new Promise((ok) => { const r = db.transaction(st).objectStore(st).getAll(); r.onsuccess = () => ok(r.result) })))
      db.close()
    }
    return teile.join('\n')
  })
  await gehe(seite, '/halle')
  await expect(seite.getByText("O'Prüfer-Ä").first()).toBeVisible()
  await expect.poll(rest).toContain('Prüfer')     // Gegenprobe: vorher liegt etwas da
  await seite.getByRole('button', { name: 'Abmelden' }).first().click()
  await expect(seite.getByLabel('Passwort')).toBeVisible()
  await expect.poll(rest).not.toContain('Prüfer')
  await seite.reload()
  await expect(seite.getByLabel('Passwort')).toBeVisible()
})

test('E1 Großer Betrieb: über 1000 Fahrzeuge, keines fehlt', async ({ browser }) => {
  // Zwei Schwünge: Der Server liefert je Abfrage höchstens 1000 Zeilen und sagt nicht, dass etwas fehlt
  await s.sql("insert into kunde (id, nachname) values ('00000000-0000-0000-00e1-000000000001', 'Großkunde')")
  await s.sql("insert into fahrzeug (kunde_id, kennzeichen, marke) select '00000000-0000-0000-00e1-000000000001', 'E1-GR ' || i, 'Testmarke' from generate_series(1, 2300) i")
  const g = await neuesGeraet(browser, { viewport: { width: 390, height: 844 } })
  await anmelden(g.p, CHEF)
  await gehe(g.p, '/checkin')
  for (const kz of ['E1-GR 1', 'E1-GR 1150', 'E1-GR 2300']) {
    await g.p.getByLabel('Kennzeichen oder Name').fill(kz)
    await expect(g.p.locator('.trefferliste button', { hasText: kz }).first()).toBeVisible()
  }
  expect(s.protokoll).toEqual([]); expect(g.f).toEqual([])
  await g.k.close()
})

test('E2 Langer Chat, viele Kunden, viele Aufträge: Neues bleibt sichtbar, nichts geht verloren', async ({ browser }) => {
  const K = '00000000-0000-0000-00e1-000000000001'
  await s.sql(`insert into nachricht (kanal, kunde_id, von, autor, text, erstellt_am, gelesen_am) select 'kunde', '${K}', 'kunde', 'Großkunde', 'Verlauf ' || i, now() - interval '1 day' + i * interval '1 minute', now() from generate_series(1, 320) i`)
  await s.sql("insert into kunde (nachname) select 'Reihe ' || lpad(i::text, 4, '0') from generate_series(1, 620) i")
  await s.sql(`insert into auftrag (kunde_id, kundenwunsch, annahme_am) select '${K}', 'Menge ' || i, now() - i * interval '1 day' from generate_series(1, 35) i`)
  const g = await neuesGeraet(browser)
  await anmelden(g.p, CHEF)

  // Chat: die neuesten Nachrichten, nicht die ältesten
  await gehe(g.p, `/chat?kunde=${K}`)
  await expect(g.p.getByText('Verlauf 320', { exact: true }).last()).toBeVisible()
  await expect(g.p.getByText('Hier stehen die neuesten 300 Nachrichten.')).toHaveCount(1)
  // Senden scheitert: Der Text bleibt stehen und geht beim zweiten Mal genau einmal raus
  await g.p.route('**/rest/v1/nachricht*', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Störung"}' }) : r.fallback()))
  await g.p.getByLabel('Nachricht', { exact: true }).fill('Auto ist fertig')
  await knopf(g.p, 'Senden').click()
  await expect(g.p.locator('.toast.err')).toBeVisible()
  await expect(g.p.getByLabel('Nachricht', { exact: true })).toHaveValue('Auto ist fertig')
  await g.p.unroute('**/rest/v1/nachricht*')
  await knopf(g.p, 'Senden').click()
  await expect(g.p.locator('.blase-text', { hasText: 'Auto ist fertig' })).toBeVisible()
  expect((await s.sql("select count(*)::int n from nachricht where text = 'Auto ist fertig'"))[0].n).toBe(1)

  // Kundenbonus: jeder Kunde ist wählbar, nicht nur die ersten 500
  await gehe(g.p, '/kundenbindung')
  await g.p.getByRole('button', { name: /bonus/i }).first().click()
  await g.p.getByLabel('Kunde', { exact: true }).fill('Reihe 0617')
  await g.p.getByText('Reihe 0617').last().click()
  await expect(g.p.getByText('0 Punkte')).toBeVisible()

  // Kundenakte: ältere Aufträge nachladen
  await gehe(g.p, `/kunden/${K}`)
  await expect(g.p.getByText('Hier stehen nur die neuesten 30 Aufträge.')).toBeVisible()
  await knopf(g.p, 'Ältere laden').first().click()
  await expect(g.p.getByText('Hier stehen nur die neuesten')).toHaveCount(0)

  // Bestellungen und erledigte Tickets: Älteres lässt sich nachladen
  await s.sql("insert into lieferant (id, name) values ('00000000-0000-0000-00e2-000000000001', 'Mengenlieferant')")
  await s.sql("insert into bestellung (nr, lieferant_id, status, erstellt_am) select 'ALT-' || lpad(i::text, 3, '0'), '00000000-0000-0000-00e2-000000000001', 'geliefert', now() - i * interval '1 day' from generate_series(1, 130) i")
  await gehe(g.p, '/bestellungen?r=liste')
  await expect(g.p.getByText('Hier stehen nur die neuesten 100 Bestellungen.')).toBeVisible()
  await knopf(g.p, 'Ältere laden').click()
  await expect(g.p.getByText('Hier stehen nur die neuesten')).toHaveCount(0)
  while (await g.p.locator('.mehr-zeigen button').count()) await g.p.locator('.mehr-zeigen button').click()
  await expect(g.p.getByText('ALT-130')).toBeVisible()
  await s.sql('alter table ticket disable trigger user')
  await s.sql("insert into ticket (titel, status, erledigt_am) values ('Längst erledigt', 'erledigt', now() - interval '60 days')")
  await s.sql('alter table ticket enable trigger user')
  await gehe(g.p, '/tickets')
  await expect(knopf(g.p, 'Ältere erledigte laden')).toBeVisible()
  await expect(g.p.getByText('Längst erledigt')).toHaveCount(0)
  await knopf(g.p, 'Ältere erledigte laden').click()
  await expect(g.p.getByText('Längst erledigt')).toBeVisible()
  await expect(knopf(g.p, 'Ältere erledigte laden')).toHaveCount(0)
  await gehe(g.p, '/leitstand')
  await expect(g.p.getByRole('heading', { name: 'Werkstatt-Leitstand' })).toBeVisible()
  await expect(g.p.getByText('Nicht vollständig prüfbar: Fahrzeuge')).toHaveCount(0)
  expect(s.protokoll).toEqual([])
  expect(g.f.filter((x) => !/500/.test(x))).toEqual([])
  await g.k.close()
})

test('E3 Störung sieht nie aus wie „nichts vorhanden“', async ({ browser }) => {
  const g = await neuesGeraet(browser), stoer = (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Störung"}' })
  await anmelden(g.p, CHEF)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await expect(g.p.getByText('Konnte nicht geladen werden')).toHaveCount(0)

  // Übersicht nennt, was fehlt
  await g.p.route(/rest\/v1\/widerruf\?/, stoer)
  await gehe(g.p, '/kunden')
  await gehe(g.p, '/')
  await expect(g.p.getByText('Konnte nicht geladen werden: Widerrufe.')).toBeVisible()
  await expect(g.p.getByText('Alles erledigt.')).toHaveCount(0)
  // Datenauskunft: lieber keine als eine unvollständige
  await gehe(g.p, '/kunden/00000000-0000-0000-00e1-000000000001')
  await g.p.getByRole('button', { name: 'Als Datei (JSON)' }).click()
  await expect(g.p.locator('.toast.err')).toContainText('Störung')
  await g.p.unroute(/rest\/v1\/widerruf\?/)
  await gehe(g.p, '/')
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await expect(g.p.getByText('Konnte nicht geladen werden')).toHaveCount(0)

  // Suche: „gestört“ statt „nichts gefunden“
  await g.p.route(/rest\/v1\/kunde\?/, stoer)
  await g.p.keyboard.press('/')
  await g.p.getByLabel('Suchbegriff').fill('Gibtesnicht')
  await expect(g.p.getByText('Suche gestört: Kunden nicht durchsucht.')).toBeVisible()
  await expect(g.p.getByText('Nichts gefunden.')).toHaveCount(0)
  await g.p.unroute(/rest\/v1\/kunde\?/)
  await g.p.getByLabel('Suchbegriff').fill('Gibtesnichtx')
  await expect(g.p.getByText('Nichts gefunden.')).toBeVisible()

  // Freigabe: ohne Belehrung kein Auftrag; nach „Nochmal laden“ geht es weiter
  await s.sql("insert into auftrag (id, kunde_id, kundenwunsch) values ('00000000-0000-0000-00e3-0000000000c1', '00000000-0000-0000-00e1-000000000001', 'Test')")
  await s.sql("insert into freigabe (auftrag_id, text, betrag_netto, ust_satz, token) values ('00000000-0000-0000-00e3-0000000000c1', 'Bremsen vorne', 100, 19, '00000000-0000-0000-00e3-0000000000f1')")
  const k = await neuesGeraet(browser)
  await k.p.route('**/rpc/freigabe_vertrag_lesen', stoer)
  await k.p.goto('/#/freigabe/00000000-0000-0000-00e3-0000000000f1')
  await expect(k.p.getByText('Die Seite konnte nicht vollständig geladen werden.')).toBeVisible()
  await expect(k.p.getByText('Bremsen vorne')).toBeVisible()
  await expect(knopf(k.p, '✔ Freigeben')).toHaveCount(0)
  await k.p.unroute('**/rpc/freigabe_vertrag_lesen')
  await knopf(k.p, 'Nochmal laden').click()
  await expect(knopf(k.p, '✔ Freigeben')).toBeVisible()
  await expect(k.p.getByText('Die Seite konnte nicht vollständig geladen werden.')).toHaveCount(0)
  expect(g.f.filter((x) => !/500/.test(x))).toEqual([]); expect(k.f.filter((x) => !/500/.test(x))).toEqual([])
  await g.k.close(); await k.k.close()
})

test('E4 Zweites Gerät war schneller: nichts wird überschrieben, nichts still verschluckt', async ({ browser }) => {
  const g = await neuesGeraet(browser), A = '00000000-0000-0000-00e4-0000000000c1', B = '00000000-0000-0000-00e4-0000000000c2'
  const status = async (id) => (await s.sql(`select status from auftrag where id = '${id}'`))[0].status
  const meldung = (t) => expect(g.p.locator('.toast.err').last()).toContainText(t)
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch) values ('${A}', '00000000-0000-0000-00e1-000000000001', 'E4 A'), ('${B}', '00000000-0000-0000-00e1-000000000001', 'E4 B')`)
  await s.sql("insert into bankumsatz (buchungsdatum, betrag, gegenpartei, import_hash) values (current_date, 77.77, 'E4 Zahler', 'e4')")
  await anmelden(g.p, CHEF)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()

  // Auftrag: Kollege hat schon fertig gemeldet
  await gehe(g.p, `/auftraege/${A}`)
  await s.sql(`update auftrag set status = 'fertig' where id = '${A}'`)
  await knopf(g.p, 'Weitere Aktionen').click(); await knopf(g.p, '▶ In Arbeit').click()
  await meldung('Nicht gespeichert')
  expect(await status(A)).toBe('fertig')
  await expect(knopf(g.p, '▶ In Arbeit')).toHaveCount(0)   // Seite zeigt den neuen Stand

  // Halle: Kollege hat storniert
  await gehe(g.p, `/halle/${B}`)
  await s.sql(`update auftrag set status = 'storniert' where id = '${B}'`)
  await knopf(g.p, '▶ Arbeit beginnen').click()
  await meldung('inzwischen „Storniert“')
  expect(await s.sql(`select 1 from auftrag_zeit where auftrag_id = '${B}'`)).toEqual([])

  // Uhr startet nicht: Status gilt, aber es wird gesagt
  await g.p.route('**/rpc/zeit_start', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Störung"}' }))
  for (const [seiteVon, name] of [[`/auftraege/${B}`, '▶ In Arbeit'], [`/halle/${B}`, '▶ Arbeit beginnen']]) {
    await gehe(g.p, '/')
    await s.sql(`update auftrag set status = 'angenommen' where id = '${B}'`)
    await expect(g.p.locator('.toast.err')).toHaveCount(0, { timeout: 12000 })
    await gehe(g.p, seiteVon)
    if (seiteVon.startsWith('/auftraege')) await knopf(g.p, 'Weitere Aktionen').click()
    await knopf(g.p, name).click()
    await meldung('Der Status ist gespeichert, aber die Arbeitszeit-Uhr nicht.')
    expect(await status(B)).toBe('in_arbeit')
  }

  // Bank: Büro hat den Umsatz schon zugeordnet
  await gehe(g.p, '/bank')
  await s.sql("update bankumsatz set status = 'zugeordnet' where import_hash = 'e4'")
  await g.p.locator('tr', { hasText: 'E4 Zahler' }).getByRole('button', { name: 'Ignorieren' }).click()
  await dialog(g.p).locator('input, textarea').first().fill('Miete')
  await dialog(g.p).getByRole('button', { name: /OK|Ignorieren|Speichern|Weiter/ }).last().click()
  await meldung('Nicht gespeichert')
  expect((await s.sql("select status from bankumsatz where import_hash = 'e4'"))[0].status).toBe('zugeordnet')
  await g.k.close()
})

test('E5 Tausenderpunkt: „1.200“ wird nie still zu 1,20 €', async ({ browser }) => {
  const g = await neuesGeraet(browser), A = '00000000-0000-0000-00e5-0000000000c1', B = '00000000-0000-0000-00e5-0000000000b1'
  const preis = async () => Number((await s.sql(`select einzelpreis_netto p from auftragsposition where auftrag_id = '${A}'`))[0].p)
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch) values ('${A}', '00000000-0000-0000-00e1-000000000001', 'E5')`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto) values ('${A}', 1, 'Motor E5', 1, 'Stk', 777)`)
  await s.sql("insert into lieferant (id, name) values ('00000000-0000-0000-00e5-0000000000d1', 'Schrauben E5')")
  await s.sql(`insert into bestellung (id, nr, lieferant_id) values ('${B}', 'E5', '00000000-0000-0000-00e5-0000000000d1')`)
  await s.sql(`insert into bestellposition (bestellung_id, bezeichnung, menge) values ('${B}', 'Schraube E5', 1200)`)
  await anmelden(g.p, CHEF)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()

  await gehe(g.p, `/auftraege/${A}`)
  const feld = g.p.locator('input[value="777,00"]')
  await feld.fill('1.200'); await feld.blur()
  await expect(g.p.locator('.toast.err').last()).toContainText('nicht eindeutig. Bitte 1200 oder 1,2 eingeben')
  await expect(feld).toHaveValue('777,00')
  expect(await preis()).toBe(777)
  await feld.fill('1.234,50'); await feld.blur()
  await expect.poll(preis).toBe(1234.5)
  const km = g.p.getByLabel('km-Stand')
  await km.fill('120.500'); await km.blur()
  await expect.poll(async () => (await s.sql(`select km_stand from auftrag where id = '${A}'`))[0].km_stand).toBe(120500)

  // Bestellmenge nur anklicken und verlassen
  await gehe(g.p, `/bestellungen/${B}`)
  const menge = g.p.getByLabel('Menge Schraube E5')
  await menge.focus(); await menge.blur(); await g.p.waitForTimeout(400)
  expect(Number((await s.sql(`select menge from bestellposition where bestellung_id = '${B}'`))[0].menge)).toBe(1200)
  expect(g.f).toEqual([])
  await g.k.close()
})

test('E6 DATEV-Paket: neue Rechnung oder zweiter Export geht nicht unter', async ({ browser }) => {
  const g = await neuesGeraet(browser), heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  await s.sql('update firma set datev_beraternummer = 1234, datev_mandantennummer = 5')
  const rechnung = async (n) => {
    const id = `00000000-0000-0000-00e6-0000000000e${n}`
    await s.sql(`insert into rechnung (id, kunde_id, leistungsdatum) values ('${id}', '00000000-0000-0000-00e1-000000000001', '${heute}')`)
    await s.sql(`insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('${id}', 1, 'E6', 1, ${100 + n}, 19)`)
    await s.sql(`select rechnung_festschreiben('${id}')`)
  }
  const exporte = async () => (await s.sql('select anzahl_buchungen n from datev_export order by id')).map((x) => x.n)
  await rechnung(1)
  await anmelden(g.p, CHEF)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await gehe(g.p, '/steuerberater')
  await g.p.locator('input[type=month]').fill(heute.slice(0, 7))
  const laden = g.p.getByRole('button', { name: 'DATEV-Paket herunterladen (ZIP)' })
  await expect(laden).toBeEnabled()
  await expect(g.p.locator('.laden')).toHaveCount(0)
  await rechnung(2)   // Kollege schreibt fest, während die Seite offen ist
  await laden.click()
  await expect(g.p.locator('.toast.err').last()).toContainText('hat sich etwas geändert')
  expect(await exporte()).toEqual([])
  await expect(g.p.locator('.laden')).toHaveCount(0)

  // Netz weg zwischen Ablegen und Vermerken des PDFs: Beim nächsten Versuch geht es weiter
  await g.p.route(/rest\/v1\/rechnung\?/, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Funkloch"}' }) : r.fallback()))
  await laden.click()
  await expect(g.p.locator('.toast.err').last()).toContainText('Funkloch')
  await g.p.unroute(/rest\/v1\/rechnung\?/)

  // Vermerk scheitert: keine Datei, die niemand mehr kennt
  await g.p.route(/rest\/v1\/datev_export(\?|$)/, (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Störung"}' }) : r.fallback()))
  let dateien = 0; g.p.on('download', () => { dateien++ })
  await laden.click()
  await expect(g.p.locator('.toast.err').last()).toContainText('Störung')
  expect(dateien).toBe(0)
  await g.p.unroute(/rest\/v1\/datev_export(\?|$)/)
  const [datei] = await Promise.all([g.p.waitForEvent('download'), laden.click()])
  expect(datei.suggestedFilename()).toMatch(/^DATEV_.*\.zip$/)
  const n = await exporte(); expect(n.length).toBe(1); expect(n[0]).toBeGreaterThanOrEqual(2)
  await expect(g.p.getByText('Achtung: Für diesen Zeitraum wurde bereits exportiert')).toBeVisible()
  await g.k.close()
})

test('E7 Angefangener Check-in: Halter gewechselt oder Fahrzeug gelöscht', async ({ browser }) => {
  await s.sql("insert into kunde (id, nachname) values ('00000000-0000-0000-00e7-000000000001', 'Altbesitz'), ('00000000-0000-0000-00e7-000000000002', 'Neubesitz')")
  await s.sql("insert into fahrzeug (id, kunde_id, kennzeichen, marke) values ('00000000-0000-0000-00e7-0000000000f1', '00000000-0000-0000-00e7-000000000001', 'E7-HW 1', 'Testmarke')")
  const g = await neuesGeraet(browser, { viewport: { width: 390, height: 844 } })
  await anmelden(g.p, CHEF)
  await gehe(g.p, '/checkin')
  await g.p.getByLabel('Kennzeichen oder Name').fill('E7-HW 1')
  await g.p.locator('.trefferliste button').first().click()
  await expect(g.p.getByText('Altbesitz').first()).toBeVisible()
  await knopf(g.p, 'Weiter →').click()
  await g.p.waitForTimeout(1200)
  await s.sql("update fahrzeug set kunde_id = '00000000-0000-0000-00e7-000000000002' where id = '00000000-0000-0000-00e7-0000000000f1'")
  await g.p.reload()
  await knopf(g.p, 'Weitermachen').click()
  await expect(g.p.locator('.toast.err').last()).toContainText('Der Halter hat inzwischen gewechselt: jetzt Neubesitz')
  await g.p.getByRole('button', { name: '← Zurück' }).click()
  await expect(g.p.getByText('Neubesitz').first()).toBeVisible()
  await expect(g.p.getByText('Altbesitz')).toHaveCount(0)
  await knopf(g.p, 'Weiter →').click()
  await g.p.waitForTimeout(1200)

  await s.sql("delete from fahrzeug where id = '00000000-0000-0000-00e7-0000000000f1'")
  await g.p.reload()
  await knopf(g.p, 'Weitermachen').click()
  await expect(g.p.locator('.toast.err').last()).toContainText('Dieses Fahrzeug wurde inzwischen gelöscht')
  await knopf(g.p, 'Verwerfen').click()
  await expect(g.p.getByText('Angefangener Check-in')).toHaveCount(0)
  await g.k.close()
})

test('E8 Passwort vergessen und ändern: Link gilt, alte Geräte fliegen raus', async ({ browser }) => {
  const P = ['passwort@test.example', 'Altes-Testwort-88'], NEU = 'Neues-Testwort-2027', NEU2 = 'Drittes-Testwort-2028'
  const id = await s.kontoAnlegen(...P)
  await s.sql("insert into mitarbeiter_zugang (user_id, email, rolle) values ($1, $2, 'mitarbeiter') on conflict (user_id) do nothing", [id, P[0]])
  const alt = await neuesGeraet(browser), g = await neuesGeraet(browser)
  await anmelden(alt.p, P)
  await expect(alt.p.getByText('Heute zu tun')).toBeVisible()

  // Unbekannte Adresse: gleiche Antwort, damit niemand Konten erraten kann
  await g.p.goto('/')
  for (const mail of ['gibtesnicht@test.example', P[0]]) {
    await knopf(g.p, 'Zugang vergessen?').click()
    await g.p.getByLabel('E-Mail').fill(mail)
    await knopf(g.p, 'Link zum Zurücksetzen schicken').click()
    await expect(g.p.getByRole('status')).toContainText('Wenn es zu dieser Adresse ein Konto gibt')
    await knopf(g.p, '← Zur Anmeldung').click()
  }
  const mail = s.mails.at(-1); expect(mail.an).toBe(P[0])
  await g.p.goto('about:blank')
  await g.p.goto(await s.passwortLink(mail))
  await expect(g.p.getByRole('heading', { name: 'Neues Passwort' })).toBeVisible()
  await g.p.reload()   // Neu laden führt nicht am neuen Passwort vorbei
  await expect(g.p.getByRole('heading', { name: 'Neues Passwort' })).toBeVisible()
  const setze = async (a, b, name) => { await g.p.getByLabel(/^Neues Passwort \(/).fill(a); await g.p.getByLabel('Neues Passwort wiederholen').fill(b); await knopf(g.p, name).click() }
  await setze('kurz', 'kurz', 'Speichern'); await expect(g.p.locator('.toast.err').last()).toContainText('mindestens 12')
  await setze(P[1], P[1], 'Speichern'); await expect(g.p.locator('.toast.err').last()).toContainText('anderes als das bisherige')
  await setze(NEU, NEU, 'Speichern')
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  expect(g.p.url()).not.toContain('access_token')

  // Das andere Gerät ist raus, das alte Passwort gilt nicht mehr
  await alt.p.reload(); await gehe(alt.p, '/kunden').catch(() => {})
  await expect(alt.p.getByLabel('Passwort')).toBeVisible()
  await anmelden(alt.p, P)
  await expect(alt.p.locator('.fehler')).toHaveText('E-Mail oder Passwort falsch.')

  // In den Einstellungen ändern: nur mit dem bisherigen Passwort
  await gehe(g.p, '/einstellungen?b=sicherheit')
  await knopf(g.p, 'Passwort ändern').click()
  await setze(NEU2, NEU2, 'Passwort speichern')
  await g.p.getByLabel('Passwort für passwort@test.example').fill('falsch'); await knopf(g.p, 'Bestätigen').click()
  await expect(g.p.locator('.toast.err').last()).toContainText('Das Passwort stimmt nicht')
  await g.p.getByLabel('Passwort für passwort@test.example').fill(NEU); await knopf(g.p, 'Bestätigen').click()
  await expect(g.p.getByText('Passwort geändert, andere Geräte abgemeldet')).toBeVisible()
  await expect(g.p.getByText('App-Fehler', { exact: true })).toHaveCount(0)   // Mitarbeiter sehen die Fehlerliste nicht

  await alt.p.goto('about:blank'); await alt.p.goto(`${s.adresse}/#error=access_denied&error_code=otp_expired`)
  await expect(alt.p.locator('.fehler')).toContainText('abgelaufen oder wurde schon benutzt')
  await alt.k.close(); await g.k.close()
})

test('E9 Absturz einer Seite: Meldung statt weißer Seite, Chef sieht ihn ohne Namen; falscher Link; langsames Netz', async ({ browser }) => {
  const g = await neuesGeraet(browser)
  await anmelden(g.p, CHEF)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await g.p.route(/rest\/v1\/lieferant\?/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[null]' }))
  await g.p.evaluate(() => { location.hash = '#/lieferanten' })
  await expect(g.p.getByText('Hier ist ein Fehler in der App aufgetreten')).toBeVisible()
  await expect(g.p.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible()   // der Rest läuft weiter
  await g.p.unroute(/rest\/v1\/lieferant\?/)
  await g.p.evaluate(() => { setTimeout(() => { throw new Error('Kaputt bei „Max Huber“ RO-AB 1234') }, 0) })
  await expect.poll(async () => (await s.sql('select count(*)::int n from werkstatt_intern.app_fehler'))[0].n).toBe(2)
  await gehe(g.p, '/einstellungen?b=sicherung')
  await expect(g.p.getByText('Kaputt bei … …')).toBeVisible()
  for (let i = 1; i >= 0; i--) { await knopf(g.p, 'Erledigt').first().click(); await expect(knopf(g.p, 'Erledigt')).toHaveCount(i) }

  await gehe(g.p, '/gibt/es/nicht')
  await expect(g.p.getByRole('heading', { name: 'Seite nicht gefunden' })).toBeVisible()

  // Langsames Handynetz: ungeduldig doppelt getippt legt trotzdem nur einen Lieferanten an
  const c = await g.k.newCDPSession(g.p)
  await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: 250000, uploadThroughput: 60000 })
  const start = Date.now(); await g.p.goto('about:blank'); await g.p.goto(s.adresse + '/#/lieferanten')
  await expect(knopf(g.p, '+ Neuer Lieferant')).toBeVisible({ timeout: 45000 })
  console.log(`Start bei 2 Mbit/s und 700 ms Verzögerung: ${Date.now() - start} ms`)
  await knopf(g.p, '+ Neuer Lieferant').click()
  await g.p.getByLabel(/^Name/).first().fill('Langsam GmbH')
  await dialog(g.p).getByRole('button', { name: /Speichern|Anlegen/ }).dblclick()
  await expect(g.p.getByRole('dialog')).toHaveCount(0, { timeout: 20000 })
  expect((await s.sql("select count(*)::int n from lieferant where name = 'Langsam GmbH'"))[0].n).toBe(1)
  await g.k.close()
})

test('E10 Rechte ankreuzen: Mitarbeiter sieht nur seine Bereiche, die Datenbank lehnt den Rest ab', async ({ browser }) => {
  const R = ['rechte@test.example', 'Rechte-Testwort-55']
  await s.kontoAnlegen(...R)
  const c = await neuesGeraet(browser), g = await neuesGeraet(browser)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible()
  await gehe(c.p, '/einstellungen?b=sicherheit')
  const zeile = c.p.locator('tr', { hasText: R[0] }).first(), wahl = c.p.getByRole('group', { name: 'Rechte von ' + R[0] })   // weiter unten nennen auch Geräte und Protokoll das Konto
  await expect(c.p.locator('.sicherheits-check')).toContainText('Offen: Sicherung liegt auch außer Haus')
  await zeile.getByRole('button', { name: 'Freischalten' }).click()
  await expect(wahl.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await knopf(c.p, 'Rechte speichern').click()
  await expect(zeile).toContainText('Nur Werkstatt')

  await anmelden(g.p, R)
  await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  const menue = g.p.getByRole('navigation', { name: 'Hauptnavigation' }).first()
  await expect(menue.getByRole('link', { name: 'Check-in' })).toBeVisible()
  await gruppenAuf(menue)
  await expect(menue.getByRole('link', { name: /^Nachrichten/ })).toBeVisible()
  for (const z of ['bank', 'rechnungen', 'bestellungen', 'inventur', 'datenuebernahme']) await expect(menue.locator(`a[href="#/${z}"]`)).toHaveCount(0)
  await expect(menue.getByRole('link', { name: 'Geld' })).toHaveAttribute('href', '#/tagesabschluss'); await expect(menue.getByRole('link', { name: 'Einkauf' })).toHaveAttribute('href', '#/retouren')
  await expect(knopf(g.p, 'Auswertung')).toHaveCount(0); await expect(g.p.getByText('Tagescockpit')).toHaveCount(0); await expect(g.p.getByText('Überfällige Rechnungen')).toHaveCount(0)
  await gehe(g.p, '/vorgaenge'); await expect(g.p.getByRole('button', { name: '+ Auftrag' })).toBeVisible(); await expect(g.p.getByRole('navigation', { name: 'Vorgänge' }).getByRole('link', { name: 'Rechnungen' })).toHaveCount(0); await expect(g.p.getByRole('button', { name: '+ Rechnung' })).toHaveCount(0)
  for (const h of ['/rechnungen', '/bank', '/wareneingang', '/inventur']) { await gehe(g.p, h); await expect(g.p.getByRole('heading', { name: 'Dafür fehlt dir ein Recht' })).toBeVisible() }
  // Alles Übrige läuft ohne Fehler und ohne eine einzige Ablehnung
  for (const h of ['/', '/halle', '/mobil', '/leitstand', '/plan', '/checkin', '/auftraege', '/leihwagen', '/dokumente', '/chat', '/tickets', '/kunden', `/kunden/${wert.kunde}`, '/reifenhotel', '/kundenbindung', '/artikel', '/retouren', '/datenschutz', '/einstellungen']) {
    g.f.length = 0; s.protokoll.length = 0
    await gehe(g.p, h)
    expect.soft(await g.p.locator('.fehler').allTextContents(), `Fehleranzeige ${h}`).toEqual([])
    expect.soft(g.f, `Konsole ${h}`).toEqual([])
    expect.soft(s.protokoll, `Abgelehnt ${h}`).toEqual([])
  }
  // Kein Knopf und kein Link führt auf eine gesperrte Seite oder bietet an, was die Datenbank ablehnt
  await s.sql("insert into aktionstag (titel, datum, von, bis, leistung, plan_anzahl, plan_preis, plan_material, plan_arbeit, plan_fixkosten) values ('Rechteprobe', current_date + 20, '08:00', '12:00', 'Ölwechsel', 4, 79, 30, 30, 0)")
  for (const [h, weg] of [['/halle', ['Wareneingang', 'Inventur']], ['/leitstand', ['Bestellungen prüfen']], ['/plan', ['Buchung einrichten']], ['/plan?r=aktionen', ['+ Aktionstag', 'Bearbeiten', 'Planung speichern']], ['/chat', ['Wer schuldet mir Geld?']]]) {
    await gehe(g.p, h); await gehe(c.p, h)
    for (const n of weg) { await expect.soft(g.p.getByText(n, { exact: true }), `${h} ohne Recht: ${n}`).toHaveCount(0); await expect.soft(c.p.getByText(n, { exact: true }).first(), `${h} Chef: ${n}`).toBeAttached() }
  }
  for (const h of ['/', '/halle', '/mobil', '/leitstand', '/chat']) {
    await gehe(g.p, h)
    const ziele = await g.p.locator('a[href^="#/"]').evaluateAll((l) => l.map((e) => e.getAttribute('href').slice(1)))
    expect.soft(ziele.filter((z) => seitenRecht(z)), `Links auf gesperrte Seiten ${h}`).toEqual([])
  }
  await gehe(g.p, '/plan?r=einstellungen'); await expect(g.p.getByText('Die Buchung einrichten kann nur')).toBeVisible()
  await s.sql("delete from aktionstag where titel = 'Rechteprobe'")
  await gehe(c.p, '/einstellungen?b=sicherheit'); await gehe(g.p, '/einstellungen')
  await expect(g.p.getByLabel('IBAN', { exact: true })).toHaveCount(0)
  await expect(knopf(g.p, 'Passwort ändern')).toBeVisible()
  await expect(g.p.locator('.sicherheits-check')).toHaveCount(0)

  // Chef gibt „Bank“ dazu: Rechnungen kommen mit, nach dem Neuladen ist beides da
  await zeile.getByRole('button', { name: `Rechte von ${R[0]} ändern` }).click()
  await wahl.getByRole('checkbox', { name: /^Bank/ }).check()
  await expect(wahl.getByRole('checkbox', { name: /^Rechnungen/ })).toBeChecked()
  await knopf(c.p, 'Rechte speichern').click()
  await expect(zeile).toContainText('Buchhaltung')
  await g.p.reload()
  await gruppenAuf(menue); await expect(menue.getByRole('link', { name: 'Geld' })).toHaveAttribute('href', '#/bank')
  await gehe(g.p, '/rechnungen'); await expect(g.p.locator('tbody tr').first()).toBeVisible()
  await expect(menue.getByRole('link', { name: 'Einkauf' })).toHaveAttribute('href', '#/retouren')
  await c.k.close(); await g.k.close()
})

test('E11 Stempeluhr: Geselle stempelt, Chef sieht wer woran arbeitet, Kollegen sehen keine Namen', async ({ browser }) => {
  const K = ['uli.stempel@test.example', 'Stempel-Testwort-66'], F = '00000000-0000-0000-0e11-0000000000f1', A = '00000000-0000-0000-0e11-0000000000a1'
  await s.kontoAnlegen(...K)
  await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle, rechte) select id, email, 'mitarbeiter', '{}' from auth.users where email = '${K[0]}' on conflict (user_id) do nothing`)
  await s.sql(`insert into fahrzeug (id, kunde_id, kennzeichen, marke, modell) values ('${F}', '00000000-0000-0000-00e1-000000000001', 'TS-E 11', 'VW', 'Golf')`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, da_seit) values ('${A}', '00000000-0000-0000-00e1-000000000001', '${F}', 'E11', now())`)
  // Ein Kollege arbeitet schon am selben Auto
  await s.sql(`insert into auftrag_zeit (auftrag_id, start, erfasst_von) values ('${A}', now() - interval '30 minutes', 'fremder.kollege@test.example')`)
  const c = await neuesGeraet(browser), g = await neuesGeraet(browser)
  await anmelden(g.p, K); await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await expect(g.p.getByText('Wer arbeitet gerade')).toHaveCount(0)
  await gehe(g.p, '/stempeluhr')
  await expect(g.p.locator('.autos-liste li', { hasText: 'TS-E 11' })).toContainText('Gerade dran: ein Kollege')
  await expect(g.p.locator('body')).not.toContainText('Fremder Kollege')
  await g.p.getByRole('button', { name: 'Einstempeln: TS-E 11' }).click()
  await expect(g.p.locator('.stempel-leiste')).toContainText('TS-E 11')
  expect((await s.sql(`select status from auftrag where id = '${A}'`))[0].status).toBe('in_arbeit')

  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible()
  await knopf(c.p, 'Auswertung').click(); const wer = c.p.locator('.card', { hasText: 'Wer arbeitet gerade' })
  await expect(wer.locator('li', { hasText: 'Uli Stempel' })).toContainText('TS-E 11')
  await expect(wer.locator('li', { hasText: 'Fremder Kollege' })).toContainText('TS-E 11')
  await expect(c.p.locator('.stempel-leiste')).toHaveCount(0)
  await gehe(c.p, '/stempeluhr')
  await c.p.getByRole('button', { name: 'Uli Stempel ausstempeln' }).click()
  await expect(wer.locator('li', { hasText: 'Uli Stempel' })).toContainText('gerade nicht eingestempelt')
  const z = await s.sql(`select erfasst_von v, ende is null laeuft from auftrag_zeit where auftrag_id = '${A}' order by start`)
  expect(z).toEqual([{ v: 'fremder.kollege@test.example', laeuft: true }, { v: K[0], laeuft: false }])
  expect([...g.f, ...c.f]).toEqual([])
  await c.k.close(); await g.k.close()
})

test('E12 Sehr lange Namen ohne Leerstelle: keine Seite wird breiter als das Handy', async ({ browser }) => {
  const LANG = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft'
  const [{ id: K }] = await s.sql(`insert into kunde (typ, firmenname, nachname, strasse, email) values ('gewerbe', '${LANG}', 'Lang', '${LANG} 1', '${'lange.adresse.'.repeat(4)}x@test.example') returning id`)
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell) values ('${K}', 'TS-LG 12', 'Sonderaufbau', '${LANG}') returning id`)
  const [{ id: B }] = await s.sql(`insert into hebebuehne (name) values ('${LANG.slice(0, 50)}') returning id`)
  const [{ id: A }] = await s.sql(`insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch, status, termin, buehne_id) values ('${K}', '${F}', '${LANG}', 'in_arbeit', now(), '${B}') returning id`)
  await s.sql(`insert into leihwagen (kennzeichen, marke, modell) values ('TS-LW 99', 'Sonderaufbau', '${LANG}')`)
  const c = await neuesGeraet(browser, { viewport: { width: 360, height: 780 } })
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible()
  for (const h of ['/', '/halle', '/stempeluhr', '/scannen', '/leitstand', '/plan', '/auftraege', `/auftraege/${A}`, '/kunden', `/kunden/${K}`, '/leihwagen']) {
    await gehe(c.p, h)
    expect.soft(await c.p.evaluate(() => document.documentElement.scrollWidth), `Breite ${h}`).toBeLessThanOrEqual(360)
  }
  await gehe(c.p, `/kunden/${K}`)
  await expect(c.p.locator('dl.kv')).toContainText(LANG)   // umgebrochen, nicht abgeschnitten
  expect(c.f).toEqual([])
  await c.k.close()
})

test('E13 Laden abgebrochen: verständliche Meldung, Knopf zum Wiederholen, keine falsche Entwarnung', async ({ browser }) => {
  const g = await neuesGeraet(browser), p = g.p, nochmal = p.getByRole('button', { name: 'Erneut versuchen' })
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const daten = /rest\/v1\//, stoer = (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Störung"}' })
  for (const h of ['/', '/auftraege', '/kunden', '/rechnungen', '/reifenhotel', '/artikel', '/plan', '/chat?r=kunden', '/tickets']) {
    await gehe(p, '/checkin')
    await p.route(daten, stoer)
    await gehe(p, h)
    await expect.soft(nochmal.first(), `Knopf ${h}`).toBeVisible()
    await expect.soft(p.getByText('Alle eingelagerten Reifen sind in Ordnung.')).toHaveCount(0)
    if (h === '/artikel') await expect.soft(p.locator('.stats')).not.toContainText('0')
    await p.unroute(daten)
    while (await nochmal.count()) { await nochmal.first().click(); await p.waitForTimeout(400) }
    await expect.soft(p.locator('main .fehler'), `Fehler weg ${h}`).toHaveCount(0)
  }
  // Ohne Netz: deutsche Meldung; kommt es zurück, lädt die Seite von selbst
  await gehe(p, '/checkin')
  await p.route(daten, (r) => r.abort('internetdisconnected'))
  await gehe(p, '/tickets')
  await expect(p.locator('main .fehler')).toContainText('Keine Verbindung zum Server', { timeout: 20000 })
  await p.unroute(daten)
  await p.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(p.locator('main .fehler')).toHaveCount(0)
  // Gelöschter Eintrag: Wiederholen hilft nicht, also kein Knopf
  await gehe(p, '/kunden/00000000-0000-0000-0000-00000000dead')
  await expect(p.getByText(/Nicht gefunden/)).toBeVisible(); await expect(nochmal).toHaveCount(0)
  await g.k.close()
})

test('E14 Zweimal schnell getippt legt nichts doppelt an, auch bei langsamem Netz', async ({ browser }) => {
  const [{ id: K }] = await s.sql("insert into kunde (nachname, mobil) values ('Doppeltipper', '0170 5550001') returning id")
  await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell, naechste_hu) values ('${K}', 'TS-DT 14', 'VW', 'Golf', current_date + 14)`)
  await s.sql(`insert into einwilligung (kunde_id, zweck, quelle) values ('${K}', 'werbung_telefon', 'Test')`)
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await gehe(p, '/kundenbindung')
  const zeile = p.locator('.freigabe-zeile', { hasText: 'Doppeltipper' }), knopfA = zeile.getByRole('button', { name: 'angerufen' })
  await expect(knopfA).toBeVisible()
  await p.route(/rest\/v1\//, async (r) => { await new Promise((f) => setTimeout(f, 300)); await r.continue() })
  // drei Tipps, solange noch gespeichert wird; die kurze Sperre danach prüft tests/doppelt.test.js ohne echte Uhr
  await knopfA.evaluate(async (e) => { for (const w of [0, 60, 120]) { await new Promise((f) => setTimeout(f, w)); e.click() } })
  await expect(p.locator('.toast.ok', { hasText: 'Als angerufen vermerkt' })).toBeVisible()
  await expect(zeile).toHaveCount(0)
  expect((await s.sql(`select count(*)::int n from kunde_nachricht where kunde_id = '${K}'`))[0].n).toBe(1)

  // Neues Ticket: Speichern doppelt getippt
  await gehe(p, '/tickets?neu=1')
  await dialog(p).getByLabel('Worum geht es?').fill('Doppelt getippt')
  await dialog(p).getByRole('button', { name: 'Anlegen' }).evaluate((e) => { e.click(); e.click() })
  await expect(dialog(p)).toHaveCount(0)
  expect((await s.sql("select count(*)::int n from ticket where titel = 'Doppelt getippt'"))[0].n).toBe(1)
  await g.k.close()
})

test('E15 Zwei Geräte gleichzeitig: niemand überschreibt den anderen still', async ({ browser }) => {
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const firma = async () => (await s.sql('select datenschutz_kontakt k, datenschutz_url u from firma where id = 1'))[0]
  const vorher = await firma(), frage = p.getByRole('dialog', { name: 'Gleichzeitig geändert' })

  // Firmendaten: anderes Feld → beides bleibt, gleiches Feld → Rückfrage
  await gehe(p, '/datenschutz?r=angaben')
  const karte = p.locator('.card', { hasText: 'Datenschutzhinweis für Kunden' }), kontakt = karte.getByLabel('Kontakt für Datenschutz')
  await expect(kontakt).toBeVisible()
  await s.sql("update firma set datenschutz_url = 'https://anderes-geraet.example' where id = 1")
  await kontakt.fill('Büro'); await knopf(karte, 'Speichern').click()
  await expect.poll(async () => (await firma()).k).toBe('Büro')
  expect((await firma()).u).toBe('https://anderes-geraet.example')
  await p.waitForTimeout(700)
  await s.sql("update firma set datenschutz_kontakt = 'Vom Tablet' where id = 1")
  await kontakt.fill('Vom Handy'); await knopf(karte, 'Speichern').click()
  await expect(frage).toContainText('Vom Tablet')
  await knopf(frage, 'Abbrechen').click()
  expect((await firma()).k).toBe('Vom Tablet')
  await knopf(karte, 'Speichern').click(); await knopf(frage, 'Meine speichern').click()
  await expect.poll(async () => (await firma()).k).toBe('Vom Handy')
  await s.sql(`update firma set datenschutz_kontakt = ${vorher.k ? `'${vorher.k}'` : 'null'}, datenschutz_url = ${vorher.u ? `'${vorher.u}'` : 'null'} where id = 1`)

  // Paket: Positionen werden im Ganzen ersetzt
  const [{ id: P }] = await s.sql("insert into paket (name, gruppe) values ('Gleichzeitig-Paket', 'arbeit') returning id")
  await s.sql(`insert into paket_position (paket_id, pos, bezeichnung, menge, einheit, einzelpreis_netto) values ('${P}', 1, 'Alt', 1, 'Stk', 10)`)
  await gehe(p, '/pakete'); await p.getByText('Gleichzeitig-Paket').first().click()
  await expect(p.getByRole('dialog', { name: /Gleichzeitig-Paket/ })).toBeVisible()
  await s.sql(`insert into paket_position (paket_id, pos, bezeichnung, menge, einheit, einzelpreis_netto) values ('${P}', 2, 'Vom Tablet ergänzt', 1, 'Stk', 20)`)
  await knopf(p.getByRole('dialog', { name: /Gleichzeitig-Paket/ }), 'Speichern').click()
  await expect(frage).toBeVisible(); await knopf(frage, 'Abbrechen').click()
  expect((await s.sql(`select count(*)::int n from paket_position where paket_id = '${P}'`))[0].n).toBe(2)

  // Bestellung: anderes Gerät war schneller
  const [{ id: L }] = await s.sql("insert into lieferant (name) values ('Gleichzeitig GmbH') returning id")
  const [{ id: B }] = await s.sql(`insert into bestellung (lieferant_id) values ('${L}') returning id`)
  await gehe(p, `/bestellungen/${B}`); await expect(p.getByRole('button', { name: /bestellt/i }).first()).toBeVisible()
  await s.sql(`update bestellung set status = 'storniert' where id = '${B}'`)
  await p.getByRole('button', { name: /bestellt/i }).first().click()
  await expect(p.getByText('Ein anderes Gerät war schneller')).toBeVisible()
  expect((await s.sql(`select status from bestellung where id = '${B}'`))[0].status).toBe('storniert')
  await g.k.close()
})

test('E16 Suche: jede Schreibweise findet den Kunden', async ({ browser }) => {
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const [{ id: K }] = await s.sql("insert into kunde (vorname, nachname, ort, mobil, email) values ('Änne', 'Schüßler', 'Bruckmühl', '0171/555 66 77', 'aenne@example.org') returning id")
  await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell) values ('${K}', 'RO-XY 987', 'Opel', 'Astra')`)
  await p.keyboard.press('/')
  const feld = p.getByLabel('Suchbegriff'), treffer = p.locator('.suche-treffer', { hasText: 'Schüßler' })
  for (const w of ['schuessler', 'Schüßler Bruckmühl', '+49 171 5556677', '01715556677', 'aenne@example', 'roxy987', 'RO XY 987']) {
    await feld.fill('zzzz'); await expect(p.getByText('Nichts gefunden.')).toBeVisible()
    await feld.fill(w); await expect(treffer.first(), w).toBeVisible()
  }
  await p.keyboard.press('Escape')
  await gehe(p, '/kunden'); const kfeld = p.getByLabel('Kunden und Fahrzeuge suchen')
  for (const w of ['roxy987', 'Schüßler']) { await kfeld.fill('zzzz'); await expect(p.getByText('Kein Kunde und kein Auto gefunden')).toBeVisible(); await kfeld.fill(w); await expect(p.locator('tbody tr', { hasText: 'RO-XY 987' }), w).toHaveCount(1) }
  await kfeld.fill('ro xy 987'); await kfeld.press('Enter'); await expect(p).toHaveURL(new RegExp(K))
  await gehe(p, '/checkin'); await p.getByRole('textbox').first().fill('0171 5556677')
  await expect(p.getByText('RO-XY 987').first()).toBeVisible()
  await g.k.close()
})

test('E17 Monatsende: Rechnung vom 31. fehlt nicht, auch mit griechischer Uhr am Gerät. Über 1.000 Rechnungen werden ausgewertet', async ({ browser }) => {
  // Alte Rechnungen lassen sich nur an den Schutzregeln vorbei anlegen, das geht nur in dieser Testdatenbank
  const [{ id: K }] = await s.sql("insert into kunde (nachname) values ('Altkunde') returning id")
  await s.db.exec(`set session_replication_role = replica;
    insert into rechnung (kunde_id, typ, status, rechnungsnr, rechnungsdatum, leistungsdatum, summe_netto, summe_ust, summe_brutto, kunde_snapshot)
      select '${K}', 'rechnung', 'festgeschrieben', 'ALT-' || i, d, d, 10, 0, 10, '{"anzeigename":"Altkunde"}'
        from generate_series(1, 1050) i cross join lateral (select case when i = 1050 then date '2024-12-31' else date '2024-01-01' + i % 300 end as d) x;
    set session_replication_role = origin`)
  try {
    const g = await neuesGeraet(browser, { timezoneId: 'Europe/Athens' }), p = g.p
    await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
    await gehe(p, '/rechnungen'); await p.getByLabel('Monat', { exact: true }).fill('2024-12')
    await expect(p.getByText('ALT-1050').first()).toBeVisible()
    await gehe(p, '/leitstand')
    const bereich = async (name) => { const b = p.locator('details', { has: p.locator('summary', { hasText: name }) }).last(); await b.locator('summary').first().click(); return b }
    await bereich('Wochenkapazität und Unternehmer-Cockpit')
    await expect((await bereich('CRM Pro')).getByLabel('Segment')).toBeVisible()
    const leistung = await bereich('Leistungsrentabilität')
    await leistung.getByLabel('Jahr').fill('2024')
    await expect(leistung.getByText(/1\.?050 Rechnungen/).first()).toBeVisible()
    await g.k.close()
  } finally {
    await s.db.exec(`set session_replication_role = replica; delete from rechnung where rechnungsnr like 'ALT-%'; set session_replication_role = origin`)
  }
})

test('E18 Fahrzeughistorie: Teile mit Artikelnummern je Auto, Nummer auch im Auftrag', async ({ browser }) => {
  const [{ id: K }] = await s.sql("insert into kunde (nachname) values ('Historie') returning id")
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell, km_stand) values ('${K}', 'RO-HI 1', 'VW', 'Golf', 92400) returning id`)
  const [{ id: T }] = await s.sql("insert into artikel (artikelnr, herstellernr, hersteller, bezeichnung) values ('BS-HIST', '1K0 615 301', 'ATE', 'Bremsscheibe Golf') returning id")
  const [{ id: A }] = await s.sql(`insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch) values ('${K}', '${F}', 80000, 'Bremsen machen') returning id`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto) values ('${A}', 1, '${T}', 'Bremsscheibe Golf', 2, 'Stk', 60), ('${A}', 2, null, 'Einbau', 1, 'Std', 80)`)
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await gehe(p, `/kunden/${K}`); await knopf(p, 'Historie').click()
  await expect(p.getByRole('heading', { name: 'Historie RO-HI 1' })).toBeVisible()
  await expect(p.getByText('seitdem 12.400 km gefahren')).toBeVisible()
  await p.getByLabel('In der Historie suchen').fill('1k0615301')
  await expect(p.getByText('BS-HIST')).toBeVisible(); await expect(p.getByText('Einbau')).toHaveCount(0)
  await p.locator('.historie a').first().click()
  await expect(p.locator('#positionen .teil-nr')).toHaveText('BS-HIST · 1K0 615 301')
  await gehe(p, `/halle/${A}`); await expect(p.locator('.teil-nr').first()).toHaveText('BS-HIST · 1K0 615 301')
  await gehe(p, `/fahrzeug/${F}`); await p.setViewportSize({ width: 360, height: 780 })
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(g.f).toEqual([])
  await g.k.close()
})

test('E19 Leihwagen und Termine: Gerät mit fremder Uhrzone rechnet in Werkstattzeit', async ({ browser }) => {
  const [{ id: K }] = await s.sql("insert into kunde (nachname) values ('Fernreise') returning id")
  const [{ id: W }] = await s.sql("insert into leihwagen (kennzeichen, marke, modell, versicherung) values ('RO-TZ 1', 'VW', 'Up', 'x') returning id")
  const g = await neuesGeraet(browser, { timezoneId: 'America/Los_Angeles' }), p = g.p
  await anmelden(p, CHEF)
  await gehe(p, '/leihwagen')
  const berlin = (d, o) => new Date(d).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', ...o })
  const kopf = p.locator('table.leih-plan thead th').nth(1)
  await expect(kopf).toContainText(berlin(Date.now(), { day: 'numeric', month: 'numeric' }))
  const in3 = new Date(Date.now() + 3 * 86400e3)
  await p.getByRole('button', { name: `RO-TZ 1 am ${berlin(in3)} reservieren` }).click()
  const tage = ['Ausgabe', 'Rückgabe'].map((n) => dialog(p).getByLabel(n, { exact: true })), uhren = ['Ausgabe', 'Rückgabe'].map((n) => dialog(p).getByLabel(`${n}: Uhrzeit`))
  const iso = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  await expect(tage[0]).toHaveValue(iso(in3)); await expect(uhren[0]).toHaveValue('08:00')
  await expect(tage[1]).toHaveValue(iso(+in3 + 86400e3)); await expect(uhren[1]).toHaveValue('17:00')
  await p.keyboard.press('Escape')
  // Ein Vertrag, der in Berlin heute um 23:30 beginnt, steht unter heute
  await s.sql(`insert into leihvertrag (kunde_id, leihwagen_id, von, bis) values ('${K}', '${W}', '${iso(Date.now() + 5 * 86400e3)} 23:30 Europe/Berlin', '${iso(Date.now() + 6 * 86400e3)} 17:00 Europe/Berlin')`)
  await p.reload()
  const zellen = p.locator('table.leih-plan tbody tr', { hasText: 'RO-TZ 1' }).locator('td')
  await expect(zellen.nth(6)).toHaveClass(/belegt/)
  await expect(zellen.nth(7)).toHaveClass(/belegt/)
  await expect(zellen.nth(5)).not.toHaveClass(/belegt/)
  await expect(zellen.nth(8)).not.toHaveClass(/belegt/)
  expect(g.f).toEqual([])
  await g.k.close()
})

test('E20 Datenübernahme mit über 1.000 Artikeln: zweimal eingelesen legt nichts doppelt an, der Bestand stimmt', async ({ browser }) => {
  test.setTimeout(90000)
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const einlesen = async (zeilen) => {
    await gehe(p, '/'); await gehe(p, '/datenuebernahme')
    await p.getByLabel('CSV für Artikel').setInputFiles({ name: 'artikel.csv', mimeType: 'text/csv', buffer: Buffer.from('Artikelnummer;Bezeichnung;EK;Bestand\n' + zeilen.join('\n')) })
    await knopf(p, 'Prüfen').click()
  }
  const zahl = (name) => p.locator('.stat', { hasText: name })
  const lager = async () => (await s.sql("select count(*)::int n, sum(b.bestand)::float8 b from artikel a join v_lagerbestand b on b.id = a.id where a.artikelnr like 'GR-%'"))[0]
  const alle = Array.from({ length: 1150 }, (_, i) => `GR-${String(i).padStart(4, '0')};Teil ${i};1,50;2`)
  await einlesen(alle)
  await expect(zahl('Artikel neu')).toContainText('1150')
  await knopf(p, '3. Übernehmen').click(); await knopf(dialog(p), 'Übernehmen').click()
  await expect(p.getByRole('heading', { name: 'Datenübernahme abgeschlossen' })).toBeVisible({ timeout: 40000 })
  expect(await lager()).toEqual({ n: 1150, b: 2300 })
  // Dieselbe Datei noch einmal: alles wird erkannt
  await einlesen(alle)
  await expect(zahl('Schon vorhanden')).toContainText('1150'); await expect(zahl('Artikel neu')).toContainText('0')
  await expect(knopf(p, '3. Übernehmen')).toBeDisabled()
  // Aktualisieren stellt den Bestand auf den Wert der Datei, statt ihn dazuzuzählen
  await einlesen(['GR-0001;Teil 1;1,50;5', 'GR-1149;Teil 1149;1,50;5'])
  await p.locator('input[name=modus]').nth(1).check()
  await knopf(p, '3. Übernehmen').click(); await knopf(dialog(p), 'Übernehmen').click()
  await expect(p.getByRole('heading', { name: 'Datenübernahme abgeschlossen' })).toBeVisible()
  expect(await lager()).toEqual({ n: 1150, b: 2306 })
  expect(g.f).toEqual([])
  await g.k.close()
})

test('E21 Etikettenvorlage: auf einem Gerät gespeichert, auf dem anderen da; Löschen gilt für alle und steht im Protokoll', async ({ browser }) => {
  const a = await neuesGeraet(browser), b = await neuesGeraet(browser)
  for (const g of [a, b]) { await anmelden(g.p, CHEF); await expect(g.p.getByText('Heute zu tun')).toBeVisible() }
  const oeffnen = async (p) => { await gehe(p, '/'); await gehe(p, '/artikel'); await p.getByRole('button', { name: 'Etiketten', exact: true }).click(); await expect(p.getByText('sehen alle im Betrieb')).toBeVisible() }
  const sichern = async (p, name, text) => {
    await p.getByLabel('Text', { exact: true }).fill(text); await knopf(p, 'Als Vorlage speichern').click()
    const d = p.getByRole('dialog', { name: 'Vorlage speichern' }); await d.getByLabel('Name').fill(name); await d.getByRole('button', { name: 'Speichern' }).click()
  }
  await oeffnen(a.p); await sichern(a.p, 'Regal Bremsen', '# Bremsen')
  await expect(a.p.getByRole('button', { name: '★ Regal Bremsen' })).toBeVisible()
  await oeffnen(b.p); await b.p.getByRole('button', { name: '★ Regal Bremsen' }).click(); await expect(b.p.getByLabel('Text', { exact: true })).toHaveValue('# Bremsen')
  // Zweites Gerät löscht, das erste will noch überschreiben: klare Meldung, nichts geht still verloren
  await knopf(b.p, 'Vorlage löschen').click(); await expect(dialog(b.p)).toContainText('auf allen Geräten'); await dialog(b.p).getByRole('button', { name: 'Löschen', exact: true }).click()
  await expect(b.p.getByRole('button', { name: '★ Regal Bremsen' })).toHaveCount(0)
  await sichern(a.p, 'Regal Bremsen', '# Bremsen neu'); await dialog(a.p).getByRole('button', { name: 'Überschreiben' }).click()
  await expect(a.p.locator('.toast.err')).toContainText('gerade jemand anders gelöscht')
  expect(await s.sql('select name, aktiv from etikett_vorlage')).toEqual([{ name: 'Regal Bremsen', aktiv: false }])
  expect((await s.sql("select count(*)::int n from audit_log where tabelle = 'etikett_vorlage'"))[0].n).toBe(2)
  for (const g of [a, b]) { expect(g.f).toEqual([]); await g.k.close() }
})

test('E22 Notiz im Auftrag: im Funkloch getippt, inzwischen vom Kollegen geändert → Rückfrage statt überschreiben', async ({ browser }) => {
  const g = await neuesGeraet(browser), p = g.p
  const [{ id: K }] = await s.sql("insert into kunde (typ, nachname) values ('privat', 'Funkloch') returning id")
  const [{ id: A }] = await s.sql(`insert into auftrag (kunde_id, interne_notiz) values ('${K}', 'Start') returning id`)
  const db = async () => (await s.sql(`select interne_notiz n, kundenwunsch w from auftrag where id = '${A}'`))[0]
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible(); await gehe(p, `/auftraege/${A}`)
  const notiz = p.getByLabel('Interne Notiz (nicht auf Rechnung)'), wunsch = p.getByLabel('Kundenwunsch'), rot = p.locator('.nicht-gespeichert'), frage = p.getByRole('dialog', { name: 'Gleichzeitig geändert' })
  await expect(notiz).toHaveValue('Start')
  await p.evaluate(() => { window.__werkstattOffline = true }); await notiz.fill('Von mir'); await notiz.blur(); await expect(rot).toBeVisible()
  await p.evaluate(() => { window.__werkstattOffline = false }); await s.sql(`update auftrag set interne_notiz = 'Vom Kollegen' where id = '${A}'`)
  // Ein anderes Feld speichert und lädt den Auftrag neu: Das Getippte bleibt trotzdem stehen
  await wunsch.fill('Ölwechsel'); await wunsch.blur(); await expect.poll(async () => (await db()).w).toBe('Ölwechsel'); await p.waitForTimeout(700)
  await expect(notiz).toHaveValue('Von mir'); await expect(rot).toBeVisible()
  await knopf(rot, 'Nochmal speichern').click(); await expect(frage).toContainText('Vom Kollegen'); await knopf(frage, 'Abbrechen').click()
  await expect(notiz).toHaveValue('Vom Kollegen'); await expect(rot).toHaveCount(0); expect((await db()).n).toBe('Vom Kollegen')
  await notiz.fill('Beide zusammen'); await notiz.blur(); await expect.poll(async () => (await db()).n).toBe('Beide zusammen')
  await g.k.close()
})

test('E23 Name statt E-Mail, Rechte je Funktion, zweites Fenster bleibt aktuell und öffnet Aufträge im Hauptfenster', async ({ browser }) => {
  const K = ['r.annahme@test.example', 'Annahme-Testwort-23'], F = '00000000-0000-0000-0e23-0000000000f1', A = '00000000-0000-0000-0e23-0000000000a1'
  await s.kontoAnlegen(...K)
  await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle, rechte) select id, email, 'mitarbeiter', '{}' from auth.users where email = '${K[0]}' on conflict (user_id) do nothing`)
  await s.sql(`insert into fahrzeug (id, kunde_id, kennzeichen, marke, modell) values ('${F}', '00000000-0000-0000-00e1-000000000001', 'TS-E 23', 'VW', 'Polo')`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, da_seit) values ('${A}', '00000000-0000-0000-00e1-000000000001', '${F}', 'E23', now())`)
  const c = await neuesGeraet(browser)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible()
  await gehe(c.p, '/einstellungen?b=sicherheit')
  const zeile = c.p.locator('tr', { hasText: K[0] }).first()
  await c.p.getByRole('button', { name: `Namen von ${K[0]} ändern` }).click()
  await dialog(c.p).getByLabel('Name').fill('Resi Annahme'); await knopf(dialog(c.p), 'Speichern').click(); await expect(zeile).toContainText('Resi Annahme')
  // Annahme: schreibt Rechnungen, sieht aber keine Kontostände
  await c.p.getByRole('button', { name: `Rechte von ${K[0]} ändern` }).click()
  await c.p.getByRole('group', { name: 'Funktion im Betrieb' }).getByRole('button', { name: 'Annahme' }).click()
  await expect(c.p.locator('.rechte-wahl')).toContainText('Bleibt verborgen: Kontostände und Kontoumsätze.')
  await knopf(c.p, 'Rechte speichern').click(); await expect(zeile).toContainText('Annahme')
  // Am Auftrag steht der Name, gespeichert wird das Konto
  await gehe(c.p, `/auftraege/${A}`)
  const berater = c.p.getByLabel('Berater'); await berater.fill('Resi Annahme'); await berater.blur()
  await expect.poll(async () => (await s.sql(`select berater from auftrag where id = '${A}'`))[0].berater).toBe(K[0]); await expect(berater).toHaveValue('Resi Annahme')

  const g = await neuesGeraet(browser); await anmelden(g.p, K); await expect(g.p.getByText('Heute zu tun')).toBeVisible()   // angemeldet wird weiter mit E-Mail
  const menue = g.p.getByRole('navigation', { name: 'Hauptnavigation' }).first()
  await expect(menue).toContainText('Resi Annahme'); await gehe(g.p, '/vorgaenge'); await expect(g.p.getByRole('navigation', { name: 'Vorgänge' }).getByRole('link', { name: 'Rechnungen', exact: true })).toBeVisible(); await gruppenAuf(menue); await expect(menue.getByRole('link', { name: 'Geld' })).toBeVisible(); await expect(menue.locator('a[href="#/bank"]')).toHaveCount(0)

  // Zweites Fenster
  await gehe(c.p, '/auftraege')
  const [zwei] = await Promise.all([c.k.waitForEvent('page'), knopf(c.p, 'Zweites Fenster').click()])
  await expect(zwei.locator('.zweit-leiste')).toBeVisible(); await expect(zwei.locator('.side')).toBeHidden()
  const karte = zwei.getByText('TS-E 23').first(); await expect(karte).toBeVisible()
  await gehe(c.p, '/kunden'); await karte.click()
  await expect(c.p).toHaveURL(new RegExp(`/auftraege/${A}`)); await expect(zwei).toHaveURL(/#\/auftraege$/)
  await zwei.locator('.zweit-leiste').getByRole('button', { name: 'Halle' }).click(); await expect(zwei.getByText('TS-E 23').first()).toBeVisible()
  const kartev = zwei.locator('.halle-ohne', { hasText: 'TS-E 23' }); await expect(kartev.locator('.buehnen-auto', { hasText: 'TS-E 23' })).toContainText('wartet')
  await c.p.getByRole('button', { name: 'Weitere Aktionen' }).click(); await c.p.getByRole('button', { name: /In Arbeit$/ }).first().click()
  await expect(kartev.locator('.buehnen-auto', { hasText: 'TS-E 23' })).toContainText('in Arbeit')      // ohne Neuladen von Hand
  expect([...g.f, ...c.f]).toEqual([])
  await c.k.close(); await g.k.close()
})

test('E24 Notiz im langsamen Netz: verlassen und zurück, bevor gespeichert ist → der neue Text erscheint von selbst', async ({ browser }) => {
  const A = '00000000-0000-0000-0e24-0000000000a1', c = await neuesGeraet(browser)
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch) values ('${A}', '00000000-0000-0000-00e1-000000000001', 'E24')`)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible()
  await c.p.route('**/rest/v1/auftrag?*', async (r) => { if (r.request().method() === 'PATCH') await new Promise((f) => setTimeout(f, 2500)); await r.continue() })
  const notiz = c.p.getByLabel('Interne Notiz (nicht auf Rechnung)')
  await gehe(c.p, `/auftraege/${A}`); await notiz.fill('Teil ist da'); await notiz.blur()
  await gehe(c.p, '/kunden'); await expect(notiz).toHaveCount(0)
  await gehe(c.p, `/auftraege/${A}`); await expect(notiz).toHaveValue('Teil ist da')
  expect((await s.sql(`select interne_notiz n from auftrag where id = '${A}'`))[0].n).toBe('Teil ist da')
  expect(c.f).toEqual([]); await c.k.close()
})

test('E25 Inhaber-Schutz und Notzugang: anderer Chef kann nicht sperren, verlorenes Handy sperrt nicht aus', async ({ browser }) => {
  const INH = ['inhaber@test.example', 'Inhaber-Testwort-1']
  const id = await s.kontoAnlegen(...INH)
  await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle) values ('${id}', '${INH[0]}', 'chef') on conflict (user_id) do update set rolle = 'chef'`)
  const h = await neuesGeraet(browser)
  await h.k.addInitScript(() => { window.print = () => { window.__druck = document.querySelector('.druck-notfall')?.textContent } })
  await anmelden(h.p, INH); await expect(h.p.getByRole('link', { name: 'Vorgänge' }).first()).toBeVisible()
  await gehe(h.p, '/einstellungen?b=sicherheit')
  await expect(h.p.getByText('Deine Notfall-Codes')).toHaveCount(0)            // erst mit Zwei-Faktor sinnvoll
  await knopf(h.p, 'Mein Konto schützen').click(); await dialog(h.p).getByRole('button', { name: 'Mein Konto schützen' }).click()
  await expect(h.p.getByText('Dein Konto kann niemand sperren')).toBeVisible()

  // Der andere Chef sieht es und hat keinen Knopf; auch direkt an der Datenbank geht es nicht
  const c = await neuesGeraet(browser)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible(); await gehe(c.p, '/einstellungen?b=sicherheit')
  const zeile = c.p.locator('tr', { hasText: INH[0] }).first()
  await expect(zeile).toContainText('Inhaber'); await expect(zeile.getByRole('button', { name: 'Abmelden' })).toBeVisible()
  await expect(zeile.getByRole('button', { name: 'Sperren' })).toHaveCount(0); await expect(zeile.getByRole('combobox')).toHaveCount(0)
  await expect(s.sql(`delete from auth.users where id = '${id}'`)).rejects.toThrow(/geschützt/)

  // Zwei-Faktor und Codes
  await knopf(h.p, 'Zwei-Faktor einrichten').click(); await h.p.getByText('Scannen geht nicht?').click()
  const geheim = (await h.p.locator('details p.mono').innerText()).trim()
  await h.p.getByLabel('6-stelliger Code').fill(code2fa(geheim)); await knopf(h.p, 'Bestätigen').click()
  await knopf(h.p, 'Codes erstellen').click()
  await expect(h.p.locator('.notfall-codes code')).toHaveCount(8)
  const codes = await h.p.locator('.notfall-codes code').allInnerTexts()
  await dialog(h.p).getByRole('button', { name: 'Drucken' }).click()
  const druck = await h.p.evaluate(() => window.__druck); for (const x of [...codes, INH[0], 'Handy verloren?']) expect(druck).toContain(x)
  await dialog(h.p).getByRole('button', { name: 'Schließen' }).last().click(); await dialog(h.p).getByRole('button', { name: 'Ja, schließen' }).click()
  await expect(h.p.getByText('8 übrig')).toBeVisible(); await expect(h.p.locator('.notfall-codes')).toHaveCount(0)

  // Handy weg: neues Gerät, Passwort und Code vom Blatt
  const n = await neuesGeraet(browser)
  await n.p.setViewportSize({ width: 360, height: 740 })
  await anmelden(n.p, INH); await expect(n.p.getByRole('heading', { name: 'Code eingeben' })).toBeVisible()
  await knopf(n.p, 'Handy verloren?').click()
  const feld = n.p.getByLabel('Notfall-Code'), los = knopf(n.p, 'Mit Notfall-Code anmelden')
  await expect(los).toBeDisabled(); await feld.fill('AAAA-AAAA-AAAA-AAAA'); await los.click()
  await expect(n.p.getByText(/stimmt nicht.*Noch 4 Versuche/).first()).toBeVisible()
  expect(await n.p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await feld.fill(codes[0].toLowerCase().replaceAll('-', ' ')); await expect(feld).toHaveValue(codes[0]); await los.click()
  await expect(n.p.getByText(/Noch 7 Notfall-Codes übrig/).first()).toBeVisible()
  await expect(n.p.getByText('Heute zu tun').first()).toBeVisible()
  await n.p.setViewportSize({ width: 1280, height: 800 }); await gehe(n.p, '/einstellungen?b=sicherheit')
  await expect(knopf(n.p, 'Zwei-Faktor einrichten')).toBeVisible()             // alte Code-App ist weg

  // Das alte Gerät ist draußen, der andere Chef sieht es im Protokoll
  await h.p.reload(); await expect(h.p.getByLabel('Passwort')).toBeVisible()
  await knopf(c.p, 'Aktualisieren').first().click(); await c.p.reload(); await gehe(c.p, '/einstellungen?b=sicherheit')
  await expect(c.p.getByText(`Anmeldung mit Notfall-Code: ${INH[0]}`).first()).toBeVisible()
  expect(n.f).toEqual([]); expect(c.f).toEqual([])
  // Aufräumen, damit andere Fälle ihre Ausgangslage behalten
  await s.sql("begin; select set_config('werkstatt.inhaber_wechsel', 'ja', true); update mitarbeiter_zugang set inhaber = false; commit").catch(() => {})
  for (const g of [h, c, n]) await g.k.close()
})

test('E26 Dritter Bildschirm: im Eingabefenster geändert, die anderen Fenster zeigen es von selbst', async ({ browser }) => {
  const A = '00000000-0000-0000-0e26-0000000000a1', c = await neuesGeraet(browser)
  await s.sql(`insert into fahrzeug (id, kunde_id, kennzeichen, marke) values ('00000000-0000-0000-0e26-0000000000f1', '00000000-0000-0000-00e1-000000000001', 'TS-E 26', 'VW')`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch) values ('${A}', '00000000-0000-0000-00e1-000000000001', '00000000-0000-0000-0e26-0000000000f1', 'E26')`)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible(); await gehe(c.p, '/leitstand')
  const [zwei] = await Promise.all([c.k.waitForEvent('page'), knopf(c.p, 'Zweites Fenster').click()])
  const [drei] = await Promise.all([c.k.waitForEvent('page'), knopf(c.p, '3. Bildschirm: Eingabe').click()])
  await expect(drei.locator('.zweit-leiste b')).toHaveText('Eingabe'); await expect(drei).toHaveURL(/#\/checkin/); await expect(drei.locator('.side')).toBeHidden()
  await expect(zwei.locator('.zweit-leiste b')).toHaveText('Zweites Fenster')
  // Einzelheiten öffnen hier, nicht im Hauptfenster
  await drei.locator('.zweit-leiste').getByRole('button', { name: 'Aufträge' }).click(); await drei.getByText('TS-E 26').first().click()
  await expect(drei).toHaveURL(new RegExp(`/auftraege/${A}`)); await expect(c.p).toHaveURL(/#\/leitstand$/)
  await zwei.locator('.zweit-leiste').getByRole('button', { name: 'Halle' }).click(); const auto = zwei.locator('.halle-ohne .buehnen-auto', { hasText: 'TS-E 26' })
  await drei.getByRole('button', { name: 'Weitere Aktionen' }).click(); await drei.getByRole('button', { name: /In Arbeit$/ }).first().click(); await expect(auto).toContainText('in Arbeit')
  // Nochmal klicken holt dasselbe Fenster, statt ein viertes zu öffnen
  await knopf(c.p, '3. Bildschirm: Eingabe').click(); await c.p.waitForTimeout(500); expect(c.k.pages().length).toBe(3)
  expect(c.f).toEqual([]); await c.k.close()
})

test('E27 Vorgänge: alte offene Rechnung bleibt sichtbar; Ziehen speichert die ganze Reihenfolge mit einer Anfrage oder gar nicht', async ({ browser }) => {
  const K = '00000000-0000-0000-00e1-000000000001', A = '00000000-0000-0000-0e27-0000000000a1', c = await neuesGeraet(browser)
  await s.sql(`insert into auftrag (kunde_id, status, annahme_am, kundenwunsch) select '${K}', 'storniert', now() + i * interval '1 second', 'E27 Füller' from generate_series(1, 320) i`)
  await s.sql(`insert into auftrag (id, kunde_id, status, annahme_am, kundenwunsch) values ('${A}', '${K}', 'abgerechnet', '2020-01-02', 'E27 uralt')`)
  await s.sql(`insert into rechnung (kunde_id, auftrag_id, erstellt_am) values ('${K}', '${A}', '2020-01-03')`)
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible(); await gehe(c.p, '/vorgaenge')
  await c.p.getByLabel('Vorgänge suchen').fill('E27 uralt'); await expect(c.p.locator('tbody tr.klick')).toHaveCount(1); await expect(c.p.locator('tbody tr.klick')).toContainText('Entwurf')

  const B = '00000000-0000-0000-0e27-0000000000b1'
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch) values ('${B}', '${K}', 'E27 ziehen')`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, einheit, einzelpreis_netto) values ('${B}', 1, 'Inspektion', 'pausch.', 99), ('${B}', 2, 'inkl. Öl', 'L', 0), ('${B}', 3, 'inkl. Filter', 'Stk', 0), ('${B}', 4, 'Wischer', 'Stk', 20), ('${B}', 5, 'Birne', 'Stk', 5)`)
  const reihe = async () => (await s.sql(`select string_agg(bezeichnung, '|' order by pos) r from auftragsposition where auftrag_id = '${B}'`))[0].r
  const anfragen = []; c.p.on('request', (r) => { if (/\/rpc\/pos/.test(r.url()) && r.method() === 'POST') anfragen.push(r.url().split('/').pop()) })
  await gehe(c.p, '/auftraege/' + B); const zeilen = c.p.locator('#positionen tbody tr'), namen = () => c.p.locator('#positionen').getByLabel('Bezeichnung').evaluateAll((l) => l.map((x) => x.value).join('|'))
  await expect(zeilen).toHaveCount(5)
  const ziehen = async (von, nach) => {
    await zeilen.nth(nach).evaluate((e) => e.scrollIntoView({ block: 'center' })); const h = (await zeilen.nth(nach).boundingBox()).height
    await zeilen.nth(von).locator('.griff').dragTo(zeilen.nth(nach), { targetPosition: { x: 200, y: h - 4 } })
  }
  await ziehen(0, 4); const neu = 'Wischer|Birne|Inspektion|inkl. Öl|inkl. Filter'
  await expect.poll(reihe).toBe(neu); await expect.poll(namen).toBe(neu); expect(anfragen).toEqual(['positionen_ordnen'])

  // Funkloch: nichts wird halb gespeichert, die Anzeige springt zurück
  await c.p.route('**/rpc/positionen_ordnen', (r) => r.abort()); await ziehen(0, 1)
  await expect.poll(namen).toBe(neu); expect(await reihe()).toBe(neu); await c.p.unroute('**/rpc/positionen_ordnen')
  // Inzwischen kam am anderen Gerät etwas dazu: abgelehnt statt überschrieben
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, einzelpreis_netto) values ('${B}', 9, 'Neu', 1)`)
  await expect(c.p.locator('#positionen .btn', { hasText: '+ Arbeitszeit' })).toBeEnabled(); await ziehen(0, 1)
  await expect(c.p.getByText('Die Positionen haben sich geändert').first()).toBeVisible(); expect(await reihe()).toBe(neu + '|Neu'); await expect(zeilen).toHaveCount(6)
  await c.k.close()
})

test('E28 Eigene Rechte-Vorlage und Übersicht, Menü folgt dem Konto auf ein zweites Gerät, Angebot im Kundenportal auch ohne Netz', async ({ browser }) => {
  const L = [['ruth.muster@test.example', 'Ruth-Testwort-28'], ['timo.muster@test.example', 'Timo-Testwort-28']]
  for (const x of L) { await s.kontoAnlegen(...x); await s.sql("insert into mitarbeiter_zugang (user_id, email, rolle) select id, email, 'mitarbeiter' from auth.users where email = $1 on conflict (user_id) do nothing", [x[0]]) }
  const c = await neuesGeraet(browser), g = await neuesGeraet(browser), h = await neuesGeraet(browser, { viewport: { width: 390, height: 844 } })
  await anmelden(c.p, CHEF); await expect(c.p.getByText('Heute zu tun')).toBeVisible(); await gehe(c.p, '/einstellungen?b=sicherheit')
  const wahl = (n) => c.p.getByRole('group', { name: 'Rechte von ' + L[n][0] }), aendern = (n) => c.p.getByRole('button', { name: `Rechte von ${L[n][0]} ändern` }).first().click()
  const rechte = async (n) => (await s.sql('select rechte from mitarbeiter_zugang where email = $1', [L[n][0]]))[0].rechte
  // Vorlage beim einen merken, beim anderen verwenden
  await aendern(0); for (const b of await wahl(0).getByRole('checkbox', { checked: true }).all()) await b.uncheck().catch(() => {})
  await wahl(0).getByRole('checkbox', { name: /^Lager/ }).check(); await wahl(0).getByRole('button', { name: 'Als Vorlage merken' }).click()
  await dialog(c.p).getByRole('textbox').fill('Aushilfe'); await dialog(c.p).getByRole('button', { name: 'Merken' }).click(); await expect(wahl(0).getByRole('button', { name: 'Aushilfe', exact: true })).toBeVisible()
  await knopf(c.p, 'Rechte speichern').click(); await expect.poll(async () => (await rechte(0)).includes('lager')).toBe(true)
  await aendern(1); await wahl(1).getByRole('button', { name: 'Aushilfe', exact: true }).click(); await knopf(c.p, 'Rechte speichern').click(); await expect.poll(async () => String(await rechte(1))).toBe(String(await rechte(0)))
  // Alle nebeneinander, gemeinsam gespeichert
  await c.p.getByText('Wer darf was? Alle nebeneinander').click(); const t = c.p.locator('.rechte-tabelle')
  for (const x of L) { const spalte = await t.locator('thead th').evaluateAll((l, m) => l.findIndex((e) => e.title === m), x[0]); await t.locator('tbody tr', { hasText: 'Rechnungen' }).first().locator('td').nth(spalte - 1).getByRole('checkbox').check() }
  await knopf(c.p, 'Rechte für 2 Konten speichern').click(); for (const n of [0, 1]) await expect.poll(async () => (await rechte(n)).includes('rechnungen')).toBe(true)

  // Menü: am PC geordnet, am Handy desselben Kontos gleich, beim Kollegen unverändert
  await anmelden(g.p, L[0]); await expect(g.p.getByText('Heute zu tun')).toBeVisible(); await gehe(g.p, '/einstellungen?b=menue')
  await g.p.getByRole('button', { name: 'Ausführlich' }).click(); await g.p.getByRole('checkbox', { name: 'Leihwagen zeigen' }).uncheck(); await g.p.getByLabel('Platz 3').selectOption({ label: 'Chat' })
  await expect.poll(async () => (await s.sql('select ordnung from uebersicht where ordnung is not null')).length).toBe(1)
  await anmelden(h.p, L[0]); await expect(h.p.locator('.mobil-leiste a').nth(2)).toHaveText(/Chat/)
  const fremd = await neuesGeraet(browser); await anmelden(fremd.p, L[1]); await expect(fremd.p.locator('.side').getByRole('link', { name: 'Leihwagen' })).toBeVisible(); await expect(g.p.locator('.side').getByRole('link', { name: 'Leihwagen' })).toHaveCount(0)
  await gehe(g.p, '/leihwagen'); await expect(g.p.getByRole('heading', { name: 'Leihwagen', exact: true })).toBeVisible()      // ausgeblendet ist nicht gesperrt

  // Angebot ins Portal; bricht das Netz ab, bleibt der letzte Stand stehen
  const A = '00000000-0000-0000-0e28-0000000000a1'
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch, angebot) values ('${A}', '${wert.kunde}', 'E28 Zahnriemen', 'offen')`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, einzelpreis_netto) values ('${A}', 1, 'Zahnriemen E28', 100)`)
  await gehe(c.p, '/auftraege/' + A); await c.p.getByRole('button', { name: 'Ins Kundenportal stellen' }).click(); await expect.poll(async () => (await s.sql(`select count(*)::int n from angebot where auftrag_id = '${A}'`))[0].n).toBe(1)
  await expect(dialog(c.p)).toContainText('Jetzt noch den Link schicken')
  const [{ token }] = await s.sql(`select portal_token token from kunde where id = '${wert.kunde}'`), gast = await neuesGeraet(browser, { viewport: { width: 390, height: 844 } })
  await gast.p.goto(`/#/portal/${token}`); const [an] = await s.sql(`select plz, coalesce(nachname, firmenname) wer, werkstatt_intern.hausnummer(strasse) nr from kunde where id = '${wert.kunde}'`); await gast.p.getByLabel('Nachname oder Firma').fill(an.wer); await gast.p.getByLabel('Postleitzahl').fill(an.plz); await gast.p.getByLabel('Hausnummer').fill(an.nr); await knopf(gast.p, 'Weiter').click()
  await expect(gast.p.getByText('Zahnriemen E28').first()).toBeAttached()
  await gast.p.route('**/rest/v1/**', (r) => r.abort()); await gast.p.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(gast.p.getByText('Keine Verbindung. Sie sehen den Stand von').first()).toBeVisible(); await expect(gast.p.getByText('Zahnriemen E28').first()).toBeAttached()
  await gast.p.unroute('**/rest/v1/**'); await gast.p.evaluate(() => window.dispatchEvent(new Event('online'))); await expect(gast.p.getByText('Keine Verbindung.')).toHaveCount(0)
  for (const x of [c, g, h, fremd, gast]) await x.k.close()
})

test('E29 Stempeln auf eine Arbeit: wechseln, ausstempeln, nachträglich zuordnen, Kollege darf nicht', async ({ browser }) => {
  const A = '00000000-0000-0000-0e29-0000000000a1'
  const ICH = ['ines.muster@test.example', 'Ines-Testwort-29']; await s.kontoAnlegen(...ICH)
  await s.sql("insert into mitarbeiter_zugang (user_id, email, rolle) select id, email, 'mitarbeiter' from auth.users where email = $1 on conflict (user_id) do nothing", [ICH[0]])
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell) values ('${wert.kunde}', 'RO-EE 29', 'VW', 'Golf') returning id`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, status) values ('${A}', '${wert.kunde}', '${F}', 'E29 Bremsen', 'in_arbeit')`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, einheit, einzelpreis_netto) values ('${A}', 1, 'Bremsen E29', 'Std', 100), ('${A}', 2, 'Klima E29', 'Std', 100)`)
  const zeiten = () => s.sql(`select arbeit, ende, start, erfasst_von from auftrag_zeit where auftrag_id = '${A}' order by start`)
  const g = await neuesGeraet(browser), c = await neuesGeraet(browser), p = g.p
  await anmelden(p, ICH); await expect(p.getByText('Heute zu tun')).toBeVisible(); await gehe(p, '/stempeluhr'); await p.getByRole('button', { name: 'Woran genau: RO-EE 29' }).click(); const wahl = p.getByRole('group', { name: 'Woran genau?' })
  await wahl.getByRole('button', { name: /Bremsen E29/ }).click(); await expect.poll(async () => (await zeiten()).map((z) => z.arbeit)).toEqual(['Bremsen E29'])
  await expect(p.locator('.stempel-leiste')).toContainText('Bremsen E29'); await wahl.getByRole('button', { name: /Klima E29/ }).click()
  await expect.poll(async () => (await zeiten()).map((z) => [z.arbeit, !!z.ende])).toEqual([['Bremsen E29', true], ['Klima E29', false]])
  await p.locator('.stempel-leiste').getByRole('button', { name: /Ausstempeln/ }).click(); await expect.poll(async () => (await zeiten()).filter((z) => !z.ende).length).toBe(0)
  // Ohne Netz im Auftrag auf eine Arbeit: Die Uhr läuft sichtbar, mit Netz wird genau einmal gebucht
  await gehe(p, '/auftraege/' + A); await p.getByRole('button', { name: 'Woran genau?' }).click(); await expect(p.locator('.arbeit-wahl').getByRole('button', { name: /Bremsen E29/ })).toBeVisible()
  await g.k.setOffline(true); await p.locator('.arbeit-wahl').getByRole('button', { name: /Bremsen E29/ }).click(); await expect(p.getByText(/deine Uhr läuft seit .*Bremsen E29.*\(offline\)/)).toBeVisible(); expect((await zeiten()).length).toBe(2)
  await g.k.setOffline(false); await expect.poll(async () => (await zeiten()).filter((z) => !z.ende).map((z) => z.arbeit), { timeout: 30000 }).toEqual(['Bremsen E29']); expect((await zeiten()).length).toBe(3)
  // Der Chef ordnet im Auftrag um; ein Kollege kann das auch an der Oberfläche vorbei nicht
  await anmelden(c.p, CHEF); await gehe(c.p, '/auftraege/' + A); const zeit = c.p.locator('[data-block="zeit"]'); await expect(zeit.locator('.je-arbeit')).toContainText('Klima E29')
  const auf = zeit.locator('details:not([open]) > summary').first(); if (await auf.count()) await auf.click()
  await zeit.getByLabel('Zeit zuordnen').first().selectOption({ label: 'Ganzer Auftrag' }); await expect.poll(async () => (await zeiten()).filter((z) => !z.arbeit).length).toBe(1)
  expect(g.f.filter((x) => !x.includes("ERR_INTERNET_DISCONNECTED"))).toEqual([]); expect(c.f).toEqual([]); for (const x of [g, c]) await x.k.close()
})

test('E30 Inventur und Abrechnen, während ein Kollege arbeitet: Bestand stimmt, Storniertes bleibt storniert', async ({ browser }) => {
  const A = '00000000-0000-0000-0e30-0000000000a1'
  const [{ id: T }] = await s.sql("insert into artikel (artikelnr, bezeichnung, ek_netto) values ('E30-1', 'Filter E30', 5) returning id")
  const buche = (menge) => s.sql(`insert into lagerbewegung (artikel_id, menge, art) values ('${T}', ${menge}, 'korrektur')`), bestand = async () => (await s.sql(`select coalesce(sum(menge), 0)::float8 n from lagerbewegung where artikel_id = '${T}'`))[0].n
  await buche(10)
  const c = await neuesGeraet(browser), p = c.p; await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await gehe(p, '/lager'); await p.getByLabel('Lager durchsuchen').fill('Filter E30'); await buche(-1)   // seit dem Laden der Liste
  await p.locator('tbody tr.klick', { hasText: 'Filter E30' }).click(); const d = dialog(p); await expect(d.locator('.stats')).toContainText('9 Stk')
  await buche(-2)                                                                                          // seit dem Öffnen des Fensters
  await d.getByLabel('Gezählter Bestand').fill('-3'); await knopf(d, 'Buchen').click(); await expect(p.getByText('kann nicht unter 0 liegen')).toBeVisible()
  await d.getByLabel('Gezählter Bestand').fill('6'); await knopf(d, 'Buchen').click(); await expect(p.getByRole('dialog')).toHaveCount(0); expect(await bestand()).toBe(6)

  // Zweimal gezählt, dazwischen verbaut: Es gilt die zweite Zählung gegen den Bestand von dann
  const [{ id: I }] = await s.sql("insert into inventur (bezeichnung) values ('E30 Zählung') returning id"); await gehe(p, '/inventur/' + I)
  const zaehle = async (n) => { await p.getByLabel('oder Artikel suchen').fill('Filter E30'); await p.locator('.search-select').getByText('Filter E30').first().click(); await p.getByLabel('Gezählte Menge').fill(n); await p.getByRole('button', { name: '✔ Speichern' }).click() }
  const zeile = async () => (await s.sql(`select soll::float8, ist::float8 from inventur_position where inventur_id = '${I}'`))[0]
  await zaehle('6'); await expect.poll(zeile).toEqual({ soll: 6, ist: 6 }); await buche(-2); await expect(p.getByLabel('oder Artikel suchen')).toBeVisible()
  await zaehle('4'); await expect(dialog(p)).toContainText('6 → 4 Stk'); await knopf(dialog(p), 'Ja, neu gezählt').click(); await expect.poll(zeile).toEqual({ soll: 4, ist: 4 }); await buche(2)

  // Ohne das Recht „Lager“: ansehen ja, buchen nein
  const g = await neuesGeraet(browser); await anmelden(g.p, ['ines.muster@test.example', 'Ines-Testwort-29']); await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await s.sql("update mitarbeiter_zugang set rechte = '{}' where email = 'ines.muster@test.example'"); await g.p.reload(); await expect(g.p.getByText('Heute zu tun')).toBeVisible()
  await gehe(g.p, '/lager'); await g.p.locator('tbody tr.klick', { hasText: 'Filter E30' }).getByRole('button', { name: 'Ansehen' }).click()
  await expect(dialog(g.p).locator('.stats')).toContainText('6 Stk'); await expect(dialog(g.p).getByText('Bestand anpassen')).toHaveCount(0)

  // Offene Anfrage: erst fragen. Storniert der Kollege in der Zwischenzeit, bleibt es dabei
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch, status) values ('${A}', '${wert.kunde}', 'E30 Service', 'in_arbeit')`)
  await s.sql(`insert into auftragsposition (auftrag_id, pos, bezeichnung, einzelpreis_netto) values ('${A}', 1, 'Service E30', 100)`)
  await s.sql(`insert into freigabe (auftrag_id, text, betrag_netto) values ('${A}', 'Bremsen E30', 200)`)
  const stand = async () => (await s.sql(`select status, (select count(*)::int from rechnung where auftrag_id = a.id) n from auftrag a where id = '${A}'`))[0]
  await gehe(p, '/auftraege/' + A); await knopf(p, 'Fertig & Rechnung erstellen').click(); await expect(dialog(p)).toContainText('noch nicht geantwortet: Bremsen E30')
  await dialog(p).getByRole('button', { name: 'Abbrechen' }).click(); expect(await stand()).toEqual({ status: 'in_arbeit', n: 0 })
  await knopf(p, 'Fertig & Rechnung erstellen').click(); await expect(dialog(p)).toContainText('Bremsen E30'); await s.sql(`update auftrag set status = 'storniert' where id = '${A}'`)
  await knopf(dialog(p), 'Trotzdem abrechnen').click(); await expect(p.getByText('inzwischen auf einem anderen Gerät geändert').first()).toBeVisible(); expect(await stand()).toEqual({ status: 'storniert', n: 0 })
  for (const x of [c, g]) await x.k.close()
})

test('E31 Veraltete Seite überschreibt nichts: km-Stand, Angebot, Termin, Mahnung', async ({ browser }) => {
  const nr = (n) => `00000000-0000-0000-0e31-0000000000a${n}`, A = nr(1), B = nr(2), C = nr(3), R = nr(4)
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell, km_stand) values ('${wert.kunde}', 'RO-EE 31', 'VW', 'Golf', 90000) returning id`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, angebot, termin) values ('${A}', '${wert.kunde}', '${F}', 'E31 alt', null, null), ('${B}', '${wert.kunde}', '${F}', 'E31 Angebot', 'offen', null),
    ('${C}', '${wert.kunde}', '${F}', 'E31 Termin', null, (current_date + time '12:00') at time zone 'Europe/Berlin')`)
  const eins = async (sql) => Object.values((await s.sql(sql))[0])[0], c = await neuesGeraet(browser), p = c.p, schneller = p.getByText('inzwischen auf einem anderen Gerät geändert').first()
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()

  // Alter Auftrag dreht den Tacho nicht zurück, ein Tippfehler lässt sich trotzdem beheben
  const km = async (n, frage) => { const feld = p.getByLabel('km-Stand', { exact: true }); await feld.fill(String(n)); await feld.blur(); if (frage) await knopf(p, 'Ja, stimmt').click(); await expect.poll(() => eins(`select km_stand from auftrag where id = '${A}'`)).toBe(n) }, tacho = () => eins(`select km_stand from fahrzeug where id = '${F}'`)
  await gehe(p, '/auftraege/' + A); await p.getByRole('button', { name: 'Alles', exact: true }).click()
  await km(80000, true); await p.waitForTimeout(400); expect(await tacho()).toBe(90000)
  await km(955000); await expect.poll(tacho).toBe(955000); await expect(p.getByLabel('km-Stand', { exact: true })).toHaveValue('955000'); await p.waitForTimeout(400); await km(95500); await expect.poll(tacho).toBe(95500)

  // Der Kunde hat zugesagt, während die Seite offen war: Die Zusage bleibt
  await gehe(p, '/auftraege/' + B); const knopfB = p.getByRole('button', { name: 'Schon verschickt' }); await expect(knopfB).toBeVisible(); await s.sql(`update auftrag set angebot = 'zugesagt' where id = '${B}'`)
  await knopfB.click(); await expect(schneller).toBeVisible(); expect(await eins(`select angebot from auftrag where id = '${B}'`)).toBe('zugesagt'); await expect(knopfB).toHaveCount(0)

  // Ein Kollege hat den Termin verlegt: Ziehen auf der alten Ansicht verlegt ihn nicht noch einmal
  await gehe(p, '/plan'); await p.getByRole('group', { name: 'Kalenderansicht' }).getByRole('button', { name: 'Woche', exact: true }).click(); const block = p.locator('.plan-block', { hasText: 'RO-EE 31' }).first(); await expect(block).toBeVisible(); await block.scrollIntoViewIfNeeded()
  await s.sql(`update auftrag set termin = termin + interval '1 day' where id = '${C}'`); const soll = String(await eins(`select termin::text from auftrag where id = '${C}'`)), r = await block.boundingBox()
  await expect(schneller).toHaveCount(0, { timeout: 15000 })
  await p.mouse.move(r.x + 20, r.y + 10); await p.mouse.down(); await p.mouse.move(r.x + 20, r.y + 90, { steps: 8 }); await p.mouse.up()
  await expect(schneller).toBeVisible(); expect(String(await eins(`select termin::text from auftrag where id = '${C}'`))).toBe(soll)

  // Inzwischen bezahlt: keine Mahnung mehr
  await s.db.exec(`set session_replication_role = replica; insert into rechnung (id, kunde_id, typ, status, rechnungsnr, rechnungsdatum, leistungsdatum, zahlungsziel, summe_netto, summe_ust, summe_brutto, kunde_snapshot)
    values ('${R}', '${wert.kunde}', 'rechnung', 'festgeschrieben', 'E31-1', current_date - 60, current_date - 60, current_date - 40, 100, 19, 119, '{"anzeigename":"E31 Kunde"}'); set session_replication_role = origin`)
  await gehe(p, '/mahnwesen'); await p.locator('tr', { hasText: 'E31-1' }).getByRole('button', { name: /erstellen/ }).click(); await expect(dialog(p)).toContainText('E31-1')
  await s.sql(`insert into zahlung (rechnung_id, betrag, art) values ('${R}', 119, 'bar')`)
  await dialog(p).getByRole('button', { name: /erstellen/ }).click(); await expect(p.getByText('inzwischen bezahlt').first()).toBeVisible(); expect(await eins(`select count(*)::int from mahnung where rechnung_id = '${R}'`)).toBe(0)
  await c.k.close()
})

test('E32 Netz reißt ab, nachdem gespeichert wurde: Der zweite Versuch legt nichts doppelt an', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p; await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  // Der Server speichert, aber die Antwort kommt nicht mehr an
  const verliere = async (tabelle) => { let n = 0; await p.route(`**/rest/v1/${tabelle}*`, async (r) => { if (r.request().method() !== 'POST' || n++) return r.fallback(); await r.fetch(); await r.abort() }) }
  const zahl = async (sql) => (await s.sql(`select count(*)::int n from ${sql}`))[0].n

  await verliere('kunde'); await gehe(p, '/kunden'); await knopf(p, '+ Neuer Kunde').click(); await dialog(p).getByLabel('Nachname').fill('Abriss')
  await knopf(dialog(p), 'Speichern').click(); await expect(p.locator('.toasts .toast').first()).toBeVisible(); expect(await zahl("kunde where nachname like 'Abriss%'")).toBe(1); await expect(dialog(p)).toBeVisible()
  await dialog(p).getByLabel('Nachname').fill('Abrisser'); await knopf(dialog(p), 'Speichern').click(); await expect(p.getByRole('dialog')).toHaveCount(0)
  expect(await s.sql("select nachname from kunde where nachname like 'Abriss%'")).toEqual([{ nachname: 'Abrisser' }])

  const [{ id: K }] = await s.sql("select id from kunde where nachname = 'Abrisser'")
  await verliere('auftrag'); await gehe(p, `/auftraege?neu=1&kunde=${K}`); await expect(dialog(p).getByLabel('Kunde *')).toHaveValue(/Abrisser/)
  await knopf(dialog(p), 'Auftrag anlegen').click(); await expect.poll(() => zahl(`auftrag where kunde_id = '${K}'`)).toBe(1); await expect(knopf(dialog(p), 'Auftrag anlegen')).toBeEnabled(); await p.waitForTimeout(1200)
  await knopf(dialog(p), 'Auftrag anlegen').click(); await expect(p).toHaveURL(/auftraege\/[0-9a-f-]{36}/); expect(await zahl(`auftrag where kunde_id = '${K}'`)).toBe(1)
  await c.k.close()
})

test('E33 Lieferschein auslesen: Netz reißt nach dem Speichern ab, jede Position steht genau einmal da', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, W = '00000000-0000-0000-0e33-0000000000a1'; await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await s.sql(`insert into wareneingang (id) values ('${W}')`)
  await p.route('**/functions/v1/lieferschein-lesen', (r) => r.fulfill({ json: { lieferschein_nr: 'LS-33', positionen: [{ herstellernr: 'E33-1', bezeichnung: 'Scheibe E33', menge: 2, einheit: 'Stk', ek_netto: 10 }, { herstellernr: 'E33-2', bezeichnung: 'Belag E33', menge: 1, einheit: 'Satz', ek_netto: 20 }] } }))
  let n = 0; await p.route('**/rest/v1/wareneingang_position*', async (r) => { if (r.request().method() !== 'POST' || n++) return r.fallback(); await r.fetch(); await r.abort() })
  await gehe(p, '/wareneingang/' + W); await p.locator('input[type="file"]').first().setInputFiles({ name: 'ls.png', mimeType: 'image/png', buffer: BILD })
  const d = dialog(p); for (const b of ['Scheibe E33', 'Belag E33']) await d.getByRole('checkbox', { name: b + ' übernehmen' }).check()
  const da = () => s.sql(`select a.bezeichnung, wp.menge::float8 menge from wareneingang_position wp join artikel a on a.id = wp.artikel_id where wareneingang_id = '${W}' order by 1`)
  await knopf(d, 'Übernehmen').click(); await expect.poll(async () => (await da()).length).toBe(2); await expect(p.locator('.toasts .toast').first()).toBeVisible()
  await d.locator('tr', { hasText: 'Scheibe E33' }).getByRole('textbox').first().fill('3'); await expect(knopf(d, 'Übernehmen')).toBeEnabled(); await p.waitForTimeout(1200)
  await knopf(d, 'Übernehmen').click(); await expect(p.getByRole('dialog')).toHaveCount(0)
  expect(await da()).toEqual([{ bezeichnung: 'Belag E33', menge: 1 }, { bezeichnung: 'Scheibe E33', menge: 3 }])
  await c.k.close()
})

test('E34 Testbericht: Festpreis vom Aktionstag, Halterwechsel, Ausland, belegter Platz, Zahlung in der Zukunft', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, K = '00000000-0000-0000-0e34-0000000000a1', T = '00000000-0000-0000-0e34-0000000000a2', AK = '00000000-0000-0000-0e34-0000000000a3', F = '00000000-0000-0000-0e34-0000000000a4'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const eins = async (sql) => Object.values((await s.sql(sql))[0])[0], neu = async (feld, wert, d) => d.getByLabel(feld, { exact: true }).fill(wert)
  await s.sql(`insert into kunde (id, vorname, nachname, mobil) values ('${K}', 'Erna', 'Halter34', '0171 3434343')`)
  await s.sql(`insert into fahrzeug (id, kunde_id, kennzeichen, marke, km_stand) values ('${F}', '${K}', 'RO-EH 34', 'VW', 85000)`)
  await s.sql(`insert into aktionstag (id, titel, datum, von, bis, leistung, festpreis_brutto) values ('${AK}', 'Aktion E34', current_date + 9, '08:00', '16:00', 'Ölwechsel E34', 79)`)
  await s.sql(`insert into termin_anfrage (id, start, dauer_min, aktionstag_id, leistung, name, telefon, kennzeichen) values ('${T}', (current_date + 9) + time '09:00', 30, '${AK}', 'Ölwechsel E34', 'Erna Halter34', '0171 3434343', 'RO-EH 34')`)
  await gehe(p, '/plan?r=anfragen'); await p.locator('.card, tr, li', { hasText: 'Erna Halter34' }).getByRole('button', { name: /übernehmen|annehmen/i }).first().click()
  await expect.poll(() => eins(`select count(*)::int from auftragsposition where id = '${T}'`)).toBe(1)
  expect(await eins(`select round(einzelpreis_netto * 1.19, 2)::float8 from auftragsposition where id = '${T}'`)).toBe(79)
  // Kunde aus Salzburg, dann dasselbe Kennzeichen: Halterwechsel
  await gehe(p, '/kunden'); await knopf(p, '+ Neuer Kunde').click(); let d = dialog(p)
  for (const [l, w] of [['Vorname', 'Sepp'], ['Nachname', 'Salzburg34'], ['PLZ', '5020'], ['Mobil', '0171 3434343']]) await neu(l, w, d)
  await knopf(d, 'Speichern').click(); await expect(p.locator('.toast.err')).toContainText('Land umstellen'); await d.getByLabel('Land').selectOption('AT')
  await knopf(d, 'Speichern').click(); await expect(p.getByText('Diesen Kunden gibt es vielleicht schon')).toBeVisible(); await expect(p.locator('.treffer-zeile')).toContainText('gleiche Telefonnummer')
  await knopf(p, 'Trotzdem neu anlegen').click(); await expect(p).toHaveURL(/kunden\/[0-9a-f-]{36}/); expect(await eins("select land || plz from kunde where nachname = 'Salzburg34'")).toBe('AT5020')
  await knopf(p, '+ Fahrzeug').click(); await dialog(p).getByLabel(/^Kennzeichen/).fill('ro eh34'); await knopf(dialog(p), 'Speichern').click()
  await expect(p.getByText('Dieses Auto gibt es schon')).toBeVisible(); await knopf(p, 'Halterwechsel').click(); await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => s.sql("select k.nachname, f.aktiv from fahrzeug f join kunde k on k.id = f.kunde_id where replace(replace(f.kennzeichen, '-', ''), ' ', '') = 'ROEH34' order by 1")).toEqual([{ nachname: 'Halter34', aktiv: false }, { nachname: 'Salzburg34', aktiv: true }])
  // Termin: vorbei, weniger Kilometer und belegter Platz werden einmal nachgefragt
  await s.sql(`update fahrzeug set aktiv = true where id = '${F}'`); const n = () => eins(`select count(*)::int from auftrag where kunde_id = '${K}'`), vorher = await n()
  const B = await eins(`select buehne_id::text from auftrag where kunde_id = '${K}' and aktionstag_id = '${AK}'`), tag = await eins("select to_char(current_date + 9, 'YYYY-MM-DD')")
  await gehe(p, `/auftraege?neu=1&kunde=${K}`); d = p.getByRole('dialog', { name: 'Neuer Auftrag' }); await expect(d.getByLabel('Kunde *')).toHaveValue(/Halter34/)
  await d.getByLabel('km-Stand').fill('80000'); await d.getByLabel('Platz').selectOption(B)
  const terminSetzen = async (wo, t) => { await wo.getByLabel('Termin', { exact: true }).fill(t.slice(0, 10)); await wo.getByLabel('Termin: Uhrzeit').selectOption(t.slice(11)) }
  await terminSetzen(d, `${tag}T09:15`); await knopf(d, 'Auftrag anlegen').click()
  await expect(p.getByText(/schon 85.000 km/)).toBeVisible(); await knopf(p, 'Ja, stimmt').click()
  await expect(p.getByText(/steht dann schon/)).toContainText('RO-EH 34'); await knopf(p, 'Ändern').click(); expect(await n()).toBe(vorher)
  await terminSetzen(d, '2020-01-02T09:00'); await knopf(d, 'Auftrag anlegen').click(); await knopf(p, 'Ja, stimmt').click()
  await expect(p.getByText('ist schon vorbei')).toBeVisible(); await knopf(p, 'Ja, stimmt').click(); await expect(p).toHaveURL(/auftraege\/[0-9a-f-]{36}/); expect(await n()).toBe(vorher + 1)
  // Zahlung mit Datum in der Zukunft
  const R = '00000000-0000-0000-0e34-0000000000b1'
  await s.db.exec(`set session_replication_role = replica; insert into rechnung (id, kunde_id, typ, status, rechnungsnr, rechnungsdatum, leistungsdatum, zahlungsziel, summe_netto, summe_ust, summe_brutto) values ('${R}', '${K}', 'rechnung', 'festgeschrieben', 'E34-1', current_date, current_date, current_date + 14, 100, 19, 119); set session_replication_role = origin`)
  await gehe(p, '/rechnungen/' + R); await knopf(p, /Zahlung erfassen/).first().click(); await dialog(p).getByLabel('Datum').fill('2030-01-01'); await knopf(dialog(p), 'Speichern').click()
  await expect(p.locator('.toast.err')).toContainText('in der Zukunft'); expect(await eins(`select count(*)::int from zahlung where rechnung_id = '${R}'`)).toBe(0)
  await c.k.close()
})

test('E35 Langsames Netz: zweite Preisänderung geht nicht verloren, alte Fehlermeldung verschwindet, Betrag mit Komma im Wareneingang', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, A = '00000000-0000-0000-0e35-0000000000a1', P = '00000000-0000-0000-0e35-0000000000a2', W = '00000000-0000-0000-0e35-0000000000a3'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch, status) values ('${A}', '${wert.kunde}', 'E35 Service', 'in_arbeit')`)
  await s.sql(`insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ('${P}', '${A}', 1, 'Teil E35', 1, 'Stk', 10, 19)`); await s.sql(`insert into wareneingang (id, rechnung_lieferant_nr) values ('${W}', 'E35-1')`)
  const preis = async () => (await s.sql(`select einzelpreis_netto::float8 p, menge::float8 m from auftragsposition where id = '${P}'`))[0]
  await gehe(p, '/auftraege/' + A); const f = p.getByLabel('Einzelpreis'), m = p.getByLabel('Menge', { exact: true }); await expect(f).toHaveValue('10,00')
  await p.route('**/rest/v1/auftragsposition*', async (r) => { if (r.request().method() === 'PATCH') await new Promise((ok) => setTimeout(ok, 1500)); return r.fallback() })
  await f.fill('20'); await f.blur(); await p.waitForTimeout(200); await f.fill('30'); await f.blur()
  await expect.poll(async () => (await preis()).p, { timeout: 15000 }).toBe(30); await expect(f).toHaveValue('30,00')
  // Beim Tippen kommen neue Daten an: Das Getippte bleibt stehen
  await f.fill('40'); await f.blur(); await f.fill('55'); await expect.poll(async () => (await preis()).p, { timeout: 15000 }).toBe(40); await p.waitForTimeout(1500); await expect(f).toHaveValue('55'); await f.blur()
  await expect.poll(async () => (await preis()).p, { timeout: 15000 }).toBe(55); await m.fill('2'); await m.blur(); await expect.poll(async () => (await preis()).m, { timeout: 15000 }).toBe(2)
  await expect(p.getByRole('dialog')).toHaveCount(0)
  // Fehler, dann erfolgreich: die rote Meldung ist weg
  await gehe(p, '/kunden'); await knopf(p, '+ Neuer Kunde').click(); await dialog(p).getByLabel('Nachname').fill('E35 Meldung'); await dialog(p).getByLabel('PLZ').fill('12'); await dialog(p).getByLabel('PLZ').blur(); await knopf(dialog(p), 'Speichern').click(); await expect(p.locator('.toast.err')).toBeVisible()
  await dialog(p).getByLabel('PLZ').fill('83022'); await dialog(p).getByLabel('PLZ').blur(); await p.waitForTimeout(700); await knopf(dialog(p), 'Speichern').click(); await expect(p.locator('.toast.ok')).toBeVisible(); await expect(p.locator('.toast.err')).toHaveCount(0)
  await gehe(p, '/wareneingang/' + W); const b = p.getByLabel('Rechnungsbetrag brutto'); await b.fill('1.234,50'); await b.blur()
  await expect.poll(async () => (await s.sql(`select beleg_brutto::float8 b from wareneingang where id = '${W}'`))[0].b).toBe(1234.5); await expect(b).toHaveValue('1234,50')
  await c.k.close()
})

test('E36 Check-in meldet vorhandene Kunden, das neue Auto kommt zu ihm; Teile-Ampel am Termin', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, K = '00000000-0000-0000-0e36-0000000000a1', A = '00000000-0000-0000-0e36-0000000000a2', T = '00000000-0000-0000-0e36-0000000000a3', P = '00000000-0000-0000-0e36-0000000000a4'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const eins = async (sql) => Object.values((await s.sql(sql))[0])[0]
  await s.sql(`insert into kunde (id, vorname, nachname, mobil) values ('${K}', 'Kurt', 'Doppel36', '0171 3636363')`)
  await gehe(p, '/checkin'); await p.getByLabel('Kennzeichen oder Name').fill('RO-ZW 36'); await knopf(p, '+ Neuer Kunde mit Fahrzeug').click()
  await p.getByLabel('Nachname').fill('Dopel'); await p.getByLabel('Handy').fill('+49 171 3636363'); await knopf(p, 'Weiter →').click()
  await expect(p.locator('.treffer-zeile')).toContainText('Doppel36'); await knopf(p, 'Zurück').last().click(); await expect(p.getByLabel('Nachname')).toHaveValue('Dopel')
  await knopf(p, 'Weiter →').click(); await knopf(p, 'Diesen nehmen').click(); await expect(p.getByText('Das Auto kommt zu')).toContainText('Doppel36'); await expect(p.getByLabel('Nachname')).toHaveCount(0)
  const weiter = () => knopf(p, 'Weiter →').click()
  await weiter(); await p.getByLabel(/^km-Stand/).fill('1000'); await weiter(); await weiter(); await p.getByLabel('Kundenwunsch').fill('E36 Service'); await weiter()
  const u = p.locator('canvas.unterschrift'); await u.scrollIntoViewIfNeeded(); const r = await u.boundingBox()
  await p.mouse.move(r.x + 30, r.y + 40); await p.mouse.down(); await p.mouse.move(r.x + 120, r.y + 80); await p.mouse.move(r.x + 180, r.y + 30); await p.mouse.up()
  await p.getByRole('checkbox').check(); await p.getByRole('button', { name: /Annehmen/ }).click(); await expect(p.getByRole('heading', { name: 'RO-ZW 36 angenommen' })).toBeVisible()
  expect(await eins("select count(*)::int from kunde where nachname ilike 'dop%36' or nachname = 'Dopel'")).toBe(1)
  expect(await s.sql(`select f.kennzeichen, a.kunde_id::text k from auftrag a join fahrzeug f on f.id = a.fahrzeug_id where f.kunde_id = '${K}'`)).toEqual([{ kennzeichen: 'RO-ZW 36', k: K }])
  // Ein Teil fehlt für den Termin heute: rot in Übersicht und Plan, nach dem Einbuchen grün
  await s.sql(`insert into artikel (id, artikelnr, bezeichnung, kategorie, vk_netto, bestandsgefuehrt) values ('${T}', 'E36-T', 'Filter E36', 'teil', 10, true)`)
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch, termin, dauer_min) values ('${A}', '${K}', 'E36 Filter', (current_date + time '12:00') at time zone 'Europe/Berlin', 60)`)
  await s.sql(`insert into auftragsposition (id, auftrag_id, pos, artikel_id, bezeichnung, menge, einzelpreis_netto) values ('${P}', '${A}', 1, '${T}', 'Filter E36', 1, 10)`)
  await gehe(p, '/'); await expect(p.getByRole('button', { name: /Teile fehlen für/ })).toBeVisible()
  await gehe(p, '/plan'); await p.getByRole('button', { name: 'Liste', exact: true }).click(); const zeile = p.locator('.agenda-zeile', { hasText: 'Doppel36' }); await expect(zeile.locator('.teile-punkt.rot')).toHaveText('Teile fehlen')
  await zeile.click(); await expect(dialog(p)).toContainText('Noch nicht bestellt: Filter E36'); await knopf(dialog(p), 'Abbrechen').click()
  await s.sql(`insert into lagerbewegung (artikel_id, art, menge) values ('${T}', 'korrektur', 5)`); await p.reload(); await expect(zeile.locator('.teile-punkt.gruen')).toHaveText('Teile da')
  await c.k.close()
})

test('E37 Schlüsselfach: belegt, freies Fach nehmen, Liste in der Halle', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, A = '00000000-0000-0000-0e37-0000000000a1', B = '00000000-0000-0000-0e37-0000000000a2'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const eins = async (sql) => Object.values((await s.sql(sql))[0])[0]; await s.db.exec('update auftrag set schluessel_fach = null where schluessel_fach is not null and status in (\'angenommen\', \'in_arbeit\', \'fertig\')')
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen) values ('${wert.kunde}', 'RO-SF 37') returning id`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, schluessel_fach) values ('${A}', '${wert.kunde}', '${F}', 'E37 eins', '7'), ('${B}', '${wert.kunde}', '${F}', 'E37 zwei', null)`)
  await gehe(p, '/auftraege/' + B); await p.getByRole('button', { name: 'Alles', exact: true }).click(); const f = p.getByLabel('Schlüsselfach'); await f.fill('Fach 7'); await f.blur()
  await expect(p.getByText('Dort liegt schon der Schlüssel von RO-SF 37')).toBeVisible(); await p.getByRole('button', { name: /^Fach \d+ nehmen$/ }).click()
  await expect.poll(() => eins(`select schluessel_fach from auftrag where id = '${B}'`)).toMatch(/^[1-6]$/); await expect(p.getByText('Dort liegt schon')).toHaveCount(0)
  await gehe(p, '/halle'); await p.locator('.schluesselbrett summary').click(); await expect(p.locator('.schluesselbrett li', { hasText: 'RO-SF 37' })).toHaveCount(2)
  await c.k.close()
})

test('E38 Endkontrolle: nichts vorausgewählt, Ergebnis mit Name, abbrechen ändert nichts, abschaltbar', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p, A = '00000000-0000-0000-0e38-0000000000a1', B = '00000000-0000-0000-0e38-0000000000a2'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  const [{ id: F }] = await s.sql(`insert into fahrzeug (kunde_id, kennzeichen) values ('${wert.kunde}', 'RO-EK 38') returning id`)
  await s.sql(`insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch, status) values ('${A}', '${wert.kunde}', '${F}', 'E38 eins', 'in_arbeit'), ('${B}', '${wert.kunde}', '${F}', 'E38 zwei', 'in_arbeit')`)
  const stand = async (id) => (await s.sql(`select status, endkontrolle from auftrag where id = '${id}'`))[0]
  await gehe(p, '/auftraege/' + A); await knopf(p, 'Weitere Aktionen').click(); await knopf(p, '✔ Fertig').click(); await expect(dialog(p)).toContainText('Probefahrt gemacht'); await expect(knopf(p, 'Noch 4 offen')).toBeDisabled()
  await dialog(p).getByRole('button', { name: 'Abbrechen' }).click(); expect(await stand(A)).toEqual({ status: 'in_arbeit', endkontrolle: null }); await p.waitForTimeout(700)
  await knopf(p, '✔ Fertig').click(); await dialog(p).getByRole('group', { name: 'Probefahrt gemacht' }).getByRole('button', { name: '✓ Geprüft' }).click(); await dialog(p).getByRole('button', { name: 'Alles Offene entfällt' }).click(); await knopf(p, 'Auto ist fertig').click()
  await expect.poll(async () => (await stand(A)).status).toBe('fertig'); const k = (await stand(A)).endkontrolle
  expect(k.von).toBe(CHEF[0]); expect(k.punkte.map((x) => x.stand)).toEqual(['entfaellt', 'ok', 'entfaellt', 'entfaellt'])
  await p.getByRole('button', { name: 'Alles', exact: true }).click(); await expect(p.locator('.endkontrolle')).toContainText('Probefahrt gemacht ✓')
  // Liste leeren: Dann fragt niemand mehr, auch nicht in der Halle
  await gehe(p, '/einstellungen?b=werkstatt'); const feld = p.getByLabel('Ein Punkt je Zeile'); await feld.fill(''); const karte = p.locator('.card', { has: feld }); await karte.getByRole('button', { name: 'Speichern' }).click(); await expect(p.getByText('Endkontrolle gespeichert')).toBeVisible()
  await gehe(p, '/halle/' + B); await knopf(p, '✔ Fertig').click(); await expect.poll(async () => (await stand(B)).status).toBe('fertig'); expect((await stand(B)).endkontrolle).toBe(null)
  await s.sql(`update firma set endkontrolle = array['Probefahrt gemacht']`)
  await c.k.close()
})

test('E39 An den Termin erinnern und Tagesabschluss', async ({ browser }) => {
  const c = await neuesGeraet(browser), g = await neuesGeraet(browser), p = c.p, A = '00000000-0000-0000-0e39-0000000000a1', K = '00000000-0000-0000-0e39-0000000000d1'
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  await s.sql(`insert into kunde (id, nachname, mobil) values ('${K}', 'Erinner E39', '0170 3939393')`)
  await s.sql(`insert into auftrag (id, kunde_id, kundenwunsch, termin) values ('${A}', '${K}', 'E39', (((now() at time zone 'Europe/Berlin')::date + 1) + time '08:15') at time zone 'Europe/Berlin')`)
  await gehe(p, '/tagesabschluss'); await expect(p.getByText('Erinner E39')).toBeVisible(); await expect(p.getByText('Rechnungen heute')).toBeVisible()
  await p.locator('.tag-liste button', { hasText: 'noch nicht an den Termin erinnert' }).click()
  const z = p.getByRole('group', { name: 'Erinner E39' }); await expect(z.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /wa\.me\/491703939393\?text=.*08%3A15/)
  await z.getByRole('link', { name: 'SMS' }).evaluate((e) => { e.removeAttribute('href'); e.click() }); await z.getByRole('button', { name: 'Ja, verschickt' }).click(); await expect(z).toContainText('per SMS erinnert')
  const [n] = await s.sql(`select typ, kanal, status, bezug = werkstatt_intern.termin_bezug('${A}', (select termin from auftrag where id = '${A}')) as gleich from kunde_nachricht where kunde_id = '${K}'`); expect(n).toEqual({ typ: 'termin', kanal: 'sms', status: 'gesendet', gleich: true })
  // Ohne das Recht „Rechnungen“ steht dort kein Geld
  const NEU = ['e39@test.example', 'Neununddreissig-Testwort-1'], neu = await s.kontoAnlegen(...NEU); await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('${neu}', '${NEU[0]}', 'mitarbeiter', '{}') on conflict (user_id) do update set rolle = 'mitarbeiter', rechte = '{}'`)
  await anmelden(g.p, NEU); await expect(g.p.locator('nav').first()).toBeVisible(); await gehe(g.p, '/tagesabschluss'); await expect(g.p.getByText('Vor Feierabend')).toBeVisible(); await expect(g.p.getByText('Rechnungen heute')).toHaveCount(0); await expect(g.p.getByText('Noch zu bekommen')).toHaveCount(0)
  await s.sql(`update auftrag set status = 'storniert' where id = '${A}'`)
  for (const x of [c, g]) await x.k.close()
})

test('E40 Team: Arbeitszeit, nicht da und Nachweise mit echten Rechten', async ({ browser }) => {
  const c = await neuesGeraet(browser), g = await neuesGeraet(browser), p = c.p, m = g.p, M1 = '00000000-0000-0000-0e40-0000000000a1', M2 = '00000000-0000-0000-0e40-0000000000a2'
  const NEU = ['e40@test.example', 'Vierzig-Testwort-1'], neu = await s.kontoAnlegen(...NEU)
  await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('${neu}', '${NEU[0]}', 'mitarbeiter', '{}') on conflict (user_id) do update set rolle = 'mitarbeiter', rechte = '{}'`)
  await s.db.exec(`insert into werkstatt_mitarbeiter (id, name, email) values ('${M1}', 'Vroni E40', '${NEU[0]}'), ('${M2}', 'Xaver E40', null); update firma set arbeitszeit_an = false`)
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible()
  // Chef: einschalten, Sollstunden, nachtragen, nicht da
  await gehe(p, '/team?r=zeit'); await knopf(p, 'Arbeitszeit einschalten').click(); await p.getByRole('button', { name: /^Xaver E40/ }).click(); await knopf(p, 'Sollstunden').click()
  for (const t of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) await dialog(p).getByLabel(t, { exact: true }).fill('7,5')
  await knopf(dialog(p), 'Speichern').click(); await expect(p.getByText(/52,5 Stunden pro Woche/)).toBeVisible()
  await gehe(p, '/team'); await knopf(p, '+ Eintragen').click(); await dialog(p).getByLabel('Mitarbeiter').selectOption({ label: 'Xaver E40' }); await knopf(dialog(p), 'Eintragen').click(); await expect(p.getByRole('button', { name: /^Stornieren: Xaver E40/ })).toBeVisible()
  // Mitarbeiter: stempelt, sieht nur sich, sieht „nicht da“ ohne ändern zu können
  await anmelden(m, NEU); await expect(m.locator('nav').first()).toBeVisible(); await gehe(m, '/stempeluhr'); await knopf(m, 'Kommen').click(); await expect(m.getByText(/Du bist da seit/)).toBeVisible()
  await knopf(m, 'Gehen').click(); await expect(m.getByText('Du bist gerade nicht eingetragen.')).toBeVisible()
  const z = await s.sql(`select count(*)::int as n, count(gehen)::int as g, min(erfasst_von) as von from arbeitszeit where mitarbeiter_id = '${M1}'`); expect(z[0]).toEqual({ n: 1, g: 1, von: NEU[0] })
  await gehe(m, '/team?r=zeit'); await expect(m.getByText('Dein Arbeitszeitkonto')).toBeVisible(); await expect(m.getByRole('button', { name: /^Vroni E40/ })).toBeVisible(); await expect(m.getByText('Xaver E40')).toHaveCount(0); await expect(knopf(m, '+ Zeit')).toHaveCount(0)
  await gehe(m, '/team'); await expect(m.getByText('Xaver E40')).toBeVisible(); await expect(m.getByRole('button', { name: /^Stornieren/ })).toHaveCount(0)
  await gehe(m, '/plan'); await expect(m.locator('.nicht-da')).toContainText('Xaver E40')
  // Unterweisung anlegen darf nur, wer Einstellungen darf; unterschreiben jeder für sich
  await gehe(p, '/nachweise?r=unterweisung'); await knopf(p, '+ Unterweisung').click(); await dialog(p).getByLabel('Thema').fill('Hebebühne E40'); await dialog(p).getByLabel('Unterwiesen durch').fill('Chef'); await dialog(p).getByLabel('Vroni E40').check(); await dialog(p).getByLabel('Xaver E40').check(); await knopf(dialog(p), 'Anlegen').click(); await expect(knopf(p, 'Xaver E40 unterschreibt')).toBeVisible()
  await gehe(m, '/nachweise?r=unterweisung'); await expect(knopf(m, 'Vroni E40 unterschreibt')).toBeVisible(); await expect(knopf(m, 'Xaver E40 unterschreibt')).toHaveCount(0); await expect(knopf(m, '+ Unterweisung')).toHaveCount(0)
  await knopf(m, 'Vroni E40 unterschreibt').click(); const f = dialog(m).locator('canvas'); await f.scrollIntoViewIfNeeded(); const b = await f.boundingBox(); await m.mouse.move(b.x + 40, b.y + 60); await m.mouse.down(); await m.mouse.move(b.x + 150, b.y + 90, { steps: 5 }); await m.mouse.up(); await knopf(dialog(m), 'Unterschrift speichern').click(); await expect(m.getByText('✓ Vroni E40')).toBeVisible()
  // Gerät mit Mangel ist gesperrt
  await gehe(p, '/nachweise'); await knopf(p, '+ Gerät').click(); await dialog(p).getByLabel('Gerät').fill('Bühne E40'); await dialog(p).getByLabel('Monate zwischen Prüfungen').fill('12'); await knopf(dialog(p), 'Speichern').click()
  await gehe(m, '/nachweise'); await expect(knopf(m, '+ Gerät')).toHaveCount(0); await knopf(m, 'Prüfung eintragen: Bühne E40').click(); await dialog(m).getByLabel('Ergebnis').selectOption('mangel'); await dialog(m).getByLabel('Geprüft von').fill('Vroni'); await dialog(m).getByLabel('Welcher Mangel?').fill('Seil'); await knopf(dialog(m), 'Eintragen').click(); await expect(m.getByText('gesperrt: Mangel')).toBeVisible()
  await knopf(m, 'Prüfung eintragen: Bühne E40').click(); await expect(dialog(m).getByText(/Freigeben kann es nur/)).toBeVisible(); await expect(dialog(m).getByRole('option', { name: 'In Ordnung' })).toHaveCount(0); await knopf(dialog(m), 'Abbrechen').click()
  // Lange ausgegeben und inzwischen ausgeblendet: Das Werkzeug bleibt als „bei …“ sichtbar
  await s.db.exec(`insert into geraet (id, name, ausleihbar, aktiv) values ('00000000-0000-0000-0e40-0000000000b1', 'Tester E40', true, true); insert into geraet_ausgabe (geraet_id, mitarbeiter_id, ausgegeben_am) values ('00000000-0000-0000-0e40-0000000000b1', '${M2}', now() - interval '2 years'); update geraet set aktiv = false where name = 'Tester E40'`)
  await gehe(p, '/nachweise?r=werkzeug'); await expect(p.getByText('bei Xaver E40')).toBeVisible(); await knopf(p, 'Zurück: Tester E40').click(); await knopf(dialog(p), 'Ja, alles in Ordnung').click(); await expect(p.getByText('bei Xaver E40')).toHaveCount(0)
  await s.db.exec(`update firma set arbeitszeit_an = false; update abwesenheit set storniert = true where mitarbeiter_id = '${M2}'; update geraet set aktiv = false where name = 'Bühne E40'; update werkstatt_mitarbeiter set aktiv = false where id in ('${M1}', '${M2}')`)
  for (const x of [c, g]) await x.k.close()
})

test('E41 Rechnungen landen von selbst im Ordner, genau wie das abgelegte Original', async ({ browser }) => {
  const c = await neuesGeraet(browser), p = c.p
  await p.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Ablage', { create: true }) })
  const datei = (pfad) => p.evaluate(async (x) => { try { const t = x.split('/'); let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('Ablage'); for (const o of t.slice(0, -1)) d = await d.getDirectoryHandle(o); const b = new Uint8Array(await crypto.subtle.digest('SHA-256', await (await (await d.getFileHandle(t.at(-1))).getFile()).arrayBuffer())); return [...b].map((y) => y.toString(16).padStart(2, '0')).join('') } catch { return null } }, pfad)
  await anmelden(p, CHEF); await expect(p.getByText('Heute zu tun')).toBeVisible(); await gehe(p, '/einstellungen?b=sicherung'); await p.getByRole('button', { name: 'Ordner wählen: Dieser Computer' }).click()
  await expect(p.getByText(/Ordner „Ablage“ · \d+ Rechnungen, zuletzt abgeglichen/)).toBeVisible({ timeout: 60000 })
  // Neue Rechnung: nach dem Festschreiben liegt sie ohne weiteren Klick im Ordner
  const K = (await s.sql("insert into kunde (typ, nachname, strasse, plz, ort, email) values ('privat', 'Ordner E41', 'Weg 1', '83022', 'Rosenheim', 'e41@example.org') returning id"))[0].id
  const [r] = await s.sql(`insert into rechnung (kunde_id, leistungsdatum) values ('${K}', current_date) returning id`); await s.sql("insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ($1, 1, 'Ordner', 1, 'Stk', 10, 19)", [r.id])
  await gehe(p, `/rechnungen/${r.id}`); await knopf(p, 'Festschreiben').click(); await dialog(p).getByRole('button', { name: /estschreiben$/ }).click(HALTEN); await expect(p.getByText('Rechnung festgeschrieben')).toBeVisible()
  const [n] = await s.sql('select rechnungsnr, rechnungsdatum::text as tag, pdf_sha256 from rechnung where id = $1', [r.id]), ort = `${n.tag.slice(0, 4)}/${n.tag.slice(0, 7)}/${n.rechnungsnr}`
  await expect.poll(() => datei(`${ort}.pdf`), { timeout: 30000 }).toBe(n.pdf_sha256)
  // Nach dem Neuladen kennt die App den Ordner noch
  await p.reload(); await gehe(p, '/einstellungen?b=sicherung'); await expect(p.getByText(/Ordner „Ablage“/)).toBeVisible()
  await c.k.close()
})

test('E42 Kundenportal: Der Link allein zeigt nichts, erst der Nachweis öffnet', async ({ browser }) => {
  const T1 = '00000000-0000-4000-8e42-0000000000f1', K = '00000000-0000-4000-8e42-0000000000a1'
  await s.sql(`insert into kunde (id, typ, nachname, strasse, plz, ort, portal_token) values ('${K}', 'privat', 'Portal E42', 'Seestr. 7 b', '83022', 'Rosenheim', '${T1}')`)
  await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell, fin) values ('${K}', 'RO-EP 42', 'VW', 'Golf', 'WVWZZZ1KZAW99E42K')`)
  const g = await neuesGeraet(browser, { viewport: { width: 360, height: 780 } }), p = g.p, antworten = []
  p.on('response', async (r) => { if (/rpc\/(portal|freigabe)/.test(r.url())) antworten.push(await r.text().catch(() => '')) })
  await p.goto(`/#/portal/${T1}`); await expect(p.getByRole('heading', { name: 'Ihr Kundenbereich' })).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}/tor.png`, fullPage: true })
  await p.getByLabel('Nachname oder Firma').fill('Portal E42'); await p.getByLabel('Postleitzahl').fill('83022'); await p.getByLabel('Hausnummer').fill('8'); await knopf(p, 'Weiter').click()
  await expect(p.getByRole('alert')).toContainText('Noch 4 Versuche'); await p.waitForTimeout(300); expect(antworten.join()).not.toMatch(/Portal E42|RO-EP|Seestr/)
  await p.getByLabel('Hausnummer').fill('7'); await knopf(p, 'Weiter').click(); await expect(p.getByRole('heading', { name: 'Hallo Portal E42' })).toBeVisible()
  // Neu laden: Sitzung bleibt. Abmelden: weg, auch auf dem Server
  await p.reload(); await expect(p.getByRole('heading', { name: 'Hallo Portal E42' })).toBeVisible(); expect(await p.evaluate(() => localStorage.getItem('werkstatt-portal'))).toBeNull()
  await knopf(p, 'Abmelden').click(); await expect(p.getByText('Sie sind abgemeldet.')).toBeVisible(); await expect.poll(async () => (await s.sql(`select count(*)::int n from werkstatt_intern.portal_sitzung where kunde_id = '${K}'`))[0].n).toBe(0)
  // Mit der Fahrgestellnummer, gemerkt; neuer Link beendet den Zugang von selbst
  await p.getByRole('button', { name: 'Umgezogen?' }).click(); await p.getByLabel('Letzte 4 Zeichen').fill('e42k'); await p.getByLabel(/30 Tage/).check(); await knopf(p, 'Weiter').click(); await expect(p.getByRole('heading', { name: 'Hallo Portal E42' })).toBeVisible()
  await s.sql(`update kunde set portal_token = gen_random_uuid() where id = '${K}'`); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await expect(p.getByRole('heading', { name: 'Link ungültig' })).toBeVisible(); await expect(p.getByText('Portal E42')).toHaveCount(0)
  expect(g.f).toEqual([]); await g.k.close()
})

test('E43 Datenschutz: neue Löschfristen, Nachweise nur für den Mitarbeiter selbst', async ({ browser }) => {
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await gehe(p, '/datenschutz?r=fristen')
  for (const t of ['Arbeitszeiten und Abwesenheiten', 'E-Mail-Anhänge im Posteingang', 'Erledigte Datenschutz-Vorgänge']) await expect(p.getByLabel(`Frist: ${t}`)).toBeVisible()
  await expect(p.getByLabel('Frist: Arbeitszeiten und Abwesenheiten').locator('option').first()).toHaveText('2 Jahre')
  await s.sql(`insert into werkstatt_mitarbeiter (id, name, email) values ('00000000-0000-4000-8e43-0000000000a1', 'Ida E43', 'ida43@test.example'), ('00000000-0000-4000-8e43-0000000000a2', 'Jan E43', null)`)
  await s.sql(`insert into mitarbeiter_nachweis (mitarbeiter_id, art, nummer) values ('00000000-0000-4000-8e43-0000000000a1', 'Klima-Sachkunde', 'IDA-43'), ('00000000-0000-4000-8e43-0000000000a2', 'Klima-Sachkunde', 'JAN-43')`)
  await gehe(p, '/nachweise'); await p.getByRole('tab', { name: 'Mitarbeiter' }).or(p.getByRole('button', { name: 'Mitarbeiter', exact: true })).first().click(); await expect(p.getByText('JAN-43')).toBeVisible(); await expect(p.getByText('IDA-43')).toBeVisible()
  expect(g.f).toEqual([]); await g.k.close()
  const IDA = ['ida43@test.example', 'Ida-Testwort-43'], konto = await s.kontoAnlegen(...IDA)
  await s.sql(`insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('${konto}', '${IDA[0]}', 'mitarbeiter', '{}') on conflict (user_id) do update set rolle = 'mitarbeiter', rechte = '{}'`)
  const h = await neuesGeraet(browser); await anmelden(h.p, IDA); await gehe(h.p, '/nachweise')
  await h.p.getByRole('tab', { name: 'Mitarbeiter' }).or(h.p.getByRole('button', { name: 'Mitarbeiter', exact: true })).first().click(); await expect(h.p.getByText('IDA-43')).toBeVisible(); await expect(h.p.getByText('JAN-43')).toHaveCount(0)
  await h.k.close()
})

test('E44 Datenschutz: Widerspruch hervorgehoben, Information für Mitarbeiter, Erinnerung an Löschfristen, falsche USt-IdNr.', async ({ browser }) => {
  const [alt] = await s.sql('select ust_id from firma where id = 1')
  await s.db.exec("begin; set local session_replication_role = replica; update firma set ust_id = 'DE9405027' where id = 1; insert into meldung (art, titel, erstellt_am) values ('test', 'Uralt E44', now() - interval '3 years'); commit")
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF)
  const spaeter = p.locator('.heute-karte').getByRole('button', { name: /^Wenn Zeit ist/ }), zeile = p.locator('.heute-karte').getByText(/über der Löschfrist/); await expect(p.locator('.heute-karte')).toContainText('Wenn Zeit ist'); if (await spaeter.count()) await spaeter.click(); await expect(zeile).toBeVisible(); await zeile.click()
  await expect(p.getByLabel('Frist: Hinweise in der App')).toBeVisible()
  await gehe(p, '/datenschutz?r=angaben')
  await expect(p.getByText('Die USt-IdNr. im Impressum stimmt nicht')).toBeVisible()
  const karte = p.locator('.card', { hasText: 'Information für Mitarbeiter' })
  await karte.getByText('Text ansehen').click(); await expect(karte).toContainText('Der Standort wird nicht erfasst.')
  if (process.env.BILD) await karte.screenshot({ path: `${process.env.BILD}/ma.png` })
  const [datei] = await Promise.all([p.waitForEvent('download'), knopf(karte, 'Als PDF').click()])
  expect(datei.suggestedFilename()).toBe('datenschutz-mitarbeiter.pdf'); if (process.env.BILD) await datei.saveAs(`${process.env.BILD}/ma.pdf`)
  await p.setViewportSize({ width: 360, height: 760 }); await gehe(p, '/datenschutz-hinweis')
  await expect(p.locator('.recht-wichtig')).toHaveCount(1); await expect(p.locator('.recht-wichtig')).toContainText('Gegen Werbung können Sie jederzeit Widerspruch einlegen')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}/hinweis.png`, fullPage: true })
  await g.k.close()
  await s.db.exec(`begin; set local session_replication_role = replica; update firma set ust_id = ${alt.ust_id ? `'${alt.ust_id}'` : 'null'} where id = 1; delete from meldung where titel = 'Uralt E44'; commit`)
})

test('E45 Arbeitszeitgesetz: zu lange, zu wenig Pause und zu wenig Ruhe stehen im Konto', async ({ browser }) => {
  const M = '00000000-0000-0000-0e45-0000000000a1', [{ an }] = await s.sql('select arbeitszeit_an an from firma where id = 1')
  await s.db.exec(`update firma set arbeitszeit_an = true where id = 1; insert into werkstatt_mitarbeiter (id, name) values ('${M}', 'Korbinian E45');
    insert into arbeitszeit (mitarbeiter_id, kommen, gehen, pause_min) select '${M}', (t + a) at time zone 'Europe/Berlin', (t + b) at time zone 'Europe/Berlin', p
      from (select (date_trunc('month', now() at time zone 'Europe/Berlin') - interval '1 month')::timestamp m) x, (values (9, interval '7 hours', interval '20 hours', 30), (10, interval '6 hours', interval '11 hours', 0), (14, interval '7 hours', interval '16 hours', 45)) v(d, a, b, p), lateral (select m + d * interval '1 day' t) y`)
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await gehe(p, '/team?r=zeit'); await p.getByRole('button', { name: /^Korbinian E45/ }).click(); await p.getByRole('button', { name: 'Voriger Monat' }).click()
  await expect(p.getByText('2 Tage passen nicht zum Arbeitszeitgesetz.')).toBeVisible()
  const tag = (d) => p.locator('.zeitkonto > li', { hasText: new RegExp(`, ${d}\\.\\d\\d\\.`) })
  await expect(tag(10)).toContainText('Mehr als 10 Stunden gearbeitet'); await expect(tag(10)).toContainText('Pause zu kurz, nötig sind 45 Minuten'); await expect(tag(11)).toContainText('Weniger als 11 Stunden Ruhe davor'); await expect(tag(15).locator('.fehlt')).toHaveCount(0)
  await p.setViewportSize({ width: 360, height: 800 }); expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  if (process.env.BILD) await p.locator('.zeitkonto').screenshot({ path: `${process.env.BILD}/arbzg.png` })
  expect(g.f).toEqual([]); await g.k.close()
  await s.sql(`update firma set arbeitszeit_an = ${an} where id = 1`)
})

test('E46 § 7 UWG: ohne Einwilligung weder WhatsApp noch Anruf, Texte mit Absender und Abmeldehinweis, Hinweis bei der Adresse', async ({ browser }) => {
  const neu = async (name, kz, firma) => {
    const [{ id }] = await s.sql(`insert into kunde (typ, nachname, firmenname, mobil) values ('${firma ? 'gewerbe' : 'privat'}', '${name}', ${firma ? `'${name}'` : 'null'}, '0170 4600${kz}') returning id`)
    await s.sql(`insert into fahrzeug (kunde_id, kennzeichen, marke, modell, naechste_hu) values ('${id}', 'TS-UW ${kz}', 'VW', 'Golf', current_date + 10)`); return id
  }
  const A = await neu('Mitja46', 461); await neu('Ohne46', 462); await neu('Fuhrpark46', 463, true)
  await s.sql(`insert into einwilligung (kunde_id, zweck, quelle) values ('${A}', 'werbung_telefon', 'Test')`)
  const g = await neuesGeraet(browser), p = g.p
  await anmelden(p, CHEF); await gehe(p, '/kundenbindung')
  const zeile = (n) => p.locator('.freigabe-zeile', { hasText: n }), wa = (n) => zeile(n).getByRole('link', { name: 'WhatsApp öffnen' }), ruf = (n) => zeile(n).getByRole('button', { name: 'angerufen' })
  await expect(wa('Mitja46')).toBeVisible(); await expect(ruf('Mitja46')).toBeVisible()
  const text = decodeURIComponent((await wa('Mitja46').getAttribute('href')).split('text=')[1])
  expect(text).toMatch(/Prüforganisation[\s\S]*„Abmelden“/); expect(text).not.toContain('—')
  await expect(zeile('Ohne46')).toContainText('Keine Einwilligung für Anruf und WhatsApp'); await expect(wa('Ohne46')).toHaveCount(0); await expect(ruf('Ohne46')).toHaveCount(0)
  await expect(zeile('Fuhrpark46')).toContainText('Keine Einwilligung für WhatsApp'); await expect(ruf('Fuhrpark46')).toBeVisible(); await expect(wa('Fuhrpark46')).toHaveCount(0)
  await p.setViewportSize({ width: 360, height: 800 }); expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  if (process.env.BILD) await zeile('Ohne46').screenshot({ path: `${process.env.BILD}/uwg.png` })
  expect(g.f).toEqual([]); await g.k.close()
})
