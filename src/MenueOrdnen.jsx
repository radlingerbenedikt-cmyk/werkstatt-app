import { Btn, Card } from './ui'
import { OrdnenListe } from './OrdnenWerkzeug'
import { ordnungSetzen, useOrdnungStand } from './ordnungStand'
import { menueFest, menueKurz, menueOrdnen } from './lib/ordnung'
import { NAV, UNTEN, navFuer, untenStandard } from './lib/menue'
import { ROLLEN, rolleAusRechten } from './lib/rollen'
import { useRechte } from './Rechte'

/** Einstellungen → Menü: Reihenfolge, Gruppen, Ausblenden und die vier Punkte unten am Handy */
export default function MenueOrdnen() {
  const stand = useOrdnungStand(), m = stand.menue, kurz = menueKurz(stand), darf = useRechte()
  const darfHin = new Set(navFuer(darf).flatMap((g) => g.links.map(([p]) => p)))
  const voll = menueOrdnen(NAV, m, true), weg = m?.weg || [], unten = m?.unten?.length === 4 ? m.unten : untenStandard(darf, stand) || UNTEN.map(([p]) => p)
  const setzen = (neu) => ordnungSetzen((s) => ({ ...s, ansicht: menueKurz(s) ? 'kurz' : 'voll', menue: { gruppen: Object.fromEntries(voll.map((g) => [g.gruppe || '', g.links.map(([p]) => p)])), weg, unten: m?.unten || [], ...neu } }))
  const versetzt = (id, ziel, nach, gruppe) => {
    const neu = Object.fromEntries(voll.map((g) => [g.gruppe || '', g.links.map(([p]) => p).filter((p) => p !== id)]))
    const g = gruppe ?? Object.keys(neu).find((k) => neu[k].includes(ziel))
    if (!neu[g]) return
    const i = neu[g].indexOf(ziel); neu[g].splice(i < 0 ? neu[g].length : i + (nach ? 1 : 0), 0, id)
    setzen({ gruppen: neu })
  }
  const gruppen = voll.map((g) => ({ name: g.gruppe || '', titel: g.gruppe || 'Täglich', liste: g.links.filter(([p]) => darfHin.has(p)).map(([p, , name]) => ({ id: p, name, fest: menueFest(p), weg: weg.includes(p) })) }))
  const wahl = gruppen.flatMap((g) => g.liste)
  return (
    <Card title="Menü ordnen" actions={m && <Btn className="small" onClick={() => ordnungSetzen((s) => ({ ...s, ansicht: kurz ? 'kurz' : 'voll', menue: null }))}>Ursprüngliche Ordnung</Btn>}>
      <label className="field" style={{ maxWidth: 320, marginBottom: 14 }}><span>Ansicht für</span>
        <select value={ROLLEN[stand.rolle] ? stand.rolle : ''} onChange={(e) => ordnungSetzen((s) => ({ ...s, rolle: e.target.value }))}>
          <option value="">Automatisch ({ROLLEN[rolleAusRechten(darf)].name})</option>{Object.entries(ROLLEN).map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select></label>
      <p className="muted">Bestimmt, was du auf der Übersicht, im Menü und unten am Handy zuerst siehst. Rechte ändern sich dadurch nicht. Eine selbst gebaute Übersicht bleibt, wie sie ist.</p>
      <div className="reiter" role="group" aria-label="Art des Menüs">{[['kurz', 'Übersichtlich'], ['voll', 'Ausführlich']].map(([k, n]) => <button key={k} type="button" className={kurz === (k === 'kurz') ? 'an' : ''} aria-pressed={kurz === (k === 'kurz')} onClick={() => ordnungSetzen((s) => ({ ...s, ansicht: k }))}>{n}</button>)}</div>
      {kurz ? <p className="muted">Fünf Bereiche mit wenigen Punkten. Verwandte Seiten stehen oben als Reiter. Im ausführlichen Menü steht jede Seite einzeln, und du kannst sie selbst ordnen und ausblenden. Gilt für dein Konto, auf PC und Handy.</p> : <>
      <p className="muted">Am Griff ziehen oder mit den Pfeilen verschieben, auch in eine andere Gruppe. Ohne Haken verschwindet der Punkt aus dem Menü; über die Suche bleibt die Seite erreichbar. Gilt für dein Konto, auf PC und Handy.</p>
      <OrdnenListe gruppen={gruppen} versetzt={versetzt} umschalten={(id, aus) => setzen({ weg: aus ? [...weg, id] : weg.filter((p) => p !== id) })} /></>}
      <h3>Unten am Handy</h3>
      <div className="form">{unten.map((p, i) => <label key={i} className="field"><span>Platz {i + 1}</span>
        <select value={p} onChange={(e) => setzen({ unten: unten.map((x, j) => (j === i ? e.target.value : x === e.target.value ? p : x)) })}>
          {!wahl.some((x) => x.id === p) && <option value={p}>{UNTEN.find(([u]) => u === p)?.[2] || 'Stempeluhr'}</option>}{wahl.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}</div>
    </Card>
  )
}
