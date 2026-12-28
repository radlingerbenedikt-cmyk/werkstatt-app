import { round2 } from './steuer.js'
/**
 * Position zum Festpreis eines Aktionstags. Der Preis auf der Buchungsseite ist brutto: vier Nachkommastellen netto treffen ihn auf den Cent.
 * id = Kennung der Online-Anfrage, damit derselbe Termin den Preis nie zweimal bekommt.
 */
export function festpreisPosition(aktion, satz, id, auftragId) {
  const brutto = Number(aktion?.festpreis_brutto)
  if (!(brutto > 0)) return null
  const netto = Math.round((brutto / (1 + satz / 100)) * 1e4) / 1e4
  return { id, auftrag_id: auftragId, pos: 1, bezeichnung: aktion.leistung, menge: 1, einheit: 'pausch.', einzelpreis_netto: satz ? netto : round2(brutto), ust_satz: satz }
}
