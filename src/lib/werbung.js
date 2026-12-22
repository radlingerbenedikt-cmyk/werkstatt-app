// Wer darf angeschrieben werden? (§ 7 UWG) – reine Logik
/** Bewertungsanfragen sind Werbung (BGH VI ZR 225/17) und gehen nur mit Einwilligung raus. */
export const NUR_MIT_EINWILLIGUNG = ['bewertung']

/** { mail: Set, telefon: Set } aus den gültigen Einwilligungen */
export function einwilligungen(zeilen) {
  const s = (zweck) => new Set((zeilen || []).filter((e) => e.zweck === zweck && !e.widerrufen_am).map((e) => e.kunde_id))
  return { mail: s('werbung_email'), telefon: s('werbung_telefon') }
}

/** Teilt Empfänger einer Sammelmail: senden / ohne Einwilligung. `auchOhne` gilt nie für Bewertungen. */
export function empfaengerTeilen(typ, rows, mail, auchOhne = false) {
  const ohne = rows.filter((z) => !mail.has(z.kunde_id))
  const erweiterbar = !NUR_MIT_EINWILLIGUNG.includes(typ)
  return { senden: erweiterbar && auchOhne ? rows : rows.filter((z) => mail.has(z.kunde_id)), ohne, erweiterbar }
}
