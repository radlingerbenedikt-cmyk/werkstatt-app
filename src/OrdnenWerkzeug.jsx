import { Btn, Card, Modal } from './ui'
import Icon from './Icon'
import ZugSchild from './ZugSchild'
import { schritt, versetzen } from './lib/ordnung'
import { useZiehen } from './lib/ziehen'

const zeigen = (o, id, weg) => o.setzen(o.liste.map((x) => (x.id === id ? { ...x, weg } : x)))

/** Kopf über jedem Block beim Umbauen: ziehen, Breite, Pfeile, ausblenden */
export function Kopf({ o, x, ziehen }) {
  const s = o.liste.filter((y) => !y.weg), i = s.findIndex((y) => y.id === x.id)
  return (
    <div className="umbau-kopf" onPointerDown={(e) => !e.target.closest('button, select') && ziehen(e)}>
      <Icon name="griff" size={20} /><b>{x.name}</b>
      <select aria-label={`Breite von ${x.name}`} value={x.g || 12} onChange={(e) => o.setzen(o.liste.map((y) => (y.id === x.id ? { ...y, g: Number(e.target.value) } : y)))}><option value={6}>Halb</option><option value={12}>Ganz</option></select>
      <button type="button" aria-label={`${x.name} nach vorne`} disabled={i === 0} onClick={() => o.setzen(schritt(o.liste, x.id, -1))}>↑</button>
      <button type="button" aria-label={`${x.name} nach hinten`} disabled={i === s.length - 1} onClick={() => o.setzen(schritt(o.liste, x.id, 1))}>↓</button>
      {!x.fest && <button type="button" aria-label={`${x.name} ausblenden`} onClick={() => zeigen(o, x.id, true)}>✕</button>}
    </div>
  )
}

export function Leiste({ o, zug }) {
  const weg = o.liste.filter((x) => x.weg)
  return (
    <Card title="Seite umbauen" className="ordnen-leiste" actions={<>{o.eigen && <Btn className="small" onClick={o.zurueck}>Ursprüngliche Ordnung</Btn>}<Btn className="small" variant="primary" onClick={() => o.setUm(false)}>Umbauen beenden</Btn></>}>
      <p className="muted" style={{ margin: 0 }}>Blöcke am Griff ziehen oder mit den Pfeilen verschieben. Gilt für dein Konto, gespeichert wird von selbst.</p>
      {weg.length > 0 && <div className="umbau-gruppe"><h3>Ausgeblendet, antippen zum Einblenden</h3><div>{weg.map((x) => <button key={x.id} type="button" className="baustein" onClick={() => zeigen(o, x.id, false)}>+ {x.name}</button>)}</div></div>}
      <ZugSchild zug={zug} />
    </Card>
  )
}

/** Einfache Liste zum Ordnen. gruppen: [{ name, liste: [{ id, name, fest, weg }] }]; versetzt(id, zielId, nach, zielGruppe), umschalten(id, weg) */
export function OrdnenListe({ gruppen, versetzt, umschalten }) {
  const alle = gruppen.flatMap((g) => g.liste), name = (id) => alle.find((x) => x.id === id)?.name
  const [zug, ziehen] = useZiehen((id, ziel) => (ziel.id.startsWith('gruppe:') ? versetzt(id, null, false, ziel.id.slice(7)) : versetzt(id, ziel.id, ziel.nach)))
  const pfeil = (gi, i, d) => {      // am Rand der Gruppe weiter in die nächste
    const l = gruppen[gi].liste, id = l[i].id, n = l[i + d]
    if (n) return versetzt(id, n.id, d > 0)
    const g = gruppen[gi + d]; if (g) versetzt(id, d > 0 ? g.liste[0]?.id ?? null : null, false, g.name)
  }
  return (
    <div className="ordnen-liste" data-ziel-bereich="">
      {gruppen.map((g, gi) => <div key={g.name}>
        {gruppen.length > 1 && <h3 data-ziel={`gruppe:${g.name}`} className={zug?.ziel?.id === `gruppe:${g.name}` ? 'ueber' : ''}>{g.titel || g.name}</h3>}
        <ul>{g.liste.map((x, i) => (
          <li key={x.id} data-ziel={x.id} className={`${x.weg ? 'aus' : ''} ${zug?.id === x.id ? 'weg' : ''} ${zug?.ziel?.id === x.id && zug.id !== x.id ? (zug.ziel.nach ? 'einf-nach' : 'einf-vor') : ''}`}>
            <span className="ordnen-griff" onPointerDown={(e) => ziehen(e, x.id, name(x.id))}><Icon name="griff" size={20} /> {x.name}</span>
            <button type="button" aria-label={`${x.name} nach oben`} disabled={gi === 0 && i === 0} onClick={() => pfeil(gi, i, -1)}>↑</button>
            <button type="button" aria-label={`${x.name} nach unten`} disabled={gi === gruppen.length - 1 && i === g.liste.length - 1} onClick={() => pfeil(gi, i, 1)}>↓</button>
            <label><input type="checkbox" aria-label={`${x.name} zeigen`} checked={!x.weg} disabled={x.fest} onChange={(e) => umschalten(x.id, !e.target.checked)} /></label>
          </li>
        ))}</ul>
      </div>)}
      <ZugSchild zug={zug} />
    </div>
  )
}

export function ListeFenster({ o, titel, text }) {
  return (
    <Modal title={titel} onClose={() => o.setUm(false)} footer={<>{o.eigen && <Btn onClick={o.zurueck}>Ursprüngliche Ordnung</Btn>}<Btn variant="primary" onClick={() => o.setUm(false)}>Fertig</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>{text} Gilt für dein Konto, gespeichert wird von selbst.</p>
      <OrdnenListe gruppen={[{ name: '', liste: o.liste }]} versetzt={(id, ziel, nach) => o.setzen(versetzen(o.liste, id, ziel, nach))} umschalten={(id, weg) => zeigen(o, id, weg)} />
    </Modal>
  )
}
