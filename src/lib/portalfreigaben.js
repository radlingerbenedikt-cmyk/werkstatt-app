export function freigabeStatus(f, jetzt = Date.now()) {
  if (f.status === 'offen') return Date.parse(f.gueltig_bis) < jetzt ? 'Abgelaufen' : 'Offen'
  return ({freigegeben:'Freigegeben',abgelehnt:'Abgelehnt',zurueckgezogen:'Zurückgezogen'})[f.status] || 'Unbekannt'
}
