const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function fahrzeugCode(id) {
  if (!UUID.test(id)) throw new Error('Ungültige Fahrzeug-ID')
  return `werkstatt:fz:${id.toLowerCase()}`
}
export function leseFahrzeugCode(code) {
  const m = /^werkstatt:fz:([0-9a-f-]{36})$/i.exec(String(code || '').trim())
  return m && UUID.test(m[1]) ? m[1].toLowerCase() : null
}
const zeit = d => { const x = new Date(d); if (!Number.isFinite(x.getTime())) throw new Error('Ungültiger Termin'); return x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/, 'Z') }
export function kalenderDatei({ id, termin, dauer_min }, jetzt = new Date()) {
  if (!UUID.test(id) || !termin || !Number.isInteger(dauer_min) || dauer_min < 1 || dauer_min > 1440) throw new Error('Termin oder Dauer ungültig')
  const start = new Date(termin), ende = new Date(start.getTime()+dauer_min*60000)
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Workshop OS//Termin//DE','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${id.toLowerCase()}@workshop-os`, `DTSTAMP:${zeit(jetzt)}`,`DTSTART:${zeit(start)}`,`DTEND:${zeit(ende)}`,'SUMMARY:Werkstatttermin','CLASS:PRIVATE','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
