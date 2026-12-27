// Alle Skins, hell und dunkel: Schrift lesbar (WCAG AA), am Handy ragt nichts über den Rand, die Auswahl bleibt gespeichert.
// SKINS_ALLE=1 prüft alle Hauptseiten statt der Auswahl.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { SKINS } from '../../src/lib/skins.js'

const SEITEN = process.env.SKINS_ALLE
  ? ['/', '/kunden', '/artikel', '/lager', '/lieferanten', '/wareneingang', '/teile-zuordnen', '/leihwagen', '/dokumente', '/auftraege', '/rechnungen', '/bank', '/reifenhotel', '/kooperation', '/hu', '/mobil', '/halle', '/leitstand', '/chat', '/mahnwesen', '/nachkalkulation', '/plan', '/bestellungen', '/retouren', '/kundenbindung', '/pakete', '/inventur', '/posteingang', '/checkin', '/steuerberater', '/datenuebernahme', '/einstellungen', '/neues', '/tickets', '/datenschutz', '/termin']
  : ['/', '/stempeluhr', '/scannen', '/auftraege', '/plan', '/halle', '/tickets', '/einstellungen']
const FASSUNGEN = SKINS.filter((s) => s.key !== 'orange').flatMap((s) => (s.nurDunkel ? ['dark'] : ['light', 'dark']).map((t) => [s.key, t]))

// Die untere Leiste ist durchscheinend, das beurteilt axe nicht. Gerechnet wird mit dem ungünstigsten Untergrund: Schwarz und Weiß dahinter
function schwaechsteLeistenschrift() {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const farbe = (...l) => { for (const f of l) { c.fillStyle = f; c.fillRect(0, 0, 1, 1) } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  const hell = (f) => { const [r, g, b] = f.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const werte = []
  for (const e of document.querySelectorAll('.mobil-leiste :is(a, button)')) {
    for (const grund of ['var(--bg)', 'var(--surface)', 'var(--text)']) {
      const probe = document.body.appendChild(document.createElement('i')); probe.style.color = grund
      const hinten = getComputedStyle(probe).color; probe.remove()
      const flaeche = farbe(hinten, getComputedStyle(e.closest('.mobil-leiste')).backgroundColor, getComputedStyle(e).backgroundColor), schrift = getComputedStyle(e).color
      const [a, b] = [hell(farbe(schrift)), hell(flaeche)]
      werte.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))
    }
  }
  return werte.length ? Math.min(...werte) : 0   // keine Leiste gefunden zählt als Fehler
}

for (const teil of [0, 1]) {
  test(`Skins lesbar, Teil ${teil + 1}`, async ({ page }) => {
    test.setTimeout(process.env.SKINS_ALLE ? 900000 : 300000)
    // Fester Skin beim Start: Beim Standard stehen Farben direkt am <html> und würden alle anderen Skins überdecken
    await page.addInitScript(() => localStorage.setItem('werkstatt-skin', 'orange'))
    await page.goto('/')
    await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
    // Breite Schrift wie auf manchen Android-Handys: Was damit passt, passt überall
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important } :root:not([data-skin=terminal]) { font-family: Verdana, "DejaVu Sans", sans-serif !important }' })
    const funde = {}
    for (const s of SEITEN.filter((_, i) => i % 2 === teil)) {
      await page.evaluate((h) => { location.hash = h }, '#' + s)
      await expect(page.locator('.laden')).toHaveCount(0)
      await page.evaluate(() => document.querySelectorAll('.bereich-knopf[aria-expanded=false]').forEach((b) => b.click()))   // auch Zugeklapptes prüfen
      await page.waitForTimeout(250)
      for (const [skin, thema] of FASSUNGEN) {
        await page.evaluate(([k, t]) => { document.documentElement.dataset.skin = k; document.documentElement.dataset.theme = t }, [skin, thema])
        const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
        for (const v of violations) for (const n of v.nodes) funde[`${skin} ${thema}: ${n.html.slice(0, 100)} ${n.any[0]?.message.slice(30, 130)}`] ||= s
        await page.setViewportSize({ width: 360, height: 780 })
        const klein = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
        for (const v of klein.violations) for (const n of v.nodes) funde[`${skin} ${thema}, Handy: ${n.html.slice(0, 100)} ${n.any[0]?.message.slice(30, 130)}`] ||= s
        const leiste = await page.evaluate(schwaechsteLeistenschrift)
        if (leiste < 4.5) funde[`${skin} ${thema}: untere Leiste nur ${leiste.toFixed(2)}`] ||= s
        const breit = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        if (breit > 0) funde[`${skin} ${thema}: ${breit} px zu breit am Handy`] ||= s
        await page.setViewportSize({ width: 1280, height: 800 })
      }
    }
    expect(Object.entries(funde).map(([k, s]) => `${s}: ${k}`)).toEqual([])
  })
}

test('Skin wählen: wirkt sofort und bleibt nach dem Neuladen', async ({ page }) => {
  await page.goto('/#/einstellungen?b=geraet')
  const html = page.locator('html')
  await page.getByText('Rennsportgrün').click({ timeout: 120000 })
  await expect(html).toHaveAttribute('data-skin', 'rennsport')
  await page.reload()
  await expect(html).toHaveAttribute('data-skin', 'rennsport')
  await expect(page.getByRole('radio', { name: /Rennsportgrün/ })).toBeChecked({ timeout: 120000 })
  // Immer dunkler Skin: Der Hell-Dunkel-Schalter hätte keine Wirkung und verschwindet
  await page.getByText('Carbon Rot').click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.card').getByRole('radio', { name: 'Hell', exact: true })).toHaveCount(0)
  await page.getByText('Werkstatt-Orange').click()
  await expect(html).not.toHaveAttribute('data-skin')
})
