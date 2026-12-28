/** Nur speichern, wenn in der Datenbank noch steht, was hier zu sehen war: sonst käme eine Änderung vom anderen Gerät still weg */
export const nurWenn = (frage, vorher) => Object.entries(vorher).reduce((f, [k, v]) => (v === null || v === undefined ? f.is(k, null) : f.eq(k, v)), frage)

/**
 * Soll dieser km-Stand ans Fahrzeug? Höher immer. Niedriger nur, wenn dort genau der Wert steht, der hier gerade
 * berichtigt wird: Ein alter Auftrag darf den Tacho nicht zurückdrehen, ein Tippfehler muss sich aber beheben lassen.
 */
export const kmUebernehmen = (amFahrzeug, km, berichtigt = null) => !!km && (!amFahrzeug || Number(km) >= Number(amFahrzeug) || (berichtigt !== null && Number(berichtigt) === Number(amFahrzeug)))
