import { NUR_SCHEIN, scheinDaten } from './scheinfelder.js'
const text = v => typeof v === 'string' ? v.trim() : ''
const kz = v => text(v).toUpperCase().replace(/[\s-]/g, '')
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v
const ZIEL = {halter_nachname:'nachname',halter_vorname:'vorname',halter_firma:'firmenname',strasse:'strasse',plz:'plz',ort:'ort',kennzeichen:'kennzeichen',fin:'fin',hsn:'hsn',tsn:'tsn',marke:'marke',modell:'modell',erstzulassung:'erstzulassung',naechste_hu:'naechste_hu',kraftstoff:'kraftstoff'}
export const SCHEIN_NAMEN = {vorname:'Vorname',nachname:'Nachname',firmenname:'Firma',strasse:'Straße',plz:'PLZ',ort:'Ort',kennzeichen:'Kennzeichen',fin:'FIN',hsn:'HSN',tsn:'TSN',marke:'Marke',modell:'Modell',erstzulassung:'Erstzulassung',naechste_hu:'Nächste HU',kraftstoff:'Kraftstoff'}
export const scheinTreffer = (felder, liste) => liste.filter(f => (felder.fin && text(f.fin).toUpperCase()===felder.fin.toUpperCase()) || (felder.kennzeichen && kz(f.kennzeichen)===kz(felder.kennzeichen)))
/** unsicher: Rohfelder, die beim Lesen wackelig waren; kommen als Zielfelder zurück */
export function pruefeSchein(raw, liste = [], unsicher = []) {
  const r = raw || {}, warnungen = [], felder = {}
  for (const [k,z] of Object.entries(ZIEL)) {
    let v = text(r[k]); if (!v) continue
    if (['fin','kennzeichen','tsn'].includes(k)) v = v.toUpperCase()
    const valid = k==='fin' ? /^[A-HJ-NPR-Z0-9]{17}$/.test(v) : k==='hsn' ? /^\d{4}$/.test(v) : k==='tsn' ? /^[A-Z0-9]{3}$/.test(v) : k==='plz' ? /^\d{5}$/.test(v) : ['erstzulassung','naechste_hu'].includes(k) ? date(v) : v.length<=200
    if (!valid) {warnungen.push(`${z}: ungültiger Lesewert – manuell ergänzen`); continue}
    felder[z]=v
  }
  if (felder.firmenname) {delete felder.vorname; delete felder.nachname}
  const treffer=scheinTreffer(felder, liste)
  if (treffer.length>1) warnungen.push('Mehrere Bestandsfahrzeuge passen – manuell auswählen.')
  const halter = text(felder.firmenname || felder.nachname).toLowerCase()
  if (halter && treffer.length && treffer.every(f => f.kunde && !text(f.kunde.anzeigename).toLowerCase().includes(halter))) warnungen.push('Im Schein steht ein anderer Halter als beim hinterlegten Kunden. Wurde das Auto verkauft?')
  if (!felder.fin && !felder.kennzeichen) warnungen.push('Keine eindeutige Fahrzeugkennung erkannt.')
  Object.assign(felder, scheinDaten(r))   // P.1, F.1, 15.1 … heißen überall gleich
  return {felder,warnungen,treffer,unsicher:unsicher.map(k => NUR_SCHEIN.includes(k) ? k : ZIEL[k]).filter(k => felder[k])}
}
