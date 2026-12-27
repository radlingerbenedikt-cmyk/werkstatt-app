import { useRef, useState } from 'react'
import { Btn, Card, useDialog } from './ui'
import Icon from './Icon'
import { bausteinRecht, darf } from './lib/rechte'
import { MODULES, PRESETS, artVon, groessenFuer, neueAnsicht, neueNotiz, schieben, setzen, vorlage } from './lib/dashboardLayout'
import { useZiehen } from './lib/ziehen'
import ZugSchild from './ZugSchild'

/** Übersicht selbst bauen: Bausteine hineinziehen, umsortieren, Größe wählen. Alles geht auch per Antippen und Tastatur. */
export default function DashboardUmbau({ stand, setStand, zeigen, fertig }) {
  const dialog = useDialog()
  const verlauf = useRef([])
  const [ansage, setAnsage] = useState('')
  const ansicht = stand.ansichten.find((a) => a.id === stand.aktiv)
  const l = ansicht.b
  const da = new Set(l.map((x) => x.id))
  const aendern = (f, text) => {
    verlauf.current = [...verlauf.current.slice(-29), stand]
    setStand(f); setAnsage(text || '')
  }
  const liste = (n, text) => n !== l && aendern((s) => ({ ...s, ansichten: s.ansichten.map((a) => (a.id === s.aktiv ? { ...a, b: n } : a)) }), text)
  const name = (id) => MODULES[artVon(id)]?.name
  const echt = (id) => (id === 'notiz' ? neueNotiz(l) : id)
  const [zug, ziehen] = useZiehen((id, ziel) => liste(setzen(l, echt(id), ziel.id, ziel.nach), `${name(echt(id))} eingefügt`))
  const zurueck = () => { const s = verlauf.current.pop(); if (s) { setStand(s); setAnsage('Rückgängig gemacht') } }
  const umbenennen = (n) => setStand((s) => ({ ...s, ansichten: s.ansichten.map((a) => (a.id === s.aktiv ? { ...a, name: n } : a)) }))
  const gruppen = [...new Set(Object.values(MODULES).map((m) => m.gruppe))]
  const ziel = zug?.ziel

  return (
    <div className="umbau">
      <Card title="Übersicht umbauen" className="umbau-auswahl" actions={<><Btn className="small" disabled={!verlauf.current.length} onClick={zurueck}>Rückgängig</Btn><Btn className="small" variant="primary" onClick={fertig}>Fertig</Btn></>}>
        <p className="muted">Baustein in die Übersicht ziehen oder antippen. Gespeichert wird automatisch, nur für dein Konto.</p>
        <div className="umbau-ansichten">
          <label className="field"><span>Ansicht</span><select value={stand.aktiv} onChange={(e) => setStand((s) => ({ ...s, aktiv: e.target.value }))}>{stand.ansichten.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label className="field"><span>Name</span><input value={ansicht.name} maxLength={40} onChange={(e) => umbenennen(e.target.value)} /></label>
          <label className="field"><span>Vorlage laden</span><select value="" onChange={async (e) => { const k = e.target.value; if (k !== 'leer' || await dialog.confirm('Alle Bausteine von der Übersicht nehmen?', { title: 'Leere Übersicht', ok: 'Leeren' })) liste(vorlage(k), 'Vorlage geladen') }}><option value="">Auswählen …</option>{Object.entries(PRESETS).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <div className="actions">
            {stand.ansichten.length < 8 && <Btn className="small" onClick={() => aendern((s) => neueAnsicht(s, `Ansicht ${s.ansichten.length + 1}`, 'leer'), 'Neue Ansicht')}>+ Neue Ansicht</Btn>}
            {stand.ansichten.length > 1 && <Btn className="small" variant="danger" onClick={async () => { if (await dialog.confirm(`Ansicht „${ansicht.name}“ löschen?`, { ok: 'Löschen', danger: true })) aendern((s) => { const r = s.ansichten.filter((a) => a.id !== s.aktiv); return { ...s, aktiv: r[0].id, ansichten: r } }, 'Ansicht gelöscht') }}>Ansicht löschen</Btn>}
          </div>
        </div>
        {gruppen.map((g) => {
          const frei = Object.entries(MODULES).filter(([id, m]) => darf(bausteinRecht(id)) && m.gruppe === g && !da.has(id))
          return frei.length > 0 && <div key={g} className="umbau-gruppe"><h3>{g}</h3><div>
            {frei.map(([id, m]) => <button key={id} type="button" className="baustein" onPointerDown={(e) => e.pointerType !== 'touch' && ziehen(e, id, m.name)} onClick={() => liste(setzen(l, echt(id), null), `${m.name} hinzugefügt`)}><Icon name="griff" size={16} />{m.name}<b aria-hidden="true">+</b></button>)}
          </div></div>
        })}
      </Card>
      <div className="dash-raster umbau-raster" data-ziel-bereich="">
        {l.map((x, i) => (
          <section key={x.id} data-ziel={x.id} data-baustein={x.id} aria-label={name(x.id)}
            className={`g${x.g} ${x.id.startsWith('kz_') ? 'kz' : ''} ${zug?.id === x.id ? 'weg' : ''} ${ziel?.id === x.id && zug.id !== x.id ? (ziel.nach ? 'einf-nach' : 'einf-vor') : ''}`}>
            <div className="umbau-kopf" onPointerDown={(e) => !e.target.closest('button, select') && ziehen(e, x.id, name(x.id))}>
              <Icon name="griff" size={20} /><b>{name(x.id)}</b>
              <select aria-label={`Größe von ${name(x.id)}`} value={x.g} onChange={(e) => liste(l.map((y) => (y.id === x.id ? { ...y, g: Number(e.target.value) } : y)), 'Größe geändert')}>{groessenFuer(x.id).map(([g, n]) => <option key={g} value={g}>{n}</option>)}</select>
              <button type="button" aria-label={`${name(x.id)} nach vorne`} disabled={i === 0} onClick={() => liste(schieben(l, x.id, -1), `${name(x.id)} jetzt an Stelle ${i}`)}>↑</button>
              <button type="button" aria-label={`${name(x.id)} nach hinten`} disabled={i === l.length - 1} onClick={() => liste(schieben(l, x.id, 1), `${name(x.id)} jetzt an Stelle ${i + 2}`)}>↓</button>
              <button type="button" aria-label={`${name(x.id)} entfernen`} onClick={() => liste(l.filter((y) => y.id !== x.id), `${name(x.id)} entfernt`)}>✕</button>
            </div>
            <div className="umbau-inhalt" inert="" aria-hidden="true">{zeigen(x)}</div>
          </section>
        ))}
        <div data-ziel="ende" className={`umbau-ende ${ziel?.id === 'ende' ? 'ueber' : ''}`}>{l.length ? 'Hier ablegen: ans Ende' : 'Ziehe einen Baustein hierher oder tippe ihn an'}</div>
      </div>
      <ZugSchild zug={zug} />
      <p className="nur-vorlesen" role="status">{ansage}</p>
    </div>
  )
}
