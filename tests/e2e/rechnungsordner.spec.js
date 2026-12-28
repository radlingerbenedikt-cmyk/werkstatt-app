// Ausgangsrechnungen von selbst in zwei Ordner legen. Statt des Ordner-Dialogs dient der private Speicher des Browsers als Festplatte.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const gehe = (page, h) => page.evaluate((x) => { location.hash = x }, h)
const bild = (page, n) => (process.env.BILD ? page.screenshot({ path: `${process.env.BILD}/ro-${n}.png`, fullPage: true }) : null)
const dateien = (page, ordner) => page.evaluate(async (o) => {
  const l = {}, geh = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await geh(h, `${p}${n}/`); else { const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); l[p + n] = [b.length, new TextDecoder().decode(b.slice(0, 5))] } } }
  await geh(await (await navigator.storage.getDirectory()).getDirectoryHandle(o), ''); return l
}, ordner)

test('Rechnungen als PDF und E-Rechnung in Ordner und Google Drive', async ({ page }) => {
  test.setTimeout(420000)   // legt alle Beispielrechnungen dreimal ab
  const fehler = []; page.on('pageerror', (e) => fehler.push(e.message))
  await page.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(window.naechsterOrdner, { create: true }) })
  await page.setViewportSize({ width: 360, height: 780 }); await page.goto('/'); await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
  await gehe(page, '#/einstellungen?b=sicherung'); const karte = page.locator('.card').filter({ hasText: 'Ausgangsrechnungen automatisch ablegen' }), zeile = (n) => karte.locator('li').filter({ hasText: n })
  const waehle = async (ordner, n) => { await page.evaluate((o) => { window.naechsterOrdner = o }, ordner); await karte.getByRole('button', { name: `Ordner wählen: ${n}` }).click() }
  await waehle('Rechnungen', 'Dieser Computer'); await expect(zeile('Dieser Computer')).toContainText(/\d+ Rechnungen, zuletzt abgeglichen/, { timeout: 180000 }); await expect(karte.getByRole('status')).toHaveCount(0)
  await waehle('Rechnungen', 'Google Drive'); await expect(page.getByText(/Diesen Ordner nutzt schon/)).toBeVisible()
  await waehle('Drive', 'Google Drive'); await expect(zeile('Google Drive')).toContainText(/\d+ Rechnungen, zuletzt abgeglichen/, { timeout: 180000 }); await expect(karte.getByRole('status')).toHaveCount(0)
  const a = await dateien(page, 'Rechnungen'), namen = Object.keys(a), pdfs = namen.filter((n) => n.endsWith('.pdf'))
  expect(await dateien(page, 'Drive')).toEqual(a); expect(pdfs.length).toBeGreaterThan(3); expect(namen.some((n) => n.endsWith('_xrechnung.xml'))).toBe(true)
  for (const n of namen) { expect(n).toMatch(/^\d{4}\/\d{4}-\d{2}\/[^/]+\.(pdf|xml)$/); expect(a[n][1]).toBe(n.endsWith('.pdf') ? '%PDF-' : '<?xml') }
  await expect(zeile('Dieser Computer')).toContainText(`${pdfs.length} Rechnungen`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); await page.waitForTimeout(500); await bild(page, 'karte')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([])
  // Eine Datei gelöscht, eine von Hand verändert: Die eine kommt wieder, die andere wird gemeldet und bleibt
  await page.evaluate(async ([weg, anders]) => { const holen = async (p) => { const t = p.split('/'); let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('Rechnungen'); for (const x of t.slice(0, -1)) d = await d.getDirectoryHandle(x); return [d, t.at(-1)] }
    const [d1, n1] = await holen(weg); await d1.removeEntry(n1); const [d2, n2] = await holen(anders), w = await (await d2.getFileHandle(n2)).createWritable(); await w.write('verändert'); await w.close() }, pdfs)
  await karte.getByRole('button', { name: 'Alles prüfen' }).click(); await expect(zeile('Dieser Computer')).toContainText('Im Ordner verändert', { timeout: 180000 }); await expect(zeile('Google Drive')).not.toContainText('Im Ordner verändert')
  const b = await dateien(page, 'Rechnungen'); expect(b[pdfs[0]]).toEqual(a[pdfs[0]]); expect(b[pdfs[1]][0]).toBe(10)
  await karte.getByRole('button', { name: 'Nicht mehr ablegen: Google Drive' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Nicht mehr ablegen' }).click(); await expect(zeile('Google Drive').getByRole('button', { name: /^Ordner wählen/ })).toHaveText('Ordner wählen'); expect(Object.keys(await dateien(page, 'Drive')).length).toBe(namen.length)
  expect(fehler).toEqual([])
})
