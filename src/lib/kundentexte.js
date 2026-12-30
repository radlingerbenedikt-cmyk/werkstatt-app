import { portalAktiv } from './kundenlink'
import { signatur } from '../MailVersand'

export const TYPEN = {
  hu: { label: 'HU fällig', icon: '🔍' },
  reifen_winter: { label: 'Wechsel auf Winterreifen', icon: '❄️' },
  reifen_sommer: { label: 'Wechsel auf Sommerreifen', icon: '☀️' },
  bremse: { label: 'Bremsflüssigkeit fällig', icon: '🛑' },
  inspektion: { label: 'Inspektion / lange nicht da', icon: '🔧' },
  bewertung: { label: 'Bewertung', icon: '⭐' },
  aktion: { label: 'Aktion', icon: '📣' },
}

/** Die Datenbank kennt „bremse“ nicht als eigenen Anlass: im Verlauf steht sie unter Inspektion, der Betreff sagt es genau */
export const verlaufTyp = (typ) => (typ === 'bremse' ? 'inspektion' : typ)

export const VORLAGEN = {
  hu: {
    betreff: 'HU fällig: {kennzeichen}',
    text: '{anrede}\n\nbei Ihrem {fahrzeug} ({kennzeichen}) steht {hu_monat} die Hauptuntersuchung an.\n\nGern kümmern wir uns darum: Sie bringen das Auto vorbei, wir prüfen vorab, beheben Mängel nach Absprache mit Ihnen und lassen die Hauptuntersuchung von einer anerkannten Prüforganisation durchführen.\n\nAntworten Sie einfach auf diese Mail oder rufen Sie an ({firma_telefon}), dann machen wir einen Termin.\n{oeffnungszeiten}\n{signatur}{portal}{abmelden}',
  },
  reifen_winter: {
    betreff: 'Zeit für Winterreifen – {kennzeichen}',
    text: '{anrede}\n\nIhre Winterreifen liegen bei uns bereit ({info}). Jetzt ist die richtige Zeit für den Wechsel – bevor der erste Frost kommt und alle gleichzeitig wollen.\n\nAntworten Sie kurz mit einem Wunschtermin oder rufen Sie an ({firma_telefon}). Die Sommerreifen lagern wir anschließend wieder für Sie ein.\n{oeffnungszeiten}\n{signatur}{portal}{abmelden}',
  },
  reifen_sommer: {
    betreff: 'Zeit für Sommerreifen – {kennzeichen}',
    text: '{anrede}\n\ndie Tage werden wärmer: Ihre Sommerreifen liegen bei uns bereit ({info}).\n\nAntworten Sie kurz mit einem Wunschtermin oder rufen Sie an ({firma_telefon}). Die Winterreifen lagern wir anschließend wieder für Sie ein.\n{oeffnungszeiten}\n{signatur}{portal}{abmelden}',
  },
  inspektion: {
    betreff: 'Ihr {fahrzeug}: Zeit für den Service?',
    text: '{anrede}\n\nIhr {fahrzeug} ({kennzeichen}) war vor gut einem Jahr zuletzt bei uns ({info}). Bei einem Service mit Ölwechsel und Sicherheitscheck fallen Verschleiß und Schäden früh auf.\n\nAntworten Sie einfach auf diese Mail oder rufen Sie an ({firma_telefon}).\n{oeffnungszeiten}\n{signatur}{portal}{abmelden}',
  },
  bremse: {
    betreff: 'Bremsflüssigkeit fällig: {kennzeichen}',
    text: '{anrede}\n\nbei Ihrem {fahrzeug} ({kennzeichen}) ist {hu_monat} der Wechsel der Bremsflüssigkeit fällig. Sie nimmt mit der Zeit Wasser auf, dann lässt die Bremse nach.\n\nAntworten Sie kurz mit einem Wunschtermin oder rufen Sie an ({firma_telefon}).\n{oeffnungszeiten}\n{signatur}{portal}{abmelden}',
  },
  bewertung: {
    betreff: 'Danke für Ihren Besuch bei {firma}',
    text: '{anrede}\n\nvielen Dank, dass Sie Ihr Fahrzeug{kennzeichen_klammer} zu uns gebracht haben.\n\nWaren Sie zufrieden? Dann würden wir uns sehr über eine kurze Bewertung freuen – das dauert eine Minute und hilft uns als kleiner Betrieb enorm:\n{bewertung_link}\n\nUnd wenn etwas nicht gepasst hat, sagen Sie es uns bitte direkt – wir kümmern uns darum.\n\n{signatur}{abmelden}',
  },
  aktion: {
    betreff: 'Aktion bei {firma}',
    text: '{anrede}\n\n…\n\n{signatur}{abmelden}',
  },
}

export function anrede(k) {
  if (!k.firmenname && k.nachname && /^herr$/i.test(k.anrede || '')) return `Hallo Herr ${k.nachname},`
  if (!k.firmenname && k.nachname && /^frau$/i.test(k.anrede || '')) return `Hallo Frau ${k.nachname},`
  const n = [k.vorname, k.nachname].filter(Boolean).join(' ')
  return n ? `Hallo ${n},` : 'Guten Tag,'
}

export const portalLink = (token) => `${window.location.origin}${window.location.pathname}#/portal/${token}`

/** Platzhalter {…} mit den Daten einer Zeile füllen */
export function fuellen(vorlage, z, firma) {
  const hu = z.datum ? new Date(z.datum + 'T00:00:00') : null
  const werte = {
    anrede: anrede(z),
    kunde: z.kunde || '',
    kennzeichen: z.kennzeichen || '',
    kennzeichen_klammer: z.kennzeichen ? ` (${z.kennzeichen})` : '',
    fahrzeug: z.fahrzeug || 'Fahrzeug',
    info: z.info || '',
    hu_monat: hu ? (hu < new Date() ? `seit ${hu.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}` : `im ${hu.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}`) : 'bald',
    firma: firma?.name || '',
    firma_telefon: firma?.telefon || '',
    oeffnungszeiten: firma?.oeffnungszeiten ? `Unsere Öffnungszeiten: ${firma.oeffnungszeiten}\n` : '',
    bewertung_link: firma?.bewertung_link || '(Bewertungslink in den Einstellungen eintragen)',
    signatur: signatur(firma),
    portal: portalAktiv(z, 30) ? `\n\nIhre Fahrzeuge, Termine und Rechnungen online: ${portalLink(z.portal_token)}` : '',
    abmelden: '\n\n—\nSie möchten keine Erinnerungen mehr von uns? Antworten Sie kurz mit „Abmelden“.',
  }
  return vorlage.replace(/\{(\w+)\}/g, (m, k) => (k in werte ? werte[k] : m)).replace(/\n{3,}/g, '\n\n')
}

export { waNr } from './kontakt'
/** Ohne lange Signatur, aber immer mit Absender und Abmeldehinweis: Beides verlangt § 7 UWG in jeder Nachricht */
export const kurzFuerWhatsApp = (text, firma) => {
  const [inhalt, ende] = text.split('\n—\n')
  return [inhalt.replace(/\n{2,}Mit freundlichen Grüßen[\s\S]*$/, '').trim(), firma?.name, ende?.trim()].filter(Boolean).join('\n\n')
}
