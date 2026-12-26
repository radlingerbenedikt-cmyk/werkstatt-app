import { nachtProblem } from './sicherungsstand.js'
import { ruht } from './zugang.js'
import { RECHTE } from './rechte.js'

/**
 * Was die App selbst erkennen kann, für Chefs. zugang: rpc zugang_liste, sicherung: rpc sicherung_stand (null: nicht lesbar).
 * Nicht Lesbares gilt nie als erledigt.
 */
export function sicherheitsCheck(zugang, sicherung, jetzt = Date.now(), schutz = null) {
  const frei = (zugang?.konten || []).filter((k) => k.freigeschaltet)
  const chefs = frei.filter((k) => k.rolle === 'chef'), leute = frei.filter((k) => k.rolle !== 'chef')
  const ohne = (l) => l.filter((k) => k.zwei_faktor !== true).map((k) => k.email).join(', ')
  const alles = leute.filter((k) => Array.isArray(k.rechte) && RECHTE.every(([r]) => k.rechte.includes(r)))
  const alt = frei.filter((k) => ruht(k, jetzt))
  const nacht = sicherung?.nacht_am && !nachtProblem({ ...sicherung, soll_extern: false, extern_am: null, extern_seit: null }, jetzt)
  const aussen = sicherung?.soll_extern && sicherung.extern_am && jetzt - new Date(sicherung.extern_am) < 2 * 86400000
  const ich = frei.find((k) => k.ich)
  return [
    ...(schutz ? [
      { ok: !!schutz.inhaber, text: 'Inhaber-Konto ist geschützt', tun: 'Unten bei „Inhaber-Konto“ festlegen. Das sollte der Chef des Betriebs selbst tun.' },
      { ok: chefs.length > 1, text: 'Zweites Chef-Konto für den Notfall', tun: 'Fällst du aus, kommt sonst niemand an Zugänge und Notsperre. Eine Vertrauensperson zum Chef machen.' },
      ...(ich?.zwei_faktor ? [{ ok: schutz.codes > 0, text: 'Notfall-Codes sind ausgedruckt', tun: 'Ohne sie sperrt dich ein verlorenes Handy aus. Unten bei „Deine Notfall-Codes“ erstellen.' }] : []),
    ] : []),
    { ok: chefs.length > 0 && !ohne(chefs), text: 'Chef-Konten mit Zwei-Faktor geschützt', tun: `Fehlt bei: ${ohne(chefs) || 'nicht prüfbar'}. Jedes Chef-Konto richtet sie hier selbst ein.` },
    { ok: zugang?.zwei_faktor_pflicht === true, text: 'Zwei-Faktor ist Pflicht für alle', tun: 'Unten einschalten, sobald dein eigenes Konto sie hat.' },
    { ok: zugang?.vorpruefung_aktiv === true, text: 'Datenbank prüft jede Anfrage vorab', tun: 'Siehe Hinweis weiter unten.' },
    { ok: !!nacht, text: 'Nachtsicherung läuft', tun: 'Siehe Datensicherung: Sie fehlt oder ist älter als zwei Tage.' },
    { ok: !!aussen, text: 'Sicherung liegt auch außer Haus', tun: 'Einrichten nach README, Schritt 9. Sonst sind bei Verlust des Supabase-Kontos auch die Sicherungen weg.' },
    { ok: !alles.length && leute.every((k) => Array.isArray(k.rechte)), text: 'Mitarbeiter haben nur nötige Rechte', tun: alles.length ? `Darf alles: ${alles.map((k) => k.email).join(', ')}. Bitte unter „Rechte“ durchgehen.` : 'Einzelne Rechte gibt es ab Migration 096.' },
    { ok: !alt.length, text: 'Keine vergessenen Konten', tun: `Seit 90 Tagen ungenutzt: ${alt.map((k) => k.email).join(', ')}` },
  ]
}
/** Kann die App nicht sehen */
export const SELBST_PRUEFEN = [
  'Supabase, Netlify, GitHub und das E-Mail-Postfach haben ebenfalls Zwei-Faktor. Wer dort hineinkommt, umgeht die App.',
  'Handys und PCs sperren sich nach kurzer Zeit mit Code.',
  'Verträge zur Datenverarbeitung mit Supabase, Netlify und dem E-Mail-Anbieter sind geschlossen.',
  'Das Zurückspielen einer Sicherung wurde dieses Jahr geübt.',
]
