// Heuristische Gruppierung ganzer Aufträge, keine Aufteilung gemischter Rechnungen.
export function dienstleistung(text) {
 const t=String(text||'').toLowerCase()
 const regeln=[['Ölwechsel',/ölwechsel|motoröl|oelwechsel/],['Reifenservice',/reifen|räderwechsel|radwechsel|wuchten/],['Bremsen',/brems/],['Inspektion',/inspektion|wartung|kundendienst/],['Diagnose',/diagnos|fehlersuche/],['Fahrwerk',/fahrwerk|stoßdämpfer|querlenker/],['HU/AU',/\bhu\b|\bau\b|hauptuntersuchung|tüv/]]
 const treffer=regeln.filter(([,r])=>r.test(t))
 return treffer.length>1?'Gemischt':treffer[0]?.[0]||'Nicht zugeordnet'
}
