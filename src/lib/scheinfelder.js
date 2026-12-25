/**
 * Zulassungsbescheinigung Teil I: alle Felder, angeordnet wie im aufgeklappten Schein (links, Mitte, rechts).
 * k = Schlüssel in der App; ohne eigenen Namen ist es der Code. Felder mit eigenem Namen stehen in „fahrzeug“, die übrigen in „fahrzeugschein“.
 * b = Breite (von 6), zahl = Zifferntastatur, form = so muss ein gelesener Wert aussehen.
 */
const F = (code, name, b = 3, x = {}) => ({ code, name, b, k: code, ...x })
const Z = (code, name, form, b = 3) => F(code, name, b, { zahl: true, form })
export const LINKS = [
  F('A', 'Kennzeichen', 6, { k: 'kennzeichen' }),
  F('C.1.1', 'Nachname', 6, { k: 'nachname', halter: true }), F('C.1.1', 'Firma', 6, { k: 'firmenname', halter: true }), F('C.1.2', 'Vorname', 6, { k: 'vorname', halter: true }),
  F('C.1.3', 'Straße', 6, { k: 'strasse', halter: true }), F('', 'PLZ', 2, { k: 'plz', halter: true, zahl: true }), F('', 'Ort', 4, { k: 'ort', halter: true }),
  F('HU', 'Nächste HU', 6, { k: 'naechste_hu', datum: 'monat', gross: true }),
  F('I', 'Datum dieser Zulassung', 6, { datum: 'tag' }),
]
export const MITTE = [
  F('B', 'Erstzulassung', 2, { k: 'erstzulassung', datum: 'tag' }), F('2.1', 'HSN', 2, { k: 'hsn', max: 4, zahl: true }), F('2.2', 'TSN', 2, { k: 'tsn', max: 3 }),
  F('2.2+', 'Variante, Version, Prüfziffer', 2, { max: 6 }), F('J', 'Fahrzeugklasse', 2, { form: /^[MNLOTRCS]\d?[A-Z]?\d?G?$/ }), F('4', 'Art des Aufbaus', 2, { form: /^[A-Z0-9]{2,4}$/ }),
  F('E', 'FIN', 5, { k: 'fin', max: 25 }), F('3', 'Prüfziffer', 1, { max: 1, form: /^[\dX]$/ }),
  F('D.1', 'Marke', 6, { k: 'marke' }), F('D.2', 'Typ, Variante, Version', 6, { zeilen: 3 }), F('D.3', 'Modell', 6, { k: 'modell' }), F('2', 'Hersteller', 6),
  F('5', 'Fahrzeugklasse und Aufbau', 6, { zeilen: 2 }), F('V.9', 'Schadstoffklasse', 6), F('14', 'Emissionsklasse', 6),
  F('P.3', 'Kraftstoff', 4, { k: 'kraftstoff' }), F('10', 'Code Kraftstoff', 2, { form: /^\d{4}$/ }), F('14.1', 'Code Emission', 3, { form: /^[A-Z0-9]{4}$/ }), Z('P.1', 'Hubraum (cm³)', /^\d{2,5}$/),
  F('22', 'Bemerkungen und Ausnahmen', 6, { zeilen: 4 }),
]
const last = /^\d{2,5}$/, reifen = /\d{2,3}[/-]?\d{0,2}\s?Z?R?\s?\d{2}/
export const RECHTS = [
  Z('L', 'Achsen', /^\d{1,2}$/), Z('9', 'Antriebsachsen', /^\d{1,2}$/), F('P.2/P.4', 'Leistung (kW) / Drehzahl', 3, { form: /^\d{1,4}\/\d{1,6}$/ }), Z('T', 'Höchstgeschw. (km/h)', /^\d{2,3}$/),
  Z('18', 'Länge (mm)', /^\d{3,5}(-\d{3,5})?$/, 2), Z('19', 'Breite (mm)', /^\d{3,4}(-\d{3,4})?$/, 2), Z('20', 'Höhe (mm)', /^\d{3,4}(-\d{3,4})?$/, 2),
  Z('G', 'Leermasse (kg)', /^\d{2,5}(-\d{2,5})?$/, 2), Z('12', 'Tankinhalt (m³)', /^\d+([.,]\d+)?$/, 2), Z('13', 'Stützlast (kg)', /^\d{1,4}$/, 2),
  F('Q', 'Leistungsgewicht (kW/kg)', 3, { form: /^\d+([.,]\d+)?$/ }), F('V.7', 'CO₂ (g/km)', 3, { form: /^\d{1,3}$/, zahl: true }),
  Z('F.1', 'Zul. Gesamtmasse, technisch (kg)', last), Z('F.2', 'Zul. Gesamtmasse, Zulassung (kg)', last),
  Z('7.1', 'Achslast 1, technisch', last, 2), Z('7.2', 'Achslast 2, technisch', last, 2), Z('7.3', 'Achslast 3, technisch', last, 2),
  Z('8.1', 'Achslast 1, Zulassung', last, 2), Z('8.2', 'Achslast 2, Zulassung', last, 2), Z('8.3', 'Achslast 3, Zulassung', last, 2),
  Z('U.1', 'Standgeräusch dB(A)', /^\d{2,3}$/, 2), Z('U.2', 'bei Drehzahl', /^\d{3,5}$/, 2), Z('U.3', 'Fahrgeräusch dB(A)', /^\d{2,3}$/, 2),
  Z('O.1', 'Anhängelast gebremst (kg)', last), Z('O.2', 'Anhängelast ungebremst (kg)', last), Z('S.1', 'Sitzplätze', /^\d{1,2}$/), Z('S.2', 'Stehplätze', /^\d{1,3}$/),
  F('15.1', 'Reifen Achse 1', 6, { form: reifen }), F('15.2', 'Reifen Achse 2', 6, { form: reifen }), F('15.3', 'Reifen Achse 3', 6, { form: reifen }),
  F('R', 'Farbe', 4, { form: /^[A-ZÄÖÜ/ -]{3,}$/ }), F('11', 'Code Farbe', 2, { form: /^\d{1,2}$/ }), F('K', 'EG-Typgenehmigung', 6, { form: /^[E*]\S{4,}$/ }), F('6', 'Datum zu K', 3, { datum: 'tag' }),
  F('17', 'Merkmal Betriebserlaubnis', 3, { form: /^[A-Z]$/ }), F('16', 'Nr. Fahrzeugbrief (Teil II)', 6, { form: /^[A-Z]{2}\s?\d{6}$/ }), F('21', 'Sonstige Vermerke', 6, { zeilen: 2 }),
]
export const ALLE = [...LINKS, ...MITTE, ...RECHTS]
/** Codes, die nur im Schein stehen */
export const NUR_SCHEIN = ALLE.filter((f) => f.k === f.code).map((f) => f.k)
/** Nur die zusätzlichen Angaben, leere weg */
export const scheinDaten = (werte) => Object.fromEntries(NUR_SCHEIN.map((k) => [k, String(werte?.[k] ?? '').trim().slice(0, 500)]).filter(([, v]) => v))
