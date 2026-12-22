/**
 * Rechtstexte für Impressum, Widerruf und Vertragsbestätigung – reine Logik, von App und Edge Function genutzt.
 * Widerrufsbelehrung und Formular folgen den amtlichen Mustern (Anlage 1 und 2 zu Art. 246a EGBGB, Stand Dezember 2026)
 * für Dienstleistungen. Vor dem Einschalten vom Betrieb rechtlich prüfen lassen.
 */
const zeit = (t) => new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'medium' }) + ' Uhr'
const eur = (n) => Number(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
export const ortZeile = (f) => [f?.plz, f?.ort].filter(Boolean).join(' ')
const kontakt = (f) => [f?.name, f?.strasse, ortZeile(f), f?.telefon && `Telefon: ${f.telefon}`, f?.email && `E-Mail: ${f.email}`].filter(Boolean)
const kapital = (f) => /\b(gmbh|ug|ag|kg|ohg)\b/i.test(f?.name || '')

export const seite = (f, pfad) => (f?.url ? `${f.url.replace(/[#/]+$/, '')}/#/${pfad}` : null)

/** Impressum als [[Überschrift, Text], …]; leere Angaben fehlen */
export function impressumAbschnitte(f = {}) {
  return [
    ['Anbieter', [f.name, f.inhaber && f.inhaber !== f.name && `Inhaber: ${f.inhaber}`, f.strasse, ortZeile(f)].filter(Boolean).join('\n')],
    ['Vertreten durch', f.geschaeftsfuehrer],
    ['Kontakt', [f.telefon && `Telefon: ${f.telefon}`, f.email && `E-Mail: ${f.email}`].filter(Boolean).join('\n')],
    ['Registereintrag', f.handelsregister],
    ['Umsatzsteuer-Identifikationsnummer', f.ust_id],
    ['Weitere Angaben', f.zusatz],
    ['Verbraucherstreitbeilegung', f.schlichtung === 'nein' ? 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'
      : f.schlichtung === 'ja' ? `Wir nehmen an Streitbeilegungsverfahren vor folgender Verbraucherschlichtungsstelle teil:\n${f.schlichtung_stelle || ''}` : null],
  ].filter(([, t]) => t && String(t).trim())
}

/** Was im Impressum noch fehlt (Hinweis für den Betrieb) */
export function impressumFehlt(f = {}) {
  return [
    [!f.name, 'Firmenname'], [!f.strasse || !f.plz || !f.ort, 'Anschrift'], [!f.email, 'E-Mail'], [!f.telefon, 'Telefon'],
    [kapital(f) && !/\b(kg|ohg)\b/i.test(f.name) && !f.geschaeftsfuehrer, 'Geschäftsführer'], [kapital(f) && !f.handelsregister, 'Handelsregister'],
    [!kapital(f) && !f.inhaber, 'Inhaber (Vor- und Nachname)'], [f.schlichtung === 'ja' && !f.schlichtung_stelle, 'Name und Anschrift der Schlichtungsstelle'],
  ].filter(([x]) => x).map(([, t]) => t)
}

export function belehrung(f = {}) {
  const link = seite(f, 'widerruf')
  return [
    ['Widerrufsrecht', [
      'Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.',
      'Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.',
      `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${kontakt(f).join(', ')}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.`,
      `Sie können Ihr Widerrufsrecht auch online unter ${link || '„Vertrag widerrufen“ auf dieser Seite'} ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.`,
      'Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.',
    ].join('\n\n')],
    ['Folgen des Widerrufs', [
      'Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.',
      'Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.',
    ].join('\n\n')],
    ['Muster-Widerrufsformular', [
      '(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)',
      `– An ${kontakt(f).join(', ')}:`,
      '– Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung:',
      '– Bestellt am:', '– Name des/der Verbraucher(s):', '– Anschrift des/der Verbraucher(s):',
      '– Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier):', '– Datum:', '(*) Unzutreffendes streichen.',
    ].join('\n')],
  ]
}
export const alsText = (teile) => teile.map(([t, x]) => `${t.toUpperCase()}\n\n${x}`).join('\n\n\n')

export const SOFORT_TEXT = 'Ich stimme ausdrücklich zu, dass Sie vor Ablauf der Widerrufsfrist mit der Arbeit beginnen. Mir ist bekannt, dass mein Widerrufsrecht erlischt, sobald Sie den Vertrag vollständig erfüllt haben.'

const fuss = (f) => ['', 'Mit freundlichen Grüßen', '', ...kontakt(f), f?.geschaeftsfuehrer && `Vertreten durch: ${f.geschaeftsfuehrer}`, f?.handelsregister].filter((x) => x || x === '').join('\n')

/** Eingangsbestätigung (§ 356a Abs. 4 BGB): Inhalt der Erklärung, Datum und Uhrzeit */
export function mailWiderruf(d) {
  const f = d.firma || {}
  return {
    betreff: `Eingangsbestätigung Ihres Widerrufs – ${f.name || ''}`.trim(),
    text: `Guten Tag,\n\nIhr Widerruf ist bei uns eingegangen.\n\nEingang: ${zeit(d.eingang_am)}\nName: ${d.name}\nWiderrufener Vertrag: ${d.vertrag}\nE-Mail für diese Bestätigung: ${d.an || d.email}\n\nWir melden uns bei Ihnen zum weiteren Ablauf.\n${fuss(f)}`,
  }
}

/** Vertragsbestätigung (§ 312f BGB) mit Widerrufsbelehrung */
export function mailAuftrag(d) {
  const f = d.firma || {}
  return {
    betreff: `Ihre Auftragsbestätigung ${d.auftragsnr || ''} – ${f.name || ''}`.trim(),
    text: [`Guten Tag,`, `vielen Dank für Ihre Freigabe. Wir bestätigen Ihnen den Auftrag:`,
      [`Arbeit: ${d.text}`, `Preis: ${eur(d.brutto)} inkl. ${Number(d.ust_satz)} % MwSt.`, d.auftragsnr && `Auftrag: ${d.auftragsnr}${d.kennzeichen ? ` (${d.kennzeichen})` : ''}`, `Erteilt am ${zeit(d.am)} von ${d.name}`].filter(Boolean).join('\n'),
      d.sofort_beginn ? `Sie haben erklärt: „${SOFORT_TEXT}“` : 'Sie haben keinen Beginn vor Ablauf der Widerrufsfrist verlangt. Wir beginnen deshalb erst danach, außer Sie teilen uns etwas anderes mit.',
      'Als Verbraucher haben Sie folgendes Widerrufsrecht:', alsText(belehrung(f))].join('\n\n') + '\n' + fuss(f),
  }
}

/**
 * Ablauf der Edge Function: Angaben genau einmal abholen, Mail bauen und senden, bei Fehler wieder freigeben.
 * Text und Empfänger kommen immer aus der Datenbank, nie vom Aufrufer.
 */
export async function bestaetigen(body, { holen, freigeben, senden }) {
  const art = body?.art
  const id = String(body?.id || '')
  if (!['widerruf', 'auftrag'].includes(art) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { status: 400, body: { error: 'Ungültige Anfrage' } }
  const d = await holen(art, id)
  if (!d) return { status: 200, body: { ok: false } }
  try {
    await senden({ an: d.an, antwortAn: d.firma?.email, ...(art === 'widerruf' ? mailWiderruf(d) : mailAuftrag(d)) })
  } catch (e) {
    await freigeben(art, id)
    console.error('Bestätigung nicht gesendet:', e?.message)
    return { status: 502, body: { error: 'Die Bestätigung konnte nicht gesendet werden.' } }
  }
  return { status: 200, body: { ok: true } }
}
