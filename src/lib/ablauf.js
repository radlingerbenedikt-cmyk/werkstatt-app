// Der Weg eines Auftrags von der Annahme bis zur bezahlten Rechnung (reine Logik, testbar).
// `stand` = Nummer des laufenden Schritts (SCHRITTE.length = alles erledigt).
export const SCHRITTE = ['Annahme', 'Arbeit', 'Fertig', 'Rechnung', 'Bezahlt']

const wartetAufAngebot = (a) => a.angebot === 'offen' || a.angebot === 'verschickt'

/** Gruppen für die Auftragsliste: Was ist als Nächstes zu tun? */
export const GRUPPEN = { angebot: 'Angebot offen', annahme: 'Annahme offen', bereit: 'Wartet auf Arbeit', arbeit: 'In Arbeit', abrechnen: 'Abrechnen' }
export function gruppe(a) {
  if (a.status === 'fertig') return 'abrechnen'
  if (a.status === 'in_arbeit') return 'arbeit'
  if (a.status === 'angenommen' && wartetAufAngebot(a)) return 'angebot'
  if (a.status === 'angenommen') return a.unterschrieben_am ? 'bereit' : 'annahme'
  return null
}

/** Reihenfolge der Abschnitte in der Liste: zuerst, was Geld bringt oder gerade läuft */
export const ABSCHNITTE = ['abrechnen', 'arbeit', 'bereit', 'annahme', 'angebot']
/** Offene Aufträge nach nächstem Schritt, in jedem Abschnitt der früheste Termin zuerst, ohne Termin ans Ende. Leere Abschnitte fehlen */
export function abschnitte(auftraege) {
  const wann = (a) => (a.termin ? new Date(a.termin).getTime() : Infinity)
  return ABSCHNITTE.map((k) => ({ key: k, name: GRUPPEN[k], liste: auftraege.filter((a) => gruppe(a) === k).toSorted((a, b) => (wann(a) === wann(b) ? 0 : wann(a) - wann(b))) })).filter((g) => g.liste.length)
}

/** Die Rechnung, die gilt: Entwurf oder festgeschrieben, aber nicht storniert */
export function gueltigeRechnung(rechnungen = []) {
  const storniert = new Set(rechnungen.map((r) => r.storno_von_id).filter(Boolean))
  return rechnungen.filter((r) => r.typ === 'rechnung' && !storniert.has(r.id)).at(-1) || null
}

/**
 * Stand und nächster Schritt.
 * offen: offener Betrag der gültigen Rechnung, null = nicht bekannt (keine Berechtigung oder Störung)
 * → { stand, aktion, text } oder null bei storniertem Auftrag. aktion null = hier ist nichts mehr zu tun.
 */
export function ablauf({ auftrag: a, anzahlPositionen = 0, rechnungen = [], offen = null, darfRechnung = true }) {
  if (a.status === 'storniert') return null
  const r = gueltigeRechnung(rechnungen)
  if (r?.status === 'entwurf') return { stand: 3, aktion: 'entwurf', text: 'Rechnungsentwurf prüfen und festschreiben.' }
  if (r) {
    if (offen === null) return { stand: 4, aktion: 'rechnung', text: 'Die Rechnung ist geschrieben.' }
    return offen > 0 ? { stand: 4, aktion: 'rechnung', text: 'Rechnung ist geschrieben, die Zahlung fehlt noch.' } : { stand: 5, aktion: null, text: 'Bezahlt. Hier ist alles erledigt.' }
  }
  if (a.status === 'abgerechnet') return { stand: 4, aktion: null, text: 'Der Auftrag ist abgerechnet.' }
  if (a.status === 'angenommen' && wartetAufAngebot(a)) {
    if (a.angebot === 'verschickt') return { stand: 0, aktion: 'zusage', text: 'Das Angebot ist raus. Antwort des Kunden unten eintragen.' }
    return anzahlPositionen ? { stand: 0, aktion: 'angebot', text: 'Angebot prüfen und dem Kunden schicken.' } : { stand: 0, aktion: 'positionen', text: 'Der Kunde braucht zuerst ein Angebot: Arbeit und Teile eintragen.' }
  }
  if (a.status === 'angenommen') {
    return a.unterschrieben_am
      ? { stand: 1, aktion: 'beginnen', text: 'Das Auto ist angenommen. Die Arbeit kann beginnen.' }
      : { stand: 0, aktion: 'checkin', text: 'Auto annehmen: Zustand, Fotos und Unterschrift.' }
  }
  if (!anzahlPositionen) return { stand: 1, aktion: 'positionen', text: 'Arbeit und Teile eintragen. Daraus wird die Rechnung.' }
  if (a.status === 'in_arbeit') return { stand: 1, aktion: 'fertig', text: 'Wenn alles gemacht ist, den Auftrag fertig melden.' }
  if (darfRechnung) return { stand: 3, aktion: 'abrechnen', text: a.benachrichtigt_am ? 'Der Kunde weiß Bescheid. Jetzt die Rechnung erstellen.' : 'Kunde informieren und Rechnung erstellen.' }
  return a.benachrichtigt_am ? { stand: 3, aktion: null, text: 'Fertig, der Kunde weiß Bescheid. Die Rechnung macht das Büro.' } : { stand: 3, aktion: 'informieren', text: 'Fertig. Der Kunde weiß noch nicht Bescheid.' }
}
