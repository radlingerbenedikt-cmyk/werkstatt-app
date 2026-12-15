import { isoDatum } from './format.js'
export function leitstand(auftraege, zeiten, jetzt = new Date()) {
  const tag = isoDatum(jetzt), t = +jetzt
  const zeit = new Map(zeiten.map(z => [z.auftrag_id,z]))
  const liste = auftraege.map(a => {
    const z = zeit.get(a.id), ist = Math.max(0, Number(z?.minuten)||0)
    const soll = Number(a.dauer_min)||0
    const aktiv = a.status !== 'fertig'
    const heute = !!a.termin && isoDatum(new Date(a.termin)) === tag
    const ueber = aktiv && !!a.termin && +new Date(a.termin)+soll*60000 < t
    return {...a, ist, soll, heute, ueber, laeuft: !!z?.laeuft_seit, rest: aktiv ? Math.max(0,soll-ist):0, zeitUeber: aktiv && ist>soll}
  })
  return {liste, offen: liste.filter(a=>a.status!=='fertig').length, fertig:liste.filter(a=>a.status==='fertig').length, heute:liste.filter(a=>a.heute&&a.status!=='fertig').length, rest:liste.reduce((s,a)=>s+a.rest,0), ueber:liste.filter(a=>a.ueber).length}
}
