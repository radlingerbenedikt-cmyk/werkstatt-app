import { Btn, Modal } from './ui'
import { sucheKunden } from './lib/daten'
import { gleicheKunden, nummerKern } from './lib/doppelkunde'

/** Kunden, die derselbe sein können: [{ kunde, grund }] */
export async function aehnlicheKunden(f) {
  const suchen = [f.nachname, f.firmenname, f.email, nummerKern(f.telefon), nummerKern(f.mobil)].filter((t) => t?.trim())
  const l = (await Promise.all(suchen.map((t) => sucheKunden(t.trim(), 100)))).flat()
  return gleicheKunden([...new Map(l.map((k) => [k.id, k])).values()], f)
}

export default function DoppelKunde({ treffer, busy, onZurueck, onTrotzdem, onNehmen }) {
  return (
    <Modal title="Diesen Kunden gibt es vielleicht schon" eingaben={false} onClose={onZurueck}
      footer={<><Btn onClick={onZurueck}>Zurück</Btn><Btn onClick={onTrotzdem} disabled={busy}>Trotzdem neu anlegen</Btn></>}>
      {treffer.slice(0, 8).map(({ kunde: k, grund }) => <div key={k.id} className="treffer-zeile">
        <div><b>{k.anzeigename}</b> <span className="muted">{k.kundennr}</span><div className="muted">{[grund, [k.plz, k.ort].filter(Boolean).join(' '), k.mobil || k.telefon].filter(Boolean).join(' · ')}</div></div>
        <Btn variant="primary" onClick={() => onNehmen(k)}>Diesen nehmen</Btn></div>)}
    </Modal>
  )
}
