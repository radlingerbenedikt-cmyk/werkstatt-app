// Optik-Schicht: wirkt, stört nie die Bedienung und lässt sich abschalten. Unumkehrbares braucht Halten.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const html = (p) => p.locator('html')
async function start(page) { await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 }) }
const zu = (page, h) => page.evaluate((x) => { location.hash = x }, h)

test('Optik: Stufen, eigene Mischung und Firmenfarbe wirken und bleiben gespeichert', async ({ page }) => {
  await start(page)
  await expect(html(page)).toHaveAttribute('data-skin', 'nachtschicht')
  await expect(html(page)).toHaveAttribute('data-glas', '')
  await expect(html(page)).not.toHaveAttribute('data-verlauf')
  await zu(page, '#/einstellungen?b=geraet')
  await page.getByRole('button', { name: 'Voll', exact: true }).click()
  for (const a of ['data-bewegung', 'data-glas', 'data-verlauf', 'data-tiefe']) await expect(html(page)).toHaveAttribute(a, '')
  await page.getByRole('checkbox', { name: /Farbverlauf/ }).uncheck()
  await expect(page.getByRole('button', { name: 'Voll', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await page.getByText('Eigene Firmenfarbe').click()
  await page.getByLabel(/^Firmenfarbe/).fill('#ffee00')
  const akzent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())
  const gelb = await akzent()
  expect(gelb).not.toBe('#7a4fb5')
  await page.reload()
  await expect(html(page)).not.toHaveAttribute('data-verlauf')
  expect(await akzent()).toBe(gelb)
  // Zurück auf einen festen Skin: von der Firmenfarbe bleibt nichts übrig
  await page.getByText('Werkstatt-Orange').click({ timeout: 120000 })
  expect(await akzent()).toMatch(/^#(cc4c08|f2711c)$/)
  await page.getByRole('button', { name: 'Aus', exact: true }).click()
  for (const a of ['data-fx', 'data-bewegung', 'data-glas', 'data-verlauf', 'data-tiefe']) await expect(html(page)).not.toHaveAttribute(a)
})

test('Tag und Nacht: ein Klick während des Wechsels kommt an', async ({ page }) => {
  await start(page)
  await page.locator('.side').getByRole('button', { name: /^Büro/ }).scrollIntoViewIfNeeded()
  await page.locator('.side').getByRole('radio', { name: 'Dunkel' }).click()
  await page.waitForTimeout(500)
  const l = await page.locator('.side').getByRole('link', { name: 'Einstellungen' }).boundingBox()
  await page.mouse.click(l.x + 40, l.y + l.height / 2)
  await expect(page).toHaveURL(/einstellungen/, { timeout: 1200 })
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
})

test('Halten: kurz antippen löscht nichts, Halten löscht, auch mit der Tastatur', async ({ page }) => {
  await start(page)
  await zu(page, '#/auftraege')
  await page.getByRole('row', { name: /RO-MM 123/ }).first().click()
  const weg = page.getByRole('button', { name: '✕' })
  await expect(weg.first()).toBeVisible()
  const n = await weg.count()
  await weg.first().click()
  await expect(page.getByText('Gedrückt halten', { exact: true })).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(weg).toHaveCount(n)
  await weg.first().click({ delay: 950 })
  await expect(weg).toHaveCount(n - 1)
  await weg.first().focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await expect(weg).toHaveCount(n - 1)
  await page.keyboard.press('Enter', { delay: 950 })
  await expect(weg).toHaveCount(n - 2)
})

test('Glas: Hinter dem Fenster ist es verschwommen, alles bleibt lesbar', async ({ page }) => {
  await start(page)
  await zu(page, '#/einstellungen?b=geraet')
  await page.getByRole('button', { name: 'Voll', exact: true }).click()
  await zu(page, '#/auftraege')
  await page.getByRole('button', { name: /Neuer Auftrag/ }).first().click()
  await expect(page.locator('.modal')).toBeVisible()
  expect(await page.locator('.modal').evaluate((e) => getComputedStyle(e, '::before').backdropFilter)).toContain('blur')
  for (const t of ['light', 'dark']) {
    await page.evaluate((x) => { document.documentElement.dataset.theme = x }, t)
    await page.waitForTimeout(300)
    const { violations } = await new AxeBuilder({ page }).include('.modal').withRules(['color-contrast']).analyze()
    expect(violations.flatMap((v) => v.nodes.map((x) => x.html.slice(0, 120))), t).toEqual([])
  }
})

test('Halten zählt auch, wenn das Gerät gerade hängt', async ({ page }) => {
  await start(page)
  await zu(page, '#/auftraege')
  await page.getByRole('row', { name: /RO-MM 123/ }).first().click()
  const weg = page.getByRole('button', { name: '✕' })
  await expect(weg.first()).toBeVisible()
  const n = await weg.count()
  // Die App ist blockiert, während der Finger hält: Beim Loslassen ist die Uhr noch nicht abgelaufen, gehalten wurde trotzdem lang genug
  await weg.first().evaluate((b) => {
    const jetzt = performance.now()
    const stoss = (art, t) => { const e = new PointerEvent(art, { bubbles: true, button: 0, isPrimary: true, pointerId: 1 }); Object.defineProperty(e, 'timeStamp', { value: t }); b.dispatchEvent(e) }
    stoss('pointerdown', jetzt); stoss('pointerup', jetzt + 900)
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  })
  await expect(weg).toHaveCount(n - 1)
  await page.waitForTimeout(1000)
  await expect(weg).toHaveCount(n - 1)      // genau einmal
})

test('Altes Programm: beginnt dunkel, lässt sich einstellen, ohne Wahl gilt überall Nachtschicht', async ({ page }) => {
  await start(page)
  await zu(page, '#/einstellungen?b=geraet'); await page.getByText('Altes Programm', { exact: true }).click()
  await expect(html(page)).toHaveAttribute('data-skin', 'terminal')
  const wert = (n) => page.evaluate((x) => getComputedStyle(document.documentElement).getPropertyValue(x).trim(), n)
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(html(page)).toHaveAttribute('data-roehre', '')
  expect(await wert('--text')).toBe('#58ff92')
  // Papier bleibt schwarz auf weiß
  await page.emulateMedia({ media: 'print' })
  expect(await wert('--text')).toBe('#111')
  expect(await page.evaluate(() => getComputedStyle(document.body).textShadow)).toBe('none')
  await page.emulateMedia({ media: 'screen' })
  await zu(page, '#/einstellungen?b=geraet')
  await page.getByRole('button', { name: 'Bernstein' }).click()
  await page.getByRole('button', { name: 'Mehrfarbig' }).click()
  await page.getByRole('button', { name: 'Groß', exact: true }).click()
  await page.getByRole('checkbox', { name: /Bildröhre/ }).uncheck()
  const pruefen = async () => {
    for (const a of ['data-bunt', 'data-gross']) await expect(html(page)).toHaveAttribute(a, '')
    await expect(html(page)).not.toHaveAttribute('data-roehre')
    expect(await wert('--text')).toBe('#ffb640')
  }
  await pruefen()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Bernstein' })).toHaveAttribute('aria-pressed', 'true', { timeout: 120000 })
  await pruefen()
  // Tag und Nacht, beides lesbar, auch am Handy nichts zu breit
  for (const t of ['Hell', 'Dunkel']) {
    await page.locator('.card').getByRole('radio', { name: t, exact: true }).click()
    await page.waitForTimeout(500)
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
    expect(violations.flatMap((v) => v.nodes.map((x) => x.html.slice(0, 120))), t).toEqual([])
  }
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  // Anderes Design: nichts bleibt hängen
  await page.getByText('Klarlack').click()
  for (const a of ['data-bunt', 'data-gross', 'data-roehre']) await expect(html(page)).not.toHaveAttribute(a)
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--text'))).toBe('')
  // Ohne eigene Wahl: überall der Standard, für Kunden wie in der App
  await page.evaluate(() => { localStorage.removeItem('werkstatt-skin'); localStorage.removeItem('werkstatt-theme') }); await page.reload()
  await zu(page, '#/termin')
  await expect(html(page)).toHaveAttribute('data-skin', 'nachtschicht')
  await zu(page, '#/auftraege')
  await expect(html(page)).toHaveAttribute('data-skin', 'nachtschicht')
})
