import { Btn, Card } from './ui'
import { OrdnenListe } from './OrdnenWerkzeug'
import { ordnungSetzen, useOrdnungStand } from './ordnungStand'
import { menueFest, menueOrdnen } from './lib/ordnung'
import { NAV, UNTEN, navFuer } from './lib/menue'
import { useRechte } from './Rechte'

/** Einstellungen → Menü: Reihenfolge, Gruppen, Ausblenden und die vier Punkte unten am Handy */
export default function MenueOrdnen() {
  const m = useOrdnungStand().menue, darf = useRechte()
  const darfHin = new Set(navFuer(darf).flatMap((g) => g.links.map(([p]) => p)))
  const voll = menueOrdnen(NAV, m, true), weg = m?.weg || [], unten = m?.unten?.length === 4 ? m.unten : UNTEN.map(([p]) => p)
  const setzen = (neu) => ordnungSetzen((s) => ({ ...s, menue: { gruppen: Object.fromEntries(voll.map((g) => [g.gruppe || '', g.links.map(([p]) => p)])), weg, unten: m?.unten || [], ...neu } }))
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
    <Card title="Menü ordnen" actions={m && <Btn className="small" onClick={() => ordnungSetzen((s) => ({ ...s, menue: null }))}>Ursprüngliche Ordnung</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Am Griff ziehen oder mit den Pfeilen verschieben, auch in eine andere Gruppe. Ohne Haken verschwindet der Punkt aus dem Menü; über die Suche bleibt die Seite erreichbar. Gilt für dein Konto, auf PC und Handy.</p>
      <OrdnenListe gruppen={gruppen} versetzt={versetzt} umschalten={(id, aus) => setzen({ weg: aus ? [...weg, id] : weg.filter((p) => p !== id) })} />
      <h3>Unten am Handy</h3>
      <div className="form">{unten.map((p, i) => <label key={i} className="field"><span>Platz {i + 1}</span>
        <select value={p} onChange={(e) => setzen({ unten: unten.map((x, j) => (j === i ? e.target.value : x === e.target.value ? p : x)) })}>
          {!wahl.some((x) => x.id === p) && <option value={p}>{UNTEN.find(([u]) => u === p)?.[2] || 'Stempeluhr'}</option>}{wahl.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}</div>
    </Card>
  )
}
