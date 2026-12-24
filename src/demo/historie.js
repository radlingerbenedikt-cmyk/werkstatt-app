/**
 * DEMO: Erzeugt 1 Jahr realistischen Betrieb eines 1-Mann-Kfz-Betriebs in Prien am Chiemsee.
 * Deterministisch (immer dieselben Daten). Läuft nur in der Demo-Datenbank im Browser.
 *
 * Trick für die Historie: Die Datenbank nimmt Datum/Uhrzeit für Rechnungsnummer, Rechnungsdatum
 * und Buchungen immer von „heute“ (GoBD). Für die Erzeugung werden diese Funktionen kurz durch
 * Kopien ersetzt, die eine Demo-Uhr lesen – danach wird alles im Original wiederhergestellt.
 * Die Hash-Kette entsteht dadurch ganz normal und lückenlos in zeitlicher Reihenfolge.
 */

/* ---------------- Zufall (reproduzierbar) ---------------- */
let s = 4711
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const zw = (a, b) => a + rnd() * (b - a)
const ganz = (a, b) => Math.floor(zw(a, b + 1))
const wahl = (l) => l[Math.floor(rnd() * l.length)]
const gewichtet = (l) => { const sum = l.reduce((x, e) => x + e.w, 0); let r = rnd() * sum; for (const e of l) { r -= e.w; if (r <= 0) return e } return l[l.length - 1] }
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.floor(rnd() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16) })
const r2 = (x) => Math.round(x * 100) / 100

/* ---------------- Datum ---------------- */
const tag = 86400000
const D = (iso) => new Date(iso + 'T12:00:00Z')
const iso = (d) => d.toISOString().slice(0, 10)
const plus = (d, n) => new Date(d.getTime() + n * tag)
function ostern(j) { const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451); const mo = Math.floor((h + l - 7 * m + 114) / 31), t = ((h + l - 7 * m + 114) % 31) + 1; return D(`${j}-${String(mo).padStart(2, '0')}-${String(t).padStart(2, '0')}`) }
const feiertage = new Set()
for (let j = 2021; j <= 2027; j++) {
  ;['01-01', '01-06', '05-01', '08-15', '10-03', '11-01', '12-24', '12-25', '12-26', '12-31'].forEach((t) => feiertage.add(`${j}-${t}`))
  const o = ostern(j)
  ;[-2, 1, 39, 50, 60].forEach((n) => feiertage.add(iso(plus(o, n))))
  for (let n = 0; n < 12; n++) feiertage.add(iso(plus(D(`${j}-08-08`), n)))        // Betriebsurlaub
  for (let n = 0; n < 7; n++) feiertage.add(iso(plus(D(`${j}-12-27`), n)))         // zwischen den Jahren zu
}
const offen = (d) => { const w = d.getUTCDay(); return w !== 0 && w !== 6 && !feiertage.has(iso(d)) }
const naechsterOffen = (d) => { let x = d; while (!offen(x)) x = plus(x, 1); return x }
const jahr = (d) => d.getUTCFullYear()
const monat = (d) => d.getUTCMonth() + 1

/* ---------------- Preise ---------------- */
const INFL = { 2022: 0.84, 2023: 0.9, 2024: 0.94, 2025: 0.97, 2026: 1, 2027: 1.03, 2028: 1.06 }    // EK-Niveau relativ zu 2026
const STUNDE = { 2022: 72, 2023: 76, 2024: 80, 2025: 85, 2026: 89, 2027: 92, 2028: 95 }
const FEST = { 'AW-RAEDER': [20, 22, 23, 24, 25], 'AW-MONTAGE': [12, 13, 14, 14, 15], 'AW-EINLAG': [20, 22, 24, 25, 25], 'AW-VERMESS': [79, 79, 85, 89, 89], 'AW-KLIMA': [79, 85, 89, 95, 99], 'GEB-ALTOEL': [3.5, 4, 4, 4.5, 4.5], 'GEB-ALTREIFEN': [2.5, 3, 3, 3.5, 3.5], 'GEB-KLEIN': [3.9, 4.5, 4.5, 4.9, 4.9] }
const festVk = (nr, j) => FEST[nr][Math.min(FEST[nr].length - 1, j - 2022)]
const AUFSCHLAG = 1.3

/* ---------------- Stammdaten ---------------- */
const LIEF = { teile: 'Teilegroßhandel Beispiel', reifen: 'Reifen-Großhandel Muster', oel: 'Schmierstoffe Südbayern Muster', pruef: 'DEKRA' }
// [artikelnr, bezeichnung, kategorie, einheit, ek2026, lieferant, mindestbestand, lagerplatz, packung, extra]
const ARTIKEL = [
  ['OEL-5W30', 'Motoröl 5W-30 LL-04', 'oel', 'L', 6.4, 'oel', 20, 'Ölfass 1', 60, { oel_spezifikation: '5W-30 LL-04' }],
  ['OEL-5W30-504', 'Motoröl 5W-30 VW 504/507', 'oel', 'L', 6.9, 'oel', 20, 'Ölfass 2', 60, { oel_spezifikation: '5W-30 504.00/507.00' }],
  ['OEL-0W20', 'Motoröl 0W-20 VW 508.00', 'oel', 'L', 7.1, 'oel', 10, 'Ölfass 3', 20, { oel_spezifikation: '0W-20 508.00' }],
  ['OEL-5W30-229', 'Motoröl 5W-30 MB 229.51', 'oel', 'L', 6.6, 'oel', 10, 'Ölregal', 20, { oel_spezifikation: '5W-30 MB 229.51' }],
  ['OEL-5W40', 'Motoröl 5W-40', 'oel', 'L', 5.2, 'oel', 10, 'Ölregal', 20, { oel_spezifikation: '5W-40 A3/B4' }],
  ['OEL-0W30', 'Motoröl 0W-30 C2', 'oel', 'L', 6.8, 'oel', 10, 'Ölregal', 20, { oel_spezifikation: '0W-30 C2' }],
  ['OF-N47', 'Ölfilter BMW N47', 'teil', 'Stk', 8.2, 'teile', 3, 'A1-03', 5, { hersteller: 'Mann', herstellernr: 'HU 816 x' }],
  ['OF-B48', 'Ölfilter BMW B48/B47', 'teil', 'Stk', 8.9, 'teile', 2, 'A1-05', 5, { hersteller: 'Mann', herstellernr: 'HU 6004 x' }],
  ['OF-EA888', 'Ölfilter VW 1.4/2.0 TSI', 'teil', 'Stk', 7.4, 'teile', 3, 'A1-04', 5, { hersteller: 'Mann', herstellernr: 'HU 6013 z' }],
  ['OF-EA288', 'Ölfilter VW 2.0 TDI', 'teil', 'Stk', 8.1, 'teile', 4, 'A1-06', 5, { hersteller: 'Mann', herstellernr: 'HU 7020 z' }],
  ['OF-OM651', 'Ölfilter Mercedes OM651', 'teil', 'Stk', 9.8, 'teile', 2, 'A1-07', 5, { hersteller: 'Mann', herstellernr: 'HU 711/51 x' }],
  ['OF-FORD', 'Ölfilter Ford 1.0/1.5', 'teil', 'Stk', 6.2, 'teile', 2, 'A1-08', 5, { hersteller: 'Mann', herstellernr: 'W 7015' }],
  ['OF-TOY', 'Ölfilter Toyota Hybrid', 'teil', 'Stk', 5.9, 'teile', 2, 'A1-09', 5, { hersteller: 'Mann', herstellernr: 'HU 6019 z' }],
  ['OF-OPEL', 'Ölfilter Opel 1.2/1.4', 'teil', 'Stk', 5.4, 'teile', 2, 'A1-10', 5, { hersteller: 'Mann', herstellernr: 'W 712/95' }],
  ['OF-HYU', 'Ölfilter Hyundai/Kia', 'teil', 'Stk', 5.1, 'teile', 2, 'A1-11', 5, { hersteller: 'Mann', herstellernr: 'W 811/80' }],
  ['OF-RENAULT', 'Ölfilter Renault/Dacia', 'teil', 'Stk', 5.3, 'teile', 2, 'A1-12', 5, { hersteller: 'Mann', herstellernr: 'W 75/3' }],
  ['OF-FIAT', 'Ölfilter Fiat Ducato 2.3', 'teil', 'Stk', 7.6, 'teile', 2, 'A1-13', 5, { hersteller: 'Mann', herstellernr: 'HU 7004/1 x' }],
  ['OF-MAZDA', 'Ölfilter Mazda Skyactiv', 'teil', 'Stk', 6.4, 'teile', 1, 'A1-14', 5, { hersteller: 'Mann', herstellernr: 'W 6001' }],
  ['LF-VW', 'Luftfilter VW/Audi/Skoda', 'teil', 'Stk', 12.5, 'teile', 2, 'A2-01', 5, {}],
  ['LF-BMW', 'Luftfilter BMW', 'teil', 'Stk', 16.8, 'teile', 1, 'A2-02', 5, {}],
  ['LF-MB', 'Luftfilter Mercedes', 'teil', 'Stk', 18.4, 'teile', 1, 'A2-03', 5, {}],
  ['LF-DIV', 'Luftfilter (diverse)', 'teil', 'Stk', 11.2, 'teile', 2, 'A2-04', 5, {}],
  ['IRF-AK', 'Innenraumfilter Aktivkohle', 'teil', 'Stk', 14.9, 'teile', 3, 'A2-05', 5, {}],
  ['KF-DIESEL', 'Kraftstofffilter Diesel', 'teil', 'Stk', 24.5, 'teile', 1, 'A2-06', 3, {}],
  ['ZK-SATZ', 'Zündkerzen Satz (4 Stk)', 'teil', 'Satz', 32, 'teile', 1, 'A2-07', 2, { hersteller: 'NGK' }],
  ['BB-VA-E90', 'Bremsbeläge VA BMW 3er E90', 'teil', 'Satz', 38.5, 'teile', 1, 'B2-01', 1, { hersteller: 'ATE', herstellernr: '13.0460-7184.2' }],
  ['BB-VA-BMW', 'Bremsbeläge VA BMW 1er/3er/X1 (F)', 'teil', 'Satz', 41.2, 'teile', 1, 'B2-02', 1, { hersteller: 'ATE' }],
  ['BB-HA-BMW', 'Bremsbeläge HA BMW', 'teil', 'Satz', 33.6, 'teile', 0, 'B2-03', 1, { hersteller: 'ATE' }],
  ['BB-VA-VW', 'Bremsbeläge VA VW/Audi/Skoda/Seat', 'teil', 'Satz', 29.8, 'teile', 2, 'B2-04', 2, { hersteller: 'ATE' }],
  ['BB-HA-VW', 'Bremsbeläge HA VW/Audi/Skoda/Seat', 'teil', 'Satz', 22.4, 'teile', 1, 'B2-05', 2, { hersteller: 'ATE' }],
  ['BB-VA-MB', 'Bremsbeläge VA Mercedes', 'teil', 'Satz', 39.9, 'teile', 1, 'B2-06', 1, { hersteller: 'ATE' }],
  ['BB-HA-MB', 'Bremsbeläge HA Mercedes', 'teil', 'Satz', 31, 'teile', 0, 'B2-07', 1, { hersteller: 'ATE' }],
  ['BB-VA-KL', 'Bremsbeläge VA Kleinwagen', 'teil', 'Satz', 24.9, 'teile', 1, 'B2-08', 1, { hersteller: 'TRW' }],
  ['BB-HA-KL', 'Bremsbeläge HA Kleinwagen', 'teil', 'Satz', 19, 'teile', 0, 'B2-09', 1, { hersteller: 'TRW' }],
  ['BB-VA-DIV', 'Bremsbeläge VA (diverse)', 'teil', 'Satz', 34, 'teile', 0, 'B2-10', 1, { hersteller: 'TRW' }],
  ['BB-HA-DIV', 'Bremsbeläge HA (diverse)', 'teil', 'Satz', 26, 'teile', 0, 'B2-11', 1, { hersteller: 'TRW' }],
  ['BS-VA-VW', 'Bremsscheiben VA VW/Audi/Skoda (Paar)', 'teil', 'Paar', 69, 'teile', 1, 'B3-01', 1, { hersteller: 'ATE' }],
  ['BS-HA-VW', 'Bremsscheiben HA VW/Audi/Skoda (Paar)', 'teil', 'Paar', 48, 'teile', 0, 'B3-02', 1, { hersteller: 'ATE' }],
  ['BS-VA-BMW', 'Bremsscheiben VA BMW (Paar)', 'teil', 'Paar', 98, 'teile', 0, 'B3-03', 1, { hersteller: 'ATE' }],
  ['BS-HA-BMW', 'Bremsscheiben HA BMW (Paar)', 'teil', 'Paar', 72, 'teile', 0, 'B3-04', 1, { hersteller: 'ATE' }],
  ['BS-VA-MB', 'Bremsscheiben VA Mercedes (Paar)', 'teil', 'Paar', 92, 'teile', 0, 'B3-05', 1, { hersteller: 'ATE' }],
  ['BS-HA-MB', 'Bremsscheiben HA Mercedes (Paar)', 'teil', 'Paar', 70, 'teile', 0, 'B3-06', 1, { hersteller: 'ATE' }],
  ['BS-VA-SPR', 'Bremsscheiben VA Sprinter (Paar)', 'teil', 'Paar', 96, 'teile', 0, 'B2-05', 1, { hersteller: 'Brembo', herstellernr: '09.A820.11' }],
  ['BS-VA-KL', 'Bremsscheiben VA Kleinwagen (Paar)', 'teil', 'Paar', 52, 'teile', 0, 'B3-07', 1, { hersteller: 'TRW' }],
  ['BS-VA-DIV', 'Bremsscheiben VA (diverse, Paar)', 'teil', 'Paar', 78, 'teile', 0, 'B3-08', 1, { hersteller: 'TRW' }],
  ['BS-HA-DIV', 'Bremsscheiben HA (diverse, Paar)', 'teil', 'Paar', 58, 'teile', 0, 'B3-09', 1, { hersteller: 'TRW' }],
  ['BFL-DOT4', 'Bremsflüssigkeit DOT 4 (1 L)', 'teil', 'L', 9.8, 'teile', 3, 'C1-01', 6, {}],
  ['BAT-60', 'Starterbatterie 60 Ah', 'teil', 'Stk', 72, 'teile', 1, 'C2-01', 1, { hersteller: 'Varta' }],
  ['BAT-70-EFB', 'Batterie 70 Ah EFB (Start-Stopp)', 'teil', 'Stk', 105, 'teile', 1, 'C2-02', 1, { hersteller: 'Varta' }],
  ['BAT-80-AGM', 'Batterie 80 Ah AGM', 'teil', 'Stk', 148, 'teile', 0, 'C2-03', 1, { hersteller: 'Varta' }],
  ['BAT-95-AGM', 'Batterie 95 Ah AGM', 'teil', 'Stk', 175, 'teile', 0, 'C2-04', 1, { hersteller: 'Varta' }],
  ['WB-SATZ', 'Wischerblätter Satz vorne', 'teil', 'Satz', 19.9, 'teile', 3, 'C3-01', 5, { hersteller: 'Bosch' }],
  ['WB-HECK', 'Wischerblatt hinten', 'teil', 'Stk', 7.5, 'teile', 2, 'C3-02', 5, { hersteller: 'Bosch' }],
  ['LM-H7', 'Glühlampe H7', 'teil', 'Stk', 4.2, 'teile', 4, 'C3-03', 10, { hersteller: 'Osram' }],
  ['LM-H4', 'Glühlampe H4', 'teil', 'Stk', 3.9, 'teile', 2, 'C3-04', 10, { hersteller: 'Osram' }],
  ['KM-G13', 'Kühlerfrostschutz G13 (1 L)', 'teil', 'L', 6.9, 'oel', 4, 'Ölregal', 12, {}],
  ['SFS-5L', 'Scheibenfrostschutz -30 °C (5 L)', 'teil', 'Kanister', 5.5, 'oel', 4, 'Ölregal', 12, {}],
  ['KS-VA', 'Koppelstange VA', 'teil', 'Stk', 18.5, 'teile', 0, 'D1-01', 2, { hersteller: 'Lemförder' }],
  ['QL-VA', 'Querlenker VA', 'teil', 'Stk', 62, 'teile', 0, 'D1-02', 1, { hersteller: 'Lemförder' }],
  ['SPK', 'Spurstangenkopf', 'teil', 'Stk', 21, 'teile', 0, 'D1-03', 2, { hersteller: 'Lemförder' }],
  ['RL-VA', 'Radlagersatz VA', 'teil', 'Stk', 58, 'teile', 0, 'D1-04', 1, { hersteller: 'SKF' }],
  ['SD-VA', 'Stoßdämpfer VA', 'teil', 'Stk', 72, 'teile', 0, 'D1-05', 2, { hersteller: 'Sachs' }],
  ['FED-VA', 'Fahrwerksfeder VA', 'teil', 'Stk', 39, 'teile', 0, 'D1-06', 2, { hersteller: 'Lesjöfors' }],
  ['ZR-SATZ', 'Zahnriemensatz mit Wasserpumpe', 'teil', 'Satz', 168, 'teile', 0, 'D2-01', 1, { hersteller: 'INA' }],
  ['KRR', 'Keilrippenriemen', 'teil', 'Stk', 21, 'teile', 1, 'D2-02', 2, { hersteller: 'Contitech' }],
  ['GLK', 'Glühkerze', 'teil', 'Stk', 14.5, 'teile', 2, 'D2-03', 4, { hersteller: 'Bosch' }],
  ['MSD', 'Mittelschalldämpfer', 'teil', 'Stk', 89, 'teile', 0, 'D3-01', 1, { hersteller: 'Bosal' }],
  ['ESD', 'Endschalldämpfer', 'teil', 'Stk', 98, 'teile', 0, 'D3-02', 1, { hersteller: 'Bosal' }],
  ['ABG-HALT', 'Auspuffhalter/Schelle', 'teil', 'Stk', 6.8, 'teile', 2, 'D3-03', 5, {}],
  ['AW-RAEDER', 'Räderwechsel (4 Räder)', 'arbeit', 'pausch.', 0, null, 0, null, 0, {}],
  ['AW-MONTAGE', 'Reifenmontage inkl. Wuchten je Rad', 'arbeit', 'Stk', 0, null, 0, null, 0, {}],
  ['AW-EINLAG', 'Reifeneinlagerung (1 Saison)', 'arbeit', 'Satz', 0, null, 0, null, 0, {}],
  ['AW-VERMESS', 'Achsvermessung', 'arbeit', 'pausch.', 0, null, 0, null, 0, {}],
  ['AW-KLIMA', 'Klimaservice inkl. Kältemittel', 'arbeit', 'pausch.', 0, null, 0, null, 0, {}],
  ['GEB-ALTOEL', 'Altöl-Entsorgung', 'gebuehr', 'pausch.', 0, null, 0, null, 0, {}],
  ['GEB-ALTREIFEN', 'Altreifen-Entsorgung je Reifen', 'gebuehr', 'Stk', 0, null, 0, null, 0, {}],
  ['GEB-KLEIN', 'Werkstattbedarf / Kleinmaterial', 'gebuehr', 'pausch.', 0, null, 0, null, 0, {}],
  ['HU-FREMD', 'HU/AU (Prüforganisation)', 'fremdleistung', 'pausch.', 118, 'pruef', 0, null, 0, {}],
]
// Reifen: [dimension, ek Sommer, ek Winter]
const REIFEN = [['185/65 R15', 56, 61], ['195/55 R16', 63, 69], ['205/55 R16', 64.5, 58.9], ['205/60 R16', 68, 74], ['225/45 R17', 71.5, 86], ['225/55 R17', 88, 96], ['235/55 R18', 112, 124], ['215/65 R16', 79, 85], ['215/65 R16C', 96, 104], ['235/65 R16C', 108, 116]]
const rnr = (dim, s) => `REI-${dim.replace(/\D/g, '').slice(0, 7)}${dim.endsWith('C') ? 'C' : ''}${s}`
for (const [dim, eS, eW] of REIFEN) {
  ARTIKEL.push([rnr(dim, 'S'), `Reifen ${dim} Sommer`, 'reifen', 'Stk', eS, 'reifen', 0, 'R-Regal 1', 4, { reifen_dimension: dim, reifen_saison: 'Sommer', hersteller: wahl(['Continental', 'Michelin', 'Bridgestone', 'Goodyear']) }])
  ARTIKEL.push([rnr(dim, 'W'), `Reifen ${dim} Winter`, 'reifen', 'Stk', eW, 'reifen', 0, 'R-Regal 2', 4, { reifen_dimension: dim, reifen_saison: 'Winter', hersteller: wahl(['Continental', 'Michelin', 'Bridgestone', 'Goodyear']) }])
}
// Altbestand-Kompatibilität (Demo-Beispiele greifen darauf zu)
const ALIAS = { 'REI-2254517S': rnr('225/45 R17', 'S'), 'REI-2055516W': rnr('205/55 R16', 'W') }

// Modelle: [marke, modell, antrieb, ölArtikel, liter, ölfilter, luftfilter, bremsgruppe, reifen, gewicht, zahnriemen, batterie]
const MODELLE = [
  ['VW', 'Golf VII 1.4 TSI', 'b', 'OEL-5W30-504', 4.0, 'OF-EA888', 'LF-VW', 'VW', '205/55 R16', 9, true, 'BAT-70-EFB'],
  ['VW', 'Golf VIII 2.0 TDI', 'd', 'OEL-5W30-504', 4.3, 'OF-EA288', 'LF-VW', 'VW', '205/55 R16', 6, true, 'BAT-70-EFB'],
  ['VW', 'Polo 1.0 TSI', 'b', 'OEL-0W20', 3.6, 'OF-EA888', 'LF-VW', 'KL', '185/65 R15', 6, true, 'BAT-60'],
  ['VW', 'Passat Variant 2.0 TDI', 'd', 'OEL-5W30-504', 4.7, 'OF-EA288', 'LF-VW', 'VW', '225/55 R17', 6, true, 'BAT-80-AGM'],
  ['VW', 'Tiguan 2.0 TDI 4Motion', 'd', 'OEL-5W30-504', 4.7, 'OF-EA288', 'LF-VW', 'VW', '235/55 R18', 5, true, 'BAT-80-AGM'],
  ['VW', 'Touran 1.6 TDI', 'd', 'OEL-5W30-504', 4.3, 'OF-EA288', 'LF-VW', 'VW', '205/60 R16', 3, true, 'BAT-70-EFB'],
  ['VW', 'Transporter T6 2.0 TDI', 'd', 'OEL-5W30-504', 6.0, 'OF-EA288', 'LF-VW', 'DIV', '215/65 R16C', 4, true, 'BAT-95-AGM'],
  ['VW', 'Caddy 2.0 TDI', 'd', 'OEL-5W30-504', 4.3, 'OF-EA288', 'LF-VW', 'VW', '205/55 R16', 3, true, 'BAT-70-EFB'],
  ['VW', 'ID.3 Pro', 'e', null, 0, null, null, 'VW', '225/55 R17', 2, false, null],
  ['BMW', '320d Touring', 'd', 'OEL-5W30', 5.2, 'OF-N47', 'LF-BMW', 'BMW', '225/45 R17', 5, false, 'BAT-80-AGM'],
  ['BMW', '118i', 'b', 'OEL-5W30', 4.25, 'OF-B48', 'LF-BMW', 'BMW', '205/55 R16', 3, false, 'BAT-70-EFB'],
  ['BMW', 'X1 sDrive18d', 'd', 'OEL-5W30', 5.0, 'OF-B48', 'LF-BMW', 'BMW', '225/55 R17', 3, false, 'BAT-80-AGM'],
  ['BMW', '520d Touring', 'd', 'OEL-5W30', 5.2, 'OF-B48', 'LF-BMW', 'BMW', '225/55 R17', 2, false, 'BAT-95-AGM'],
  ['Audi', 'A3 Sportback 1.5 TFSI', 'b', 'OEL-5W30-504', 4.0, 'OF-EA888', 'LF-VW', 'VW', '205/55 R16', 4, true, 'BAT-70-EFB'],
  ['Audi', 'A4 Avant 2.0 TDI', 'd', 'OEL-5W30-504', 5.2, 'OF-EA288', 'LF-VW', 'VW', '225/45 R17', 4, true, 'BAT-80-AGM'],
  ['Audi', 'Q5 2.0 TDI quattro', 'd', 'OEL-5W30-504', 5.2, 'OF-EA288', 'LF-VW', 'VW', '235/55 R18', 2, true, 'BAT-95-AGM'],
  ['Mercedes-Benz', 'C 220 d T-Modell', 'd', 'OEL-5W30-229', 6.5, 'OF-OM651', 'LF-MB', 'MB', '205/60 R16', 3, false, 'BAT-80-AGM'],
  ['Mercedes-Benz', 'A 180', 'b', 'OEL-5W30-229', 5.5, 'OF-OM651', 'LF-MB', 'MB', '205/55 R16', 3, false, 'BAT-70-EFB'],
  ['Mercedes-Benz', 'Sprinter 316 CDI', 'd', 'OEL-5W30-229', 8.5, 'OF-OM651', 'LF-MB', 'SPR', '235/65 R16C', 3, false, 'BAT-95-AGM'],
  ['Mercedes-Benz', 'Vito 116 CDI', 'd', 'OEL-5W30-229', 7.5, 'OF-OM651', 'LF-MB', 'MB', '215/65 R16C', 2, false, 'BAT-95-AGM'],
  ['Skoda', 'Octavia Combi 2.0 TDI', 'd', 'OEL-5W30-504', 4.3, 'OF-EA288', 'LF-VW', 'VW', '205/55 R16', 7, true, 'BAT-70-EFB'],
  ['Skoda', 'Fabia 1.0 TSI', 'b', 'OEL-0W20', 3.6, 'OF-EA888', 'LF-VW', 'KL', '185/65 R15', 4, true, 'BAT-60'],
  ['Skoda', 'Superb Combi 2.0 TDI', 'd', 'OEL-5W30-504', 4.7, 'OF-EA288', 'LF-VW', 'VW', '225/55 R17', 2, true, 'BAT-80-AGM'],
  ['Skoda', 'Kodiaq 2.0 TDI', 'd', 'OEL-5W30-504', 4.7, 'OF-EA288', 'LF-VW', 'VW', '235/55 R18', 2, true, 'BAT-80-AGM'],
  ['Seat', 'Leon ST 1.5 TSI', 'b', 'OEL-5W30-504', 4.0, 'OF-EA888', 'LF-VW', 'VW', '205/55 R16', 3, true, 'BAT-70-EFB'],
  ['Seat', 'Ibiza 1.0 TSI', 'b', 'OEL-0W20', 3.6, 'OF-EA888', 'LF-VW', 'KL', '185/65 R15', 2, true, 'BAT-60'],
  ['Opel', 'Corsa 1.2', 'b', 'OEL-5W30', 3.5, 'OF-OPEL', 'LF-DIV', 'KL', '185/65 R15', 3, false, 'BAT-60'],
  ['Opel', 'Astra K 1.4 Turbo', 'b', 'OEL-5W30', 4.0, 'OF-OPEL', 'LF-DIV', 'DIV', '205/55 R16', 2, false, 'BAT-70-EFB'],
  ['Ford', 'Fiesta 1.0 EcoBoost', 'b', 'OEL-0W20', 4.1, 'OF-FORD', 'LF-DIV', 'KL', '195/55 R16', 3, true, 'BAT-60'],
  ['Ford', 'Focus Turnier 1.5 EcoBlue', 'd', 'OEL-0W30', 4.5, 'OF-FORD', 'LF-DIV', 'DIV', '205/55 R16', 2, true, 'BAT-70-EFB'],
  ['Ford', 'Transit Custom 2.0 TDCi', 'd', 'OEL-0W30', 6.2, 'OF-FORD', 'LF-DIV', 'DIV', '215/65 R16C', 2, false, 'BAT-95-AGM'],
  ['Toyota', 'Yaris 1.5 Hybrid', 'h', 'OEL-0W20', 3.9, 'OF-TOY', 'LF-DIV', 'KL', '185/65 R15', 3, false, null],
  ['Toyota', 'RAV4 2.5 Hybrid', 'h', 'OEL-0W20', 4.5, 'OF-TOY', 'LF-DIV', 'DIV', '235/55 R18', 2, false, null],
  ['Hyundai', 'i30 1.4 T-GDI', 'b', 'OEL-0W30', 4.2, 'OF-HYU', 'LF-DIV', 'DIV', '205/55 R16', 2, false, 'BAT-70-EFB'],
  ['Hyundai', 'Tucson 1.6 CRDi', 'd', 'OEL-0W30', 5.5, 'OF-HYU', 'LF-DIV', 'DIV', '225/55 R17', 2, false, 'BAT-80-AGM'],
  ['Renault', 'Clio 1.0 TCe', 'b', 'OEL-5W40', 4.2, 'OF-RENAULT', 'LF-DIV', 'KL', '195/55 R16', 2, true, 'BAT-60'],
  ['Dacia', 'Duster 1.5 dCi', 'd', 'OEL-5W40', 4.8, 'OF-RENAULT', 'LF-DIV', 'DIV', '215/65 R16', 2, true, 'BAT-70-EFB'],
  ['Fiat', 'Ducato 2.3 Multijet (Wohnmobil)', 'd', 'OEL-5W40', 6.0, 'OF-FIAT', 'LF-DIV', 'DIV', '215/65 R16C', 3, false, 'BAT-95-AGM'],
  ['Mazda', 'CX-5 2.2 Skyactiv-D', 'd', 'OEL-0W30', 5.1, 'OF-MAZDA', 'LF-DIV', 'DIV', '225/55 R17', 1, false, 'BAT-80-AGM'],
].map(([marke, modell, antrieb, oel, liter, of, lf, bg, dim, w, zr, bat]) => ({ marke, modell, antrieb, oel, liter, of, lf, bg, dim, w, zr, bat }))

const VORNAMEN_M = ['Thomas', 'Michael', 'Andreas', 'Stefan', 'Christian', 'Markus', 'Josef', 'Johann', 'Martin', 'Peter', 'Florian', 'Sebastian', 'Tobias', 'Matthias', 'Alexander', 'Georg', 'Franz', 'Wolfgang', 'Bernhard', 'Hans', 'Maximilian', 'Lukas', 'Simon', 'Anton', 'Robert', 'Klaus', 'Rupert', 'Korbinian', 'Benedikt', 'Leonhard']
const VORNAMEN_W = ['Maria', 'Anna', 'Sabine', 'Claudia', 'Andrea', 'Petra', 'Monika', 'Christine', 'Barbara', 'Katharina', 'Julia', 'Stefanie', 'Susanne', 'Elisabeth', 'Theresa', 'Laura', 'Lena', 'Sophie', 'Martina', 'Birgit', 'Veronika', 'Franziska', 'Johanna', 'Kathrin', 'Regina']
const NACHNAMEN = ['Huber', 'Bauer', 'Maier', 'Wimmer', 'Hofmann', 'Schmid', 'Gruber', 'Staudinger', 'Obermaier', 'Reiter', 'Brandl', 'Kern', 'Fischer', 'Wagner', 'Müller', 'Schneider', 'Weber', 'Pichler', 'Aigner', 'Stadler', 'Hinterberger', 'Lechner', 'Moser', 'Zehentmaier', 'Sedlmeier', 'Kammerer', 'Weiß', 'Hagn', 'Stöckl', 'Rieder', 'Steiner', 'Mayr', 'Dengler', 'Kirchner', 'Ganser', 'Thaler', 'Schuster', 'Schwaiger', 'Fellner', 'Hölzl', 'Brunner', 'Lackner', 'Eder', 'Zellner', 'Ortner', 'Mühlbauer', 'Wallner', 'Unterforsthuber', 'Grabmeier', 'Kastner', 'Bichler', 'Niedermaier', 'Heigl', 'Sturm', 'Winkler', 'Hartl', 'Prechtl', 'Lindner', 'Hauser', 'Wieser']
const ORTE = [['83209', 'Prien am Chiemsee', 30], ['83253', 'Rimsting', 9], ['83233', 'Bernau am Chiemsee', 8], ['83229', 'Aschau im Chiemgau', 5], ['83093', 'Bad Endorf', 8], ['83112', 'Frasdorf', 4], ['83254', 'Breitbrunn am Chiemsee', 3], ['83257', 'Gstadt am Chiemsee', 3], ['83125', 'Eggstätt', 3], ['83128', 'Halfing', 3], ['83026', 'Rosenheim', 5], ['83083', 'Riedering', 3], ['83098', 'Brannenburg', 1], ['83104', 'Tuntenhausen', 2], ['83137', 'Schonstett', 2], ['83119', 'Obing', 2], ['83339', 'Chieming', 2]]
const STRASSEN = ['Hauptstraße', 'Bahnhofstraße', 'Seestraße', 'Kirchweg', 'Bergstraße', 'Am Anger', 'Dorfstraße', 'Schulstraße', 'Ringstraße', 'Wiesenweg', 'Birkenweg', 'Lindenstraße', 'Chiemseestraße', 'Gartenstraße', 'Feldweg', 'Mühlweg', 'Am Bach', 'Sonnenstraße', 'Waldstraße', 'Bachstraße']
const GEWERBE = ['Schreinerei', 'Elektro', 'Malerbetrieb', 'Sanitär', 'Zimmerei', 'Gartenbau', 'Dachdeckerei', 'Fliesenleger', 'Hausmeisterservice', 'Getränke']
const PENSION = ['Pension Seeblick', 'Gästehaus am See', 'Ferienhof Sonnleiten', 'Pension Alpenblick', 'Gasthof zur Post (Muster)', 'Bootsverleih Chiemsee (Muster)', 'Pflegedienst Chiemgau (Muster)', 'Bäckerei Reiter (Muster)']
const KZ = ['RO', 'RO', 'RO', 'RO', 'RO', 'RO', 'RO', 'TS', 'M', 'AIB', 'RO']

/* ---------------- SQL-Helfer ---------------- */
const lit = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : (() => { throw new Error('Ungültige Zahl im Generator') })()) : typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const werte = (zeile) => `(${zeile.map(lit).join(', ')})`

/* ---------------- Simulation ---------------- */
const ZUSATZ = [['Wasserablauf gereinigt', 0.25], ['Radschraube fest, gelöst', 0.25], ['Flüssigkeiten geprüft und aufgefüllt', 0.15], ['Rad auf Nabe festgerostet, gelöst', 0.25], ['Batterie geladen', 0.25], ['Reifendruck eingestellt, Sensoren angelernt', 0.25], ['Erschwerter Ausbau', 0.5]]

export async function erzeugeHistorie(db, status = () => {}, { bis = iso(plus(new Date(), -1)), hilfsfunktionen = HILFSFUNKTIONEN } = {}) {
  s = 4711
  const ENDE = D(bis)
  let START = plus(ENDE, -365)                       // 1 Jahr Historie, ab einem Montag
  while (START.getUTCDay() !== 1) START = plus(START, 1)
  const J0 = jahr(START)
  status('Bereite 1 Jahr Werkstattbetrieb vor …')

  // Demo-Uhr einbauen (Originale merken)
  await db.exec(`
    create or replace function demo_heute() returns date language sql stable as $$ select coalesce(nullif(current_setting('demo.heute', true), '')::date, current_date) $$;
    create or replace function demo_jetzt() returns timestamptz language sql volatile as $$
      select case when nullif(current_setting('demo.heute', true), '') is null then now()
                  else (current_setting('demo.heute')::date + time '07:30' + random() * interval '9 hours')::timestamptz end $$;`)
  const funcs = (await db.query(`select p.oid::regprocedure::text as sig, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.proname not in ('demo_heute', 'demo_jetzt') and (p.prosrc ~* 'current_date' or p.prosrc ~* 'now\\(\\)')`)).rows
  const defaults = (await db.query(`select table_name, column_name, column_default from information_schema.columns
     where table_schema = 'public' and (column_default ~* '^now\\(\\)' or column_default ~* '^current_date' or column_default ~* '^CURRENT_DATE')`)).rows
  const umbauen = (t) => t.replace(/\bcurrent_date\b/gi, 'demo_heute()').replace(/\bnow\(\)/gi, 'demo_jetzt()')
  for (const f of funcs) await db.exec(umbauen(f.def))
  await db.exec(hilfsfunktionen)
  for (const c of defaults) await db.exec(`alter table "${c.table_name}" alter column "${c.column_name}" set default ${umbauen(c.column_default)}`)
  const setHeute = (d) => `select set_config('demo.heute', '${iso(d)}', false);`

  try {
    await db.exec(setHeute(plus(START, -3)) + `
      insert into firma (name, inhaber, strasse, plz, ort, telefon, email, web, steuernummer, ust_id, iban, bic, bank,
                         stundensatz_netto, standard_zahlungsziel_tage, aufschlag_teile_prozent, email_signatur)
      values ('Kfz-Service Muster', 'Michael Muster', 'Musterstraße 12', '83209', 'Prien am Chiemsee', '08051 000000',
              'info@kfz-muster.example', 'www.kfz-muster.example', '156/000/00000', 'DE000000000',
              'DE89 3704 0044 0532 0130 00', 'COBADEFFXXX', 'Beispielbank', ${STUNDE[J0]}, 14, 30, null);
      insert into lieferant (id, name, kundennr_bei_lieferant, ort, email, telefon, skonto_prozent, skonto_tage, zahlungsziel_tage) values
        ('${(LIEF.teileId = uuid())}', '${LIEF.teile}', '40815', 'Rosenheim', 'bestellung@teile-beispiel.example', '08031 000000', 2, 10, 30),
        ('${(LIEF.reifenId = uuid())}', '${LIEF.reifen}', 'R-2210', 'Traunstein', 'auftrag@reifen-muster.example', '0861 000000', null, null, 30),
        ('${(LIEF.oelId = uuid())}', '${LIEF.oel}', 'S-0815', 'Wasserburg am Inn', 'info@schmierstoffe-muster.example', '08071 000000', 3, 8, 30),
        ('${(LIEF.pruefId = uuid())}', '${LIEF.pruef}', 'P-123', 'Rosenheim', null, null, null, null, 14);`)

    // Artikel
    const A = {}
    const artZeilen = []
    for (const [nr, bez, kat, einh, ek, lief, mind, platz, pack, extra] of ARTIKEL) {
      const id = uuid()
      A[nr] = { id, nr, bez, kat, einh, ek, lief, mind, pack, bestand: 0, bedarf: 0 }
      artZeilen.push([id, nr, bez, kat, einh, r2(ek * INFL[J0]), FEST[nr] ? festVk(nr, J0) : null, mind, platz, lief ? LIEF[lief + 'Id'] : null,
        extra.hersteller || null, extra.herstellernr || null, extra.reifen_dimension || null, extra.reifen_saison || null, extra.oel_spezifikation || null])
    }
    for (const [alt, neu] of Object.entries(ALIAS)) A[alt] = A[neu]
    await db.exec(`insert into artikel (id, artikelnr, bezeichnung, kategorie, einheit, ek_netto, vk_netto, mindestbestand, lagerplatz, lieferant_id, hersteller, herstellernr, reifen_dimension, reifen_saison, oel_spezifikation) values ${artZeilen.map(werte).join(',\n')};`)
    // Kompatibilität: alte Artikelnummern der Demo-Beispiele zeigen auf die passenden Reifen
    await db.exec(`update artikel set artikelnr = 'REI-2254517S' where id = '${A['REI-2254517S'].id}'; update artikel set artikelnr = 'REI-2055516W' where id = '${A['REI-2055516W'].id}';`)

    /* ---------- Kunden & Fahrzeuge planen ---------- */
    const kunden = []
    const fahrzeuge = []
    const kzVergeben = new Set()
    const neuesKz = () => { let k; do { k = `${wahl(KZ)}-${String.fromCharCode(65 + ganz(0, 25))}${rnd() < 0.6 ? String.fromCharCode(65 + ganz(0, 25)) : ''} ${ganz(1, 9999)}` } while (kzVergeben.has(k)); kzVergeben.add(k); return k }
    const ortGew = ORTE.map(([plz, ort, w]) => ({ plz, ort, w }))
    const neuesFahrzeug = (k, abDatum, gewerbe) => {
      const m = gewerbe && rnd() < 0.65 ? gewichtet(MODELLE.filter((x) => /Transporter|Sprinter|Vito|Caddy|Transit|Ducato/.test(x.modell)).map((x) => ({ ...x, w: x.w }))) : gewichtet(MODELLE.filter((x) => !(x.antrieb === 'e' && jahr(abDatum) < 2023)))
      const ezJahr = Math.min(jahr(abDatum), ganz(jahr(abDatum) - 14, jahr(abDatum) - (rnd() < 0.15 ? 0 : 2)))
      const ez = D(`${ezJahr}-${String(ganz(1, 12)).padStart(2, '0')}-${String(ganz(1, 28)).padStart(2, '0')}`)
      const kmJahr = gewerbe ? ganz(18000, 40000) : ganz(7000, 22000)
      const alterTage = Math.max(30, (abDatum - ez) / tag)
      let hu = plus(ez, 365 * 3)
      while (hu < abDatum) hu = plus(hu, 730)
      const f = {
        id: uuid(), kunde: k, m, kz: neuesKz(), ez, km: Math.round((alterTage / 365) * kmJahr), kmTag: kmJahr / 365, hu,
        fin: `${m.marke === 'BMW' ? 'WBA' : m.marke === 'Mercedes-Benz' ? 'WDD' : m.marke === 'Audi' ? 'WAU' : m.marke === 'Skoda' ? 'TMB' : m.marke === 'VW' ? 'WVW' : 'VF1'}ZZZ${Array.from({ length: 11 }, () => '0123456789ABCDEFGHJKLMNPRSTUVWXYZ'[ganz(0, 32)]).join('')}`,
        letzteInsp: plus(abDatum, -ganz(30, 360)), vaKm: ganz(0, 50000), haKm: ganz(0, 80000), batt: jahr(ez) + ganz(0, 3), zrKm: m.zr ? ganz(0, 110000) : null,
        reifen: rnd() < (gewerbe ? 0.4 : 0.6), lagern: false, saetze: null, huHier: rnd() < 0.4, aktiv: true, ab: abDatum,
      }
      f.lagern = f.reifen && rnd() < 0.62
      if (f.lagern) f.saetze = { sommer: { dot: `${String(ganz(1, 52)).padStart(2, '0')}${String(ganz(J0 - 2006, J0 - 2001)).padStart(2, '0')}`, profil: zw(4, 7) }, winter: { dot: `${String(ganz(1, 52)).padStart(2, '0')}${String(ganz(J0 - 2006, J0 - 2001)).padStart(2, '0')}`, profil: zw(4.5, 8) } }
      fahrzeuge.push(f)
      k.fz.push(f)
      return f
    }
    const neuerKunde = (abDatum) => {
      const gewerbe = rnd() < 0.07
      const ort = gewichtet(ortGew)
      const frau = rnd() < 0.42
      const nn = wahl(NACHNAMEN)
      const k = {
        id: uuid(), ab: abDatum, bis: rnd() < 0.55 ? plus(abDatum, ganz(300, 2500)) : null, fz: [], gewerbe,
        vorname: frau ? wahl(VORNAMEN_W) : wahl(VORNAMEN_M), nachname: nn, anrede: frau ? 'Frau' : 'Herr',
        firmenname: gewerbe ? (rnd() < 0.6 ? `${wahl(GEWERBE)} ${nn}` : wahl(PENSION)) : null,
        strasse: `${wahl(STRASSEN)} ${ganz(1, 48)}${rnd() < 0.1 ? 'a' : ''}`, plz: ort.plz, ort: ort.ort,
        mobil: rnd() < 0.85 ? `0170 00${String(ganz(0, 99999)).padStart(5, '0')}` : null,
        telefon: rnd() < 0.35 ? `08051 00${String(ganz(0, 9999)).padStart(4, '0')}` : null,
        zahlweise: gewerbe ? 'ueberweisung' : gewichtet([{ v: 'karte', w: 55 }, { v: 'bar', w: 15 }, { v: 'ueberweisung', w: 30 }]).v,
        saeumig: rnd() < (gewerbe ? 0.08 : 0.03), erstellt: false,
      }
      k.email = rnd() < 0.55 || gewerbe ? `${(k.firmenname ? k.firmenname.split(' ')[0] : k.vorname).toLowerCase().replace(/[^a-zäöüß]/g, '')}.${nn.toLowerCase().replace(/[^a-zäöüß]/g, '')}@example.org`.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss') : null
      neuesFahrzeug(k, abDatum, gewerbe)
      if (rnd() < (gewerbe ? 0.5 : 0.12)) neuesFahrzeug(k, abDatum, gewerbe)
      kunden.push(k)
      return k
    }
    for (let i = 0; i < 215; i++) neuerKunde(START)          // Stammkundschaft bei Start
    for (let d = START; d <= ENDE; d = plus(d, 1)) {         // ~50 neue Kunden pro Jahr
      if (rnd() < 50 / 365) neuerKunde(d)
    }

    /* ---------- Ereignisse je Fahrzeug planen ---------- */
    const ereignisse = []           // { datum, f, art, saison }
    for (const f of fahrzeuge) {
      const k = f.kunde
      const von = f.ab > START ? f.ab : START
      const bisK = k.bis && k.bis < ENDE ? k.bis : ENDE
      // Inspektion/Ölwechsel ca. jährlich
      if (f.m.antrieb !== 'e') { let d = plus(f.letzteInsp, ganz(330, 400)); while (d <= bisK) { if (d >= von) ereignisse.push({ datum: d, f, art: 'insp' }); d = plus(d, ganz(300, 420) * (f.kmTag > 60 ? 0.7 : 1)) } } else { let d = plus(von, ganz(0, 700)); while (d <= bisK) { ereignisse.push({ datum: d, f, art: 'ev' }); d = plus(d, 730) } }
      // HU
      if (f.huHier) { let d = f.hu; while (d <= bisK) { if (d >= von) ereignisse.push({ datum: plus(d, -ganz(0, 25)), f, art: 'hu' }); d = plus(d, 730) } }
      // Reifenwechsel Frühjahr/Herbst
      if (f.reifen) {
        for (let j = J0; j <= jahr(ENDE); j++) {
          const fr = plus(D(`${j}-03-25`), Math.floor(Math.pow(rnd(), 1.6) * 36))
          const he = plus(D(`${j}-10-08`), Math.floor(Math.pow(rnd(), 1.4) * 52))
          if (fr >= von && fr <= bisK) ereignisse.push({ datum: fr, f, art: 'reifen', saison: 'sommer' })
          if (he >= von && he <= bisK) ereignisse.push({ datum: he, f, art: 'reifen', saison: 'winter' })
        }
      }
      // Sonstiges: Pannen, Kleinkram (~0,45 pro Jahr)
      for (let d = von; d <= bisK; d = plus(d, 1)) {
        if (rnd() < 0.45 / 365) ereignisse.push({ datum: d, f, art: 'rep' })
      }
    }
    // Neues Auto für manche Kunden (altes wird stillgelegt)
    for (const k of kunden) if (rnd() < 0.18) { const d = plus(k.ab, ganz(200, 1600)); if (d < ENDE && (!k.bis || d < k.bis)) ereignisse.push({ datum: d, f: k.fz[0], art: 'neuwagen' }) }

    ereignisse.sort((a, b) => a.datum - b.datum)

    /* ---------- Tage durchgehen ---------- */
    const proTag = new Map()
    const tagKey = (d) => iso(d)
    const kapazitaet = (d) => { const m = monat(d), t = d.getUTCDate(); const saison = (m === 4) || (m === 3 && t >= 25) || (m === 10 && t >= 8) || m === 11; return saison ? 16 : 6 }
    for (const e of ereignisse) {
      let d = naechsterOffen(e.datum < START ? START : e.datum)
      while ((proTag.get(tagKey(d))?.length || 0) >= kapazitaet(d)) d = naechsterOffen(plus(d, 1))
      if (d > ENDE) continue
      if (!proTag.has(tagKey(d))) proTag.set(tagKey(d), [])
      proTag.get(tagKey(d)).push({ ...e, datum: d })
    }

    const lagerplaetze = []
    for (let r = 1; r <= 12; r++) for (let p = 1; p <= 24; p++) lagerplaetze.push(`R${r}-${String(p).padStart(2, '0')}`)
    const freiePlaetze = lagerplaetze.filter((x) => !['R1-01', 'R1-02', 'R2-01', 'R3-04'].includes(x)) // Plätze für die Beispielfälle von heute
    const einlagerungen = new Map()     // fahrzeugId → { id, satz, platz }
    const offeneZahlungen = []          // { datum, auftragId, betrag?, art }
    const mahnplan = []
    const huMonat = new Map()           // 'YYYY-MM' → [{…}]
    let auftraegeGesamt = 0
    const tage = [...proTag.keys()].sort()
    let letzterMonat = null
    const liefNr = {}
    let zusatzPlatz = 0

    // Bedarf je Woche für Einkauf vorab ermitteln (vereinfacht über Positionsplanung beim Durchlauf)
    const posFuer = (e, f, j) => {
      const m = f.m
      const pos = []
      const teil = (nr, menge = 1) => pos.push({ nr, menge })
      const arbeit = (bez, std) => pos.push({ arbeit: bez, menge: std })
      const fest = (nr, menge = 1) => pos.push({ nr, menge, fest: true })
      const bg = m.bg
      const vaB = { VW: 'BB-VA-VW', BMW: f.m.modell.startsWith('320') && f.ez < D('2012-06-01') ? 'BB-VA-E90' : 'BB-VA-BMW', MB: 'BB-VA-MB', SPR: 'BB-VA-MB', KL: 'BB-VA-KL', DIV: 'BB-VA-DIV' }[bg]
      const haB = { VW: 'BB-HA-VW', BMW: 'BB-HA-BMW', MB: 'BB-HA-MB', SPR: 'BB-HA-MB', KL: 'BB-HA-KL', DIV: 'BB-HA-DIV' }[bg]
      const vaS = { VW: 'BS-VA-VW', BMW: 'BS-VA-BMW', MB: 'BS-VA-MB', SPR: 'BS-VA-SPR', KL: 'BS-VA-KL', DIV: 'BS-VA-DIV' }[bg]
      const haS = { VW: 'BS-HA-VW', BMW: 'BS-HA-BMW', MB: 'BS-HA-MB', SPR: 'BS-HA-MB', KL: 'BS-HA-DIV', DIV: 'BS-HA-DIV' }[bg]
      const wunsch = []
      if (e.art === 'insp') {
        wunsch.push(rnd() < 0.5 ? 'Inspektion' : 'Ölwechsel + Durchsicht')
        teil(m.oel, m.liter); teil(m.of); fest('GEB-ALTOEL')
        if (rnd() < 0.45) teil(m.lf)
        if (rnd() < 0.55) teil('IRF-AK')
        if (m.antrieb === 'b' && rnd() < 0.15) teil('ZK-SATZ')
        if (m.antrieb === 'd' && rnd() < 0.12) teil('KF-DIESEL')
        if (rnd() < 0.3) { teil('BFL-DOT4', 1); arbeit('Bremsflüssigkeit wechseln', 0.4) }
        arbeit('Inspektion nach Herstellervorgabe, Ölwechsel', r2(zw(0.8, 1.6)))
        if (rnd() < 0.5) fest('GEB-KLEIN')
      }
      if (e.art === 'ev') { wunsch.push('Jahresdurchsicht E-Fahrzeug'); teil('IRF-AK'); if (rnd() < 0.4) { teil('BFL-DOT4', 1) } arbeit('Durchsicht Elektrofahrzeug, Bremsen prüfen', r2(zw(0.7, 1.1))) }
      if (e.art === 'hu') { wunsch.push('HU/AU'); arbeit('HU-Vorbereitung, Vorführung', r2(zw(0.3, 0.6))); pos.push({ nr: 'HU-FREMD', menge: 1, hu: true }) }
      if (e.art === 'reifen') {
        const satz = f.lagern ? f.saetze[e.saison] : null
        wunsch.push(`Räderwechsel auf ${e.saison === 'winter' ? 'Winter' : 'Sommer'}reifen`)
        let neue = satz ? satz.profil < (e.saison === 'winter' ? 4 : 3) || (j - 2000 - Number(satz.dot.slice(2))) >= 7 : rnd() < 0.12
        if (neue) {
          const nr = rnr(m.dim, e.saison === 'winter' ? 'W' : 'S')
          teil(nr, 4); fest('AW-MONTAGE', 4); fest('GEB-ALTREIFEN', 4)
          wunsch.push(`neue ${e.saison === 'winter' ? 'Winter' : 'Sommer'}reifen ${m.dim}`)
          if (satz) { satz.profil = zw(7.5, 8.5); satz.dot = `${String(ganz(10, 40)).padStart(2, '0')}${String(j - 2000).slice(-2)}` }
        } else fest('AW-RAEDER')
        if (f.lagern) fest('AW-EINLAG')
        if (e.saison === 'winter' && rnd() < 0.25) teil('SFS-5L')
        if (e.saison === 'winter' && rnd() < 0.15) teil('WB-SATZ')
        if (e.saison === 'winter' && f.m.bat && j - f.batt >= 6 && rnd() < 0.5) { teil(f.m.bat); arbeit('Batterie getauscht, codiert', 0.4); f.batt = j; wunsch.push('Batterie schwach') }
      }
      if (e.art === 'rep') {
        const r = gewichtet([
          { v: 'bremse', w: 30 }, { v: 'fahrwerk', w: 12 }, { v: 'auspuff', w: 6 }, { v: 'diagnose', w: 14 }, { v: 'batterie', w: 8 }, { v: 'licht', w: 10 },
          { v: 'wischer', w: 6 }, { v: 'klima', w: [4, 5, 6, 7, 8].includes(monat(e.datum)) ? 12 : 1 }, { v: 'zahnriemen', w: f.zrKm != null ? 4 : 0 },
          { v: 'gluehkerzen', w: m.antrieb === 'd' && [11, 12, 1, 2].includes(monat(e.datum)) ? 6 : 0 }, { v: 'riemen', w: 3 }, { v: 'vermessung', w: 4 },
        ]).v
        if (r === 'bremse') {
          const hinten = rnd() < 0.35
          wunsch.push(hinten ? 'Bremsen hinten schleifen' : 'Bremsen vorne quietschen')
          teil(hinten ? haB : vaB); if (rnd() < 0.6) teil(hinten ? haS : vaS)
          arbeit(`Bremsen ${hinten ? 'hinten' : 'vorne'} erneuern`, r2(zw(1, 1.8)))
          if (rnd() < 0.4) { teil('BFL-DOT4', 1); arbeit('Bremsflüssigkeit wechseln', 0.4) }
        }
        if (r === 'fahrwerk') { const t = gewichtet([{ v: ['KS-VA', 2, 'Koppelstangen vorne erneuern', 0.8, 'Klappern vorne'], w: 5 }, { v: ['QL-VA', 1, 'Querlenker vorne erneuern', 1.5, 'Poltern Vorderachse'], w: 3 }, { v: ['SPK', 2, 'Spurstangenköpfe erneuern', 1.0, 'Spiel in der Lenkung'], w: 2 }, { v: ['RL-VA', 1, 'Radlager vorne erneuern', 1.6, 'Brummen beim Fahren'], w: 2 }, { v: ['SD-VA', 2, 'Stoßdämpfer vorne erneuern', 2.2, 'Stoßdämpfer undicht'], w: 2 }, { v: ['FED-VA', 1, 'Fahrwerksfeder vorne erneuern', 1.2, 'Feder gebrochen'], w: 2 }]).v; wunsch.push(t[4]); teil(t[0], t[1]); arbeit(t[2], t[3]); if (rnd() < 0.5) fest('AW-VERMESS') }
        if (r === 'auspuff') { wunsch.push('Auspuff laut'); teil(rnd() < 0.5 ? 'MSD' : 'ESD'); teil('ABG-HALT', ganz(1, 2)); arbeit('Abgasanlage instand gesetzt', r2(zw(0.8, 1.5))) }
        if (r === 'diagnose') { wunsch.push(wahl(['Motorkontrollleuchte an', 'Ruckelt beim Anfahren', 'Fehlermeldung im Display', 'Klappergeräusch'])); arbeit('Fehlerspeicher ausgelesen, Fehlersuche', r2(zw(0.5, 1.5))); if (rnd() < 0.35) teil(wahl(['KRR', 'LM-H7', 'KM-G13']), 1) }
        if (r === 'batterie' && m.bat) { wunsch.push('Springt nicht an'); teil(m.bat); arbeit('Batterie getauscht, codiert', 0.4); f.batt = jahr(e.datum) }
        if (r === 'licht') { wunsch.push('Licht defekt'); teil(rnd() < 0.7 ? 'LM-H7' : 'LM-H4', ganz(1, 2)); arbeit('Leuchtmittel getauscht, Scheinwerfer eingestellt', 0.3) }
        if (r === 'wischer') { wunsch.push('Wischer schmieren'); teil('WB-SATZ'); if (rnd() < 0.4) teil('WB-HECK'); arbeit('Wischerblätter getauscht', 0.2) }
        if (r === 'klima') { wunsch.push('Klima kühlt schwach'); fest('AW-KLIMA') }
        if (r === 'zahnriemen' && f.zrKm != null) { wunsch.push('Zahnriemen fällig'); teil('ZR-SATZ'); teil('KM-G13', 4); arbeit('Zahnriemen mit Wasserpumpe erneuert', r2(zw(3, 4.5))); f.zrKm = 0 }
        if (r === 'gluehkerzen') { wunsch.push('Startet schlecht bei Kälte'); teil('GLK', 4); arbeit('Glühkerzen erneuert', r2(zw(1, 1.8))) }
        if (r === 'riemen') { wunsch.push('Quietschen beim Kaltstart'); teil('KRR'); arbeit('Keilrippenriemen erneuert', 0.8) }
        if (r === 'vermessung') { wunsch.push('Zieht nach rechts'); fest('AW-VERMESS') }
        if (!pos.length) { wunsch.push('Durchsicht'); arbeit('Sichtprüfung, Probefahrt', 0.5) }
      }
      // km-basierte Bremsen bei Inspektion
      if (e.art === 'insp' && f.km - f.vaKm > 55000 && rnd() < 0.8) { teil(vaB); if (rnd() < 0.6) teil(vaS); arbeit('Bremsen vorne erneuern', r2(zw(1, 1.6))); f.vaKm = f.km; wunsch.push('Bremsen vorne verschlissen') }
      if (e.art === 'insp' && f.km - f.haKm > 85000 && rnd() < 0.7) { teil(haB); arbeit('Bremsbeläge hinten erneuern', r2(zw(0.8, 1.2))); f.haKm = f.km }
      if (e.art === 'insp' && f.zrKm != null && f.km - f.zrKm > 120000 && rnd() < 0.6) { teil('ZR-SATZ'); teil('KM-G13', 4); arbeit('Zahnriemen mit Wasserpumpe erneuert', r2(zw(3, 4.5))); f.zrKm = f.km; wunsch.push('Zahnriemen fällig') }
      if (e.art === 'insp' && f.m.bat && jahr(e.datum) - f.batt >= 6 && rnd() < 0.35) { teil(f.m.bat); arbeit('Batterie getauscht, codiert', 0.4); f.batt = jahr(e.datum) }
      return { pos, wunsch: [...new Set(wunsch)].join(', ') }
    }

    const preis = (p, j, k) => {
      if (p.arbeit) return { preis: STUNDE[j], ek: null, bez: p.arbeit, einheit: 'Std', artikel: null }
      const a = A[p.nr]
      if (p.hu) { const ek = r2(118 * INFL[j]); return { preis: r2(ek * 1.2), ek, bez: 'Hauptuntersuchung (HU) inkl. AU – DEKRA', einheit: 'pausch.', artikel: a } }
      if (FEST[p.nr]) return { preis: festVk(p.nr, j), ek: null, bez: a.bez, einheit: a.einh, artikel: a }
      const ek = r2(a.ek * INFL[j])
      return { preis: r2(ek * (k.gewerbe ? 1.22 : AUFSCHLAG)), ek, bez: a.bez, einheit: a.einh, artikel: a }
    }

    let tagNr = 0
    for (const t of tage) {
      const d = D(t)
      const j = jahr(d)
      let sql = setHeute(d)
      tagNr++
      if (tagNr % 20 === 0) { await new Promise((r) => setTimeout(r, 0)); status(`Erzeuge Werkstattalltag … ${d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })} (${Math.round(100 * (d - START) / (ENDE - START))} %)`) }

      // Monatswechsel: Stundensatz/Festpreise im Januar, DEKRA-Sammelrechnung des Vormonats
      const mk = t.slice(0, 7)
      if (mk !== letzterMonat) {
        if (letzterMonat && huMonat.has(letzterMonat)) {
          const liste = huMonat.get(letzterMonat)
          const weId = uuid()
          const netto = r2(liste.reduce((x, y) => x + y.ek, 0))
          sql += `insert into wareneingang (id, lieferant_id, rechnung_lieferant_nr, datum, beleg_netto, beleg_ust, beleg_brutto, faellig_am, notiz) values ('${weId}', '${LIEF.pruefId}', 'DEKRA-${letzterMonat}', '${t}', ${netto}, ${r2(netto * 0.19)}, ${r2(netto * 1.19)}, '${iso(plus(d, 14))}', 'HU-Sammelrechnung ${letzterMonat} (${liste.length} Prüfungen)');
insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto, bemerkung) values ${liste.map((h, i) => werte([weId, i + 1, A['HU-FREMD'].id, 1, h.ek, `HU+AU ${h.kz}`])).join(',')};
select wareneingang_buchen('${weId}');
update hu_pruefung set wareneingang_id = '${weId}' where sammelrechnung_nr = 'DEKRA-${letzterMonat}';\n`
        }
        if (t.slice(5, 7) === '01' && j > J0) {
          sql += `update firma set stundensatz_netto = ${STUNDE[j]};\n` + Object.keys(FEST).map((nr) => `update artikel set vk_netto = ${festVk(nr, j)} where id = '${A[nr].id}';`).join('\n') + '\n'
        }
        letzterMonat = mk
      }

      // Kunden, die heute erstmals kommen, anlegen
      const heute = proTag.get(t)
      const auftraege = []
      for (const e of heute) {
        const f = e.f
        const k = f.kunde
        if (!f.aktiv) continue
        if (e.art === 'neuwagen') {
          f.aktiv = false
          sql += `update fahrzeug set aktiv = false, notiz = 'verkauft' where id = '${f.id}';\n`
          const alt = einlagerungen.get(f.id)
          if (alt) { sql += `update reifeneinlagerung set status = 'ausgelagert', ausgelagert_am = '${t}', zustand_notiz = 'Fahrzeug verkauft, Reifen mitgegeben' where id = '${alt.id}';\n`; freiePlaetze.push(alt.platz); einlagerungen.delete(f.id) }
          const n = neuesFahrzeug(k, d, k.gewerbe)
          n.neuAngelegt = false
          continue
        }
        if (!k.erstellt) {
          sql += `insert into kunde (id, typ, anrede, vorname, nachname, firmenname, strasse, plz, ort, mobil, telefon, email, zahlungsziel_tage, erstellt_am) values ${werte([k.id, k.gewerbe ? 'gewerbe' : 'privat', k.gewerbe ? null : k.anrede, k.vorname, k.nachname, k.firmenname, k.strasse, k.plz, k.ort, k.mobil, k.telefon, k.email, k.gewerbe ? 21 : null, `${t} 09:00`])};\n`
          k.erstellt = true
        }
        if (!f.angelegt) {
          sql += `insert into fahrzeug (id, kunde_id, kennzeichen, fin, marke, modell, kraftstoff, erstzulassung, naechste_hu, km_stand, km_datum, erstellt_am) values ${werte([f.id, k.id, f.kz, f.fin, f.m.marke, f.m.modell, { b: 'Benzin', d: 'Diesel', h: 'Hybrid', e: 'Elektro' }[f.m.antrieb], iso(f.ez), iso(f.hu), f.km, t, `${t} 09:00`])};\n`
          f.angelegt = true
        }
        f.km = Math.round(f.km + ((d - (f.kmStand || f.ab)) / tag) * f.kmTag)
        f.kmStand = d
        // gleiche Fahrzeuge am selben Tag zusammenfassen
        let a = auftraege.find((x) => x.f === f)
        if (!a) { a = { id: uuid(), f, k, pos: [], wunsch: [], hu: false, reifen: null }; auftraege.push(a) }
        const { pos, wunsch } = posFuer(e, f, j)
        a.pos.push(...pos)
        if (wunsch) a.wunsch.push(wunsch)
        if (e.art === 'insp') f.letzteInsp = d
        if (e.art === 'hu') a.hu = true
        if (e.art === 'reifen' && f.lagern) a.reifen = e.saison
      }

      let uhr = 7 * 60 + ganz(25, 45)       // Arbeitsuhr des Tages (Minuten ab 0 Uhr)
      for (const a of auftraege) {
        if (!a.pos.length) continue
        const { f, k } = a
        auftraegeGesamt++
        // Jede dritte Rechnung mit Kleinigkeit oder Mehraufwand von der Speisekarte (seed-speisekarte.sql). Ohne Zufall, damit alles andere gleich bleibt
        if (auftraegeGesamt % 3 === 0) { const [bez, std] = ZUSATZ[(auftraegeGesamt / 3) % ZUSATZ.length]; a.pos.push({ arbeit: bez, menge: std }) }
        const zeilen = []
        let arbeitswert = 0
        a.pos.forEach((p, i) => {
          const pr = preis(p, j, k)
          if (p.arbeit || pr.artikel?.kat === 'arbeit') arbeitswert += pr.preis * p.menge
          if (pr.artikel && pr.artikel.kat !== 'arbeit' && pr.artikel.kat !== 'gebuehr' && pr.artikel.kat !== 'fremdleistung') pr.artikel.bedarf += p.menge
          zeilen.push([a.id, i + 1, pr.artikel ? pr.artikel.id : null, pr.bez, r2(p.menge), pr.einheit, pr.preis, pr.ek, 19])
        })
        const annahme = `${t} ${String(ganz(7, 10)).padStart(2, '0')}:${String(ganz(0, 59)).padStart(2, '0')}`
        sql += `insert into auftrag (id, kunde_id, fahrzeug_id, km_stand, kundenwunsch, status, annahme_am, fertig_am, erstellt_am) values ${werte([a.id, k.id, f.id, f.km, a.wunsch.join('; ').slice(0, 300), 'fertig', annahme, `${t} ${String(ganz(11, 17)).padStart(2, '0')}:${String(ganz(0, 59)).padStart(2, '0')}`, annahme])};
insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz) values ${zeilen.map(werte).join(',')};
update fahrzeug set km_stand = ${f.km}, km_datum = '${t}' where id = '${f.id}';\n`
        // Zeiterfassung: meistens mitgestoppt, Ist-Zeit streut um die berechnete Zeit
        if (rnd() < 0.85) {
          const min = Math.max(10, Math.round(arbeitswert / STUNDE[j] * 60 * (rnd() < 0.08 ? zw(2.2, 3.6) : zw(0.75, 1.45))))   // ab und zu ein Problemfall (festgerostet, Teil falsch)
          const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
          const von = Math.min(uhr, 18 * 60), bis = Math.min(von + min, 23 * 60)
          sql += `insert into auftrag_zeit (auftrag_id, start, ende, erfasst_von) values ('${a.id}', '${t} ${hm(von)}', '${t} ${hm(bis)}', 'meister@kfz-muster.example');\n`
          uhr = bis + ganz(5, 20)
        }
        // Zahlung
        const sofort = k.zahlweise !== 'ueberweisung'
        const ziel = sofort ? t : iso(plus(d, k.gewerbe ? 21 : 14))
        sql += `select demo_abrechnen('${a.id}', '${ziel}');\n`
        let zahlTag
        const nie = k.saeumig && rnd() < 0.25
        if (sofort) zahlTag = d
        else if (k.saeumig) zahlTag = nie ? null : plus(d, ganz(30, 75))
        else zahlTag = plus(d, ganz(3, k.gewerbe ? 28 : 16))
        if (zahlTag) offeneZahlungen.push({ datum: zahlTag, auftragId: a.id, art: sofort ? k.zahlweise : 'ueberweisung' })
        if (!sofort && (k.saeumig)) mahnplan.push({ auftragId: a.id, ziel: D(ziel), bezahlt: zahlTag, gewerbe: k.gewerbe })
        // HU
        if (a.hu) {
          const ek = r2(118 * INFL[j])
          f.hu = plus(f.hu, 730)
          sql += `insert into hu_pruefung (pruefstelle, sammelrechnung_nr, pruefdatum, kennzeichen, fin, pruefart, bericht_nr, ek_netto, vk_netto, fahrzeug_id, kunde_id, auftrag_id, status) values ${werte(['DEKRA', `DEKRA-${mk}`, t, f.kz, f.fin, 'HU+AU', `PB-${ganz(100000, 999999)}`, ek, r2(ek * 1.2), f.id, k.id, a.id, 'berechnet'])};
update fahrzeug set naechste_hu = '${iso(f.hu)}' where id = '${f.id}';\n`
          if (!huMonat.has(mk)) huMonat.set(mk, [])
          huMonat.get(mk).push({ ek, kz: f.kz })
        }
        // Reifenhotel: eingelagerten Satz rausgeben, den abmontierten einlagern
        if (a.reifen) {
          const alt = einlagerungen.get(f.id)
          const platz = alt?.platz || freiePlaetze.shift() || `R13-${String(++zusatzPlatz).padStart(3, '0')}`
          if (alt) sql += `update reifeneinlagerung set status = 'ausgelagert', ausgelagert_am = '${t}' where id = '${alt.id}';\n`
          const abmontiert = a.reifen === 'winter' ? 'sommer' : 'winter'
          const satz = f.saetze[abmontiert]
          satz.profil = Math.max(1.8, satz.profil - zw(0.9, 1.8))
          const p = [satz.profil, satz.profil - zw(0, 0.3), satz.profil - zw(0.1, 0.8), satz.profil - zw(0, 0.6)].map((x) => Math.round(Math.max(1.6, x) * 10) / 10)
          const id = uuid()
          sql += `insert into reifeneinlagerung (id, kunde_id, fahrzeug_id, lagerplatz, saison, hersteller, profil, dimension, li_si, dot, profil_vl, profil_vr, profil_hl, profil_hr, mit_felge, eingelagert_am, preis_saison_netto) values ${werte([id, k.id, f.id, platz, abmontiert, wahl(['Continental', 'Michelin', 'Bridgestone', 'Goodyear', 'Hankook']), abmontiert === 'winter' ? 'WinterContact' : 'PremiumContact', f.m.dim, f.m.dim.endsWith('C') ? '109/107T' : '91H', satz.dot, ...p, rnd() < 0.7, t, festVk('AW-EINLAG', j)])};\n`
          einlagerungen.set(f.id, { id, platz })
        }
      }

      // Zahlungseingänge von heute
      for (let i = offeneZahlungen.length - 1; i >= 0; i--) {
        const z = offeneZahlungen[i]
        if (z.datum <= d) {
          sql += `insert into zahlung (rechnung_id, betrag, datum, art) select id, summe_brutto - coalesce((select sum(betrag) from zahlung where rechnung_id = r.id), 0), '${t}', '${z.art}' from rechnung r where auftrag_id = '${z.auftragId}' and typ = 'rechnung' and status = 'festgeschrieben' and not exists (select 1 from rechnung s where s.storno_von_id = r.id) and summe_brutto > coalesce((select sum(betrag) from zahlung where rechnung_id = r.id), 0);\n`
          offeneZahlungen.splice(i, 1)
        }
      }
      // Mahnungen
      for (const m of mahnplan) {
        for (const [stufe, nach] of [[1, 7], [2, 21], [3, 35]]) {
          const md = naechsterOffen(plus(m.ziel, nach))
          if (iso(md) === t && (!m.bezahlt || m.bezahlt > md)) {
            const geb = stufe === 1 ? 0 : m.gewerbe ? 0 : stufe === 2 ? 2.5 : 5
            const pausch = m.gewerbe && stufe === 2 ? 40 : 0
            sql += `insert into mahnung (rechnung_id, stufe, datum, offen, gebuehr, pauschale, zinsen, zinssatz, frist_bis, text) select id, ${stufe}, '${t}', summe_brutto, ${geb}, ${pausch}, 0, ${m.gewerbe ? 10.52 : 6.52}, '${iso(plus(md, 10))}', '${['', 'Zahlungserinnerung', 'Mahnung', 'Letzte Mahnung'][stufe]}' from rechnung r where auftrag_id = '${m.auftragId}' and typ = 'rechnung' and not exists (select 1 from rechnung s where s.storno_von_id = r.id) limit 1;\n`
          }
        }
      }
      // gelegentlich Storno (falscher Preis/Kunde) mit neuer Rechnung
      if (rnd() < 0.012 && auftraege.length) {
        const a = auftraege[0]
        sql += `select demo_storno_neu('${a.id}');\n`
      }

      // Inventur zum Jahresende (letzter Arbeitstag vor Weihnachten)
      if (t.slice(5) >= '12-20' && t.slice(5) <= '12-23' && !feiertage.has(`${j}-12-INV`)) {
        feiertage.add(`${j}-12-INV`)
        const invId = uuid()
        // Fehlmengen hier festlegen und mitrechnen: Sonst bestellt der Einkauf zu wenig und der Aufbau bricht mit „Nicht genug Lagerbestand“ ab
        const diffs = []
        for (const a of Object.values(A)) {
          if (!a.lief || a.bestand - a.bedarf < 1 || rnd() >= 0.12) continue
          const diff = rnd() < 0.7 ? -1 : 1
          diffs.push(`('${a.id}'::uuid, ${diff})`); a.bestand += diff
        }
        const werte0 = diffs.join(',') || "(null::uuid, 0)"
        sql += `insert into inventur (id, bezeichnung, stichtag) values ('${invId}', 'Inventur ${j}', '${t}');
insert into inventur_position (inventur_id, artikel_id, soll, ist) select '${invId}', l.id, l.bestand, greatest(0, l.bestand + coalesce(d.diff, 0)) from v_lagerbestand l left join (values ${werte0}) d(id, diff) on d.id = l.id where l.bestand > 0;
select inventur_buchen('${invId}');\n`
      }

      // Einkauf: vor dem Tag Bestand prüfen (Wareneingang am Morgen, wenn nötig)
      const bestellung = {}
      for (const a of Object.values(A)) {
        if (!a.lief || a.lief === 'pruef' || ['arbeit', 'gebuehr', 'fremdleistung'].includes(a.kat)) continue
        const fehl = a.bestand - a.bedarf
        if (fehl < a.mind || (a.kat === 'reifen' && fehl < 0)) {
          const menge = Math.max(a.pack || 1, Math.ceil((a.mind - fehl + (a.pack || 1)) / (a.pack || 1)) * (a.pack || 1))
          ;(bestellung[a.lief] ||= []).push({ a, menge: a.kat === 'reifen' ? Math.max(4, -fehl) : menge })
        }
      }
      let wesql = ''
      for (const [lief, liste] of Object.entries(bestellung)) {
        const weId = uuid()
        const netto = r2(liste.reduce((x, p) => x + p.menge * r2(p.a.ek * INFL[j]), 0))
        wesql += `insert into wareneingang (id, lieferant_id, lieferschein_nr, rechnung_lieferant_nr, datum, beleg_netto, beleg_ust, beleg_brutto, faellig_am) values ('${weId}', '${LIEF[lief + 'Id']}', 'LS-${ganz(100000, 999999)}', '${lief.slice(0, 2).toUpperCase()}-${j}-${String((liefNr[lief] = (liefNr[lief] || 0) + 1)).padStart(5, '0')}', '${t}', ${netto}, ${r2(netto * 0.19)}, ${r2(netto * 1.19)}, '${iso(plus(d, 30))}');
insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values ${liste.map((p, i) => werte([weId, i + 1, p.a.id, p.menge, r2(p.a.ek * INFL[j])])).join(',')};
select wareneingang_buchen('${weId}');\n`
        for (const p of liste) p.a.bestand += p.menge
      }
      for (const a of Object.values(A)) { a.bestand -= a.bedarf; a.bedarf = 0 }
      await db.exec(wesql + sql)
    }

    // Restliche Zahlungen bis heute (Überweisungen, die noch kommen, bleiben offen)
    status(`Fertig: ${auftraegeGesamt} Aufträge im letzten Jahr – räume auf …`)
    return { auftraege: auftraegeGesamt, kunden: kunden.filter((k) => k.erstellt).length }
  } finally {
    await db.exec(`select set_config('demo.heute', '', false);`)
    for (const f of funcs) await db.exec(f.def)
    for (const c of defaults) await db.exec(`alter table "${c.table_name}" alter column "${c.column_name}" set default ${c.column_default}`)
    await db.exec(`drop function if exists demo_abrechnen(uuid, date); drop function if exists demo_storno_neu(uuid); drop function if exists demo_jetzt(); drop function if exists demo_heute();`)
  }
}

/** Hilfsfunktionen nur während der Erzeugung */
export const HILFSFUNKTIONEN = `
create or replace function demo_abrechnen(p_auftrag uuid, p_ziel date) returns void language plpgsql as $$
declare r uuid;
begin
  r := rechnung_aus_auftrag(p_auftrag);
  update rechnung set zahlungsziel = p_ziel where id = r;
  perform rechnung_festschreiben(r);
end $$;
create or replace function demo_storno_neu(p_auftrag uuid) returns void language plpgsql as $$
declare r uuid; z numeric;
begin
  select id into r from rechnung x where auftrag_id = p_auftrag and typ = 'rechnung' and status = 'festgeschrieben'
    and not exists (select 1 from rechnung s where s.storno_von_id = x.id) limit 1;
  if r is null then return; end if;
  select coalesce(sum(betrag), 0) into z from zahlung where rechnung_id = r;
  if z <> 0 then return; end if;            -- nur unbezahlte Rechnungen korrigieren
  perform rechnung_stornieren(r, 'Rechnung korrigiert (Preis/Position)');
  perform demo_abrechnen(p_auftrag, demo_heute());
end $$;`
