// Automatische Prüfung nach WCAG 2.1 AA (axe): Kontrast, Beschriftungen, Tastatur. Hell und dunkel, alle Hauptseiten.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const SEITEN = ['/', '/kunden', '/artikel', '/lager', '/lieferanten', '/wareneingang', '/teile-zuordnen', '/leihwagen', '/dokumente', '/auftraege', '/rechnungen', '/bank', '/reifenhotel', '/kooperation', '/hu', '/mobil', '/halle', '/leitstand', '/chat', '/mahnwesen', '/nachkalkulation',
  '/plan', '/plan?r=erinnern', '/tagesabschluss', '/team', '/team?r=zeit', '/nachweise', '/nachweise?r=werkzeug', '/nachweise?r=unterweisung', '/nachweise?r=mitarbeiter', '/nachweise?r=entsorgung', '/bestellungen', '/retouren', '/kundenbindung', '/pakete', '/scannen', '/inventur', '/posteingang', '/checkin', '/steuerberater', '/datenuebernahme', '/einstellungen', '/neues', '/tickets', '/stempeluhr', '/datenschutz', '/termin', '/datenschutz-hinweis', '/impressum', '/widerruf', '/gibt-es-nicht']

for (const thema of ['hell', 'dunkel']) {
  test(`Barrierefreiheit ${thema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('werkstatt-theme', t), thema)
    await page.goto('/')
    await expect(page.getByText('Heute zu tun')).toBeVisible({ timeout: 120000 })
    const funde = {}
    for (const s of SEITEN) {
      await page.evaluate((h) => { location.hash = h }, '#' + s)
      await expect(page.locator('.laden')).toHaveCount(0)
      await page.waitForTimeout(250)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      for (const v of violations) for (const n of v.nodes) funde[`${v.id} ${n.html.slice(0, 110)} ${v.id === 'color-contrast' ? n.any[0]?.message.slice(30, 130) : ''}`] ||= s
    }
    expect(Object.entries(funde).map(([k, s]) => `${s}: ${k}`)).toEqual([])
    // Tabellenzeilen gehen auch mit der Tastatur auf
    if (thema === 'hell') {
      await page.evaluate(() => { location.hash = '#/kunden' })
      await page.locator('tbody tr.klick').first().focus()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/#\/kunden\/[0-9a-f-]{36}/)
    }
  })
}
