// Wer darf angeschrieben werden? (§ 7 UWG) – reine Logik
/** Bewertungsanfragen sind Werbung (BGH VI ZR 225/17) und gehen nur mit Einwilligung raus. */
export const NUR_MIT_EINWILLIGUNG = ['bewertung']

/** { mail: Set, telefon: Set } aus den gültigen Einwilligungen */
export function einwilligungen(zeilen) {
  const s = (zweck) => new Set((zeilen || []).filter((e) => e.zweck === zweck && !e.widerrufen_am).map((e) => e.kunde_id))
  return { mail: s('werbung_email'), telefon: s('werbung_telefon') }
}

/**
 * Darf dieser Kunde angerufen oder per WhatsApp angeschrieben werden? Erinnerungen an HU, Reifen und Service bieten eine Leistung an
 * und gelten damit als Werbung: WhatsApp nur mit Einwilligung (§ 7 Abs. 2 Nr. 2 UWG), Anrufe bei Privatkunden ebenso (Nr. 1).
 * Betriebe dürfen angerufen werden, wenn ihr Interesse zu vermuten ist. Für die Bitte um eine Bewertung gilt das nicht.
 */
export function wegErlaubt(z, weg, telefon) {
  if (telefon?.has(z.kunde_id)) return true
  return weg === 'anruf' && !!z.firmenname && !NUR_MIT_EINWILLIGUNG.includes(z.typ)
}

/** Muss schon beim Erheben der Adresse gesagt werden (§ 7 Abs. 3 Nr. 4 UWG), sonst braucht jede Erinnerung eine Einwilligung */
export const WIDERSPRUCH_HINWEIS = 'Wir nutzen die E-Mail-Adresse auch, um an HU, Reifenwechsel und Service zu erinnern und ähnliche Leistungen anzubieten. Dem können Sie jederzeit widersprechen, zum Beispiel per E-Mail an uns. Dafür entstehen nur die Übermittlungskosten nach den Basistarifen.'

/** Teilt Empfänger einer Sammelmail: senden / ohne Einwilligung. `auchOhne` gilt nie für Bewertungen. */
export function empfaengerTeilen(typ, rows, mail, auchOhne = false) {
  const ohne = rows.filter((z) => !mail.has(z.kunde_id))
  const erweiterbar = !NUR_MIT_EINWILLIGUNG.includes(typ)
  return { senden: erweiterbar && auchOhne ? rows : rows.filter((z) => mail.has(z.kunde_id)), ohne, erweiterbar }
}
