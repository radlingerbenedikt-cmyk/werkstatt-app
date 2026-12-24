// Die wählbaren Skins. Farben und Formen stehen in src/skins.css, hier nur Name, Text und die Farben für die Vorschau.
// nurDunkel: Dieser Skin hat keine helle Fassung (die Liste steht für den ersten Aufbau auch in index.html).
export const SKINS = [
  { key: 'terminal', name: 'Altes Programm', text: 'Grüne Schrift auf Schwarz, der Standard', leiste: '#eff2f0', grund: '#f5f7f5', akzent: '#194729' },
  { key: 'nachtschicht', name: 'Nachtschicht', text: 'Petrol und Türkis', leiste: '#0b2a33', grund: '#eaf3f4', akzent: '#0b7a72' },
  { key: 'orange', name: 'Werkstatt-Orange', text: 'Dunkles Menü mit Orange', leiste: '#14181e', grund: '#f3f4f6', akzent: '#cc4c08' },
  { key: 'rennsport', name: 'Rennsportgrün', text: 'Dunkles Grün mit Messing', leiste: '#0f3325', grund: '#eef2ee', akzent: '#14593d' },
  { key: 'blaumann', name: 'Blaumann', text: 'Arbeitsblau, sachlich', leiste: '#1d3f7a', grund: '#edf1f7', akzent: '#1f57b8' },
  { key: 'signalgelb', name: 'Signalgelb', text: 'Schwarz und Gelb, harte Kanten', leiste: '#111111', grund: '#ececea', akzent: '#ffc800' },
  { key: 'oldtimer', name: 'Oldtimer', text: 'Weinrot auf Elfenbein', leiste: '#4a1420', grund: '#f3eee3', akzent: '#7d1f31' },
  { key: 'carbon', name: 'Carbon Rot', text: 'Schwarz und Rot, immer dunkel', leiste: '#000000', grund: '#0c0c0d', akzent: '#d8142a', nurDunkel: true },
  { key: 'klarlack', name: 'Klarlack', text: 'Weiß und Schwarz, schlicht', leiste: '#ffffff', grund: '#ffffff', akzent: '#161616' },
  { key: 'chiemsee', name: 'Chiemsee', text: 'Seeblau, runde Formen', leiste: '#d7eaf0', grund: '#e9f3f6', akzent: '#0b7285' },
  { key: 'klartext', name: 'Klartext', text: 'Große Schrift, starker Kontrast', leiste: '#000000', grund: '#ffffff', akzent: '#0038c7' },
  // Farben rechnet src/lib/firmenfarbe.js aus der gewählten Farbe, in skins.css steht das Ergebnis für die Vorgabe
  { key: 'firma', name: 'Eigene Firmenfarbe', text: 'Eine Farbe wählen, der Rest wird passend gemacht', leiste: '#242136', grund: '#f0eff5', akzent: '#7a4fb5' },
]
/** Unbekannte oder alte Werte ergeben den Standard */
export const skinVon = (key) => SKINS.find((s) => s.key === key) || SKINS[0]
