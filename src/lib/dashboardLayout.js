export const MODULES = { tag:'Tagescockpit', zahlen:'Kennzahlen', trend:'Jahresverlauf', auftraege:'Offene Aufträge', rechnungen:'Überfällige Rechnungen', skonto:'Skonto', reifen:'Reifenangebote', lager:'Nachbestellen', hu:'HU-Erinnerungen', qualitaet:'Qualitätsziele heute' }
export const PRESETS = { standard:['auftraege','rechnungen','tag','trend','zahlen','hu','lager'], unternehmer:['tag','zahlen','trend','rechnungen','lager','skonto'], werkstatt:['auftraege','lager','tag','hu','reifen'], buero:['rechnungen','skonto','hu','auftraege','zahlen','reifen'] }
export function normalizeLayout(value) {
  if (!Array.isArray(value)) return [...PRESETS.standard]
  return [...new Set(value.filter(x=>typeof x==='string' && Object.hasOwn(MODULES,x)))]
}
export function moveModule(layout,id,delta) {
  const next=normalizeLayout(layout), i=next.indexOf(id), j=i+delta
  if(i<0 || !Number.isInteger(j) || j<0 || j>=next.length) return next
  ;[next[i],next[j]]=[next[j],next[i]]
  return next
}
export function readLayout(storage,key) {
  try { return normalizeLayout(JSON.parse(storage.getItem(key))) } catch { return normalizeLayout(null) }
}
