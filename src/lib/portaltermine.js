export const terminStatus = s => ({neu:'Angefragt – Bestätigung ausstehend',bestaetigt:'Bestätigt',abgelehnt:'Abgelehnt'})[s] || 'Status unbekannt'
export function portalTerminArgumente(token, kennzeichen, wahl, start, notiz, slots) {
 if (!token || !kennzeichen || !wahl?.id || !['leistung','aktion'].includes(wahl.art) || !Array.isArray(slots) || !slots.includes(start) || !Number.isFinite(Date.parse(start))) throw new Error('Bitte Fahrzeug, Leistung und freie Uhrzeit wählen.')
 return {p_token:token,p_kennzeichen:kennzeichen,p_start:start,p_leistung:wahl.art==='leistung'?wahl.id:null,p_aktion:wahl.art==='aktion'?wahl.id:null,p_notiz:String(notiz||'').trim().slice(0,500)}
}
