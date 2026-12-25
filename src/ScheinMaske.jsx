import { useState } from 'react'
import { supabase, q } from './supabase'
import DatumEin from './DatumEin'
import { FotoKnopf } from './Annahme'
import { Btn, Loading, Modal, useAction, useLoad } from './ui'
import { useAendern } from './useAendern'
import Icon from './Icon'
import { datumPflicht, finHinweis, finKern, finPruefziffer } from './lib/eingabe'
import { pruefeSchein } from './lib/fahrzeugschein'
import { ALLE, LINKS, MITTE, NUR_SCHEIN, RECHTS } from './lib/scheinfelder'
import { scheinLaden, scheinSichern } from './lib/scheinspeicher'

/** Aufgeklappter Fahrzeugschein zum Ausfüllen. halterFest: Halter kommt vom Kunden und ist hier nur zu lesen */
export function ScheinMaske({ werte, setze, unsicher = [], halterFest }) {
  const feld = (f) => {
    const wackelt = unsicher.includes(f.k), fest = f.halter && halterFest
    if (f.k === 'firmenname' ? !werte.firmenname && (werte.nachname || fest) : f.k === 'nachname' ? !!werte.firmenname && !werte.nachname : f.k === 'vorname' && !!werte.firmenname && !werte.vorname) return null
    const p = { value: werte[f.k] ?? '', onChange: (e) => setze(f.k, e.target.value), 'aria-label': f.name, className: wackelt ? 'unsicher' : undefined, readOnly: fest || undefined, maxLength: f.max, inputMode: f.zahl ? 'decimal' : undefined }
    const hinweis = wackelt ? 'bitte prüfen' : f.k === 'fin' ? finHinweis(werte.fin) : ''
    return <label key={f.k} className={`zb-feld b${f.b} ${f.gross ? 'gross' : ''}`}>
      <span><b>{f.code}</b> {f.name}</span>
      {f.datum ? <DatumEin monat={f.datum === 'monat'} value={p.value} onChange={p.onChange} aria-label={f.name} className={p.className} /> : f.zeilen ? <textarea {...p} rows={f.zeilen} maxLength={500} /> : <input {...p} autoCapitalize={f.zahl ? undefined : 'characters'} />}
      {hinweis && <small>{hinweis}</small>}
    </label>
  }
  return <div className="zb">
    <section aria-label="Halter und HU"><h3>Fahrzeugschein</h3><p>Zulassungsbescheinigung Teil I, Abschrift</p><div className="zb-felder">{LINKS.map(feld)}</div></section>
    <section aria-label="Fahrzeug"><div className="zb-felder">{MITTE.map(feld)}</div></section>
    <section aria-label="Maße, Gewichte und Reifen"><div className="zb-felder">{RECHTS.map(feld)}</div></section>
  </div>
}

const AUTO = ['kennzeichen', 'fin', 'hsn', 'tsn', 'marke', 'modell', 'kraftstoff', 'erstzulassung', 'naechste_hu']
const HALTER = LINKS.filter((f) => f.halter).map((f) => f.k)
/** Schein eines gespeicherten Autos ansehen, ändern oder vom Foto füllen */
export function ScheinFenster({ fahrzeug, kunde, onClose, onSaved }) {
  const aendern = useAendern(fahrzeug), [run, busy] = useAction()
  const [neu, setNeu] = useState({}), [unsicher, setUnsicher] = useState([]), [hinweise, setHinweise] = useState([])
  const state = useLoad(() => scheinLaden(supabase, fahrzeug.id), [fahrzeug.id])
  const alt = { ...Object.fromEntries(AUTO.map((k) => [k, fahrzeug[k] ?? ''])), ...Object.fromEntries(HALTER.map((k) => [k, kunde?.[k] ?? ''])), ...state.data?.daten }
  const werte = { ...alt, ...neu }, geaendert = Object.keys(neu).filter((k) => !HALTER.includes(k) && String(neu[k]).trim() !== String(alt[k] ?? ''))
  const foto = (bild) => run(async () => {
    const { scheinLesen } = await import('./lib/schein-foto')
    const { roh, unsicher: u } = await scheinLesen(bild), r = pruefeSchein(roh, [], u), h = r.warnungen.filter((x) => !/Fahrzeugkennung/.test(x))
    if (fahrzeug.fin && r.felder.fin && finKern(r.felder.fin) !== finKern(fahrzeug.fin)) throw new Error(`Das ist der Schein von einem anderen Auto (FIN ${r.felder.fin}). Es wurde nichts übernommen.`)
    const name = kunde && (r.felder.firmenname || r.felder.nachname)
    if (name && !String(kunde.anzeigename || '').toLowerCase().includes(name.toLowerCase())) h.push(`Im Schein steht als Halter ${name}. Der Kunde hier bleibt unverändert.`)
    setNeu((s) => ({ ...s, ...Object.fromEntries(Object.entries(r.felder).filter(([k]) => !HALTER.includes(k))) })); setUnsicher(r.unsicher); setHinweise(h)
  }, 'Schein gelesen – bitte prüfen')
  const speichern = () => run(async () => {
    const d = Object.fromEntries(geaendert.filter((k) => AUTO.includes(k)).map((k) => [k, String(neu[k]).trim() || null]))
    if (d.kennzeichen) d.kennzeichen = d.kennzeichen.toUpperCase()
    if (d.tsn) d.tsn = d.tsn.toUpperCase()
    if (d.fin) { d.fin = finKern(d.fin); if (!finPruefziffer(d.fin)) throw new Error(`FIN prüfen: ${finHinweis(d.fin) || 'sie hat 17 Zeichen'}`) }
    if (d.hsn && d.hsn.length !== 4) throw new Error('HSN (2.1) hat 4 Zeichen.')
    if (d.tsn && d.tsn.length !== 3) throw new Error('TSN (2.2) hat 3 Zeichen.')
    for (const f of ALLE.filter((x) => x.datum && geaendert.includes(x.k))) { const v = datumPflicht(neu[f.k], f.name); if (AUTO.includes(f.k)) d[f.k] = v }
    if (Object.keys(d).length && !(await aendern('fahrzeug', d))) return false
    const mehr = Object.fromEntries(geaendert.filter((k) => NUR_SCHEIN.includes(k)).map((k) => [k, String(neu[k]).trim()]))
    const ok = await scheinSichern(supabase, fahrzeug.id, mehr)
    onSaved?.()
    if (!ok) throw new Error('Kennzeichen, FIN, HU und die anderen Hauptdaten sind gespeichert. Für die übrigen Felder fehlt in der Datenbank noch 101_fahrzeugschein.sql.')
    onClose()
  }, 'Fahrzeugschein gespeichert')
  return <Modal title={`Fahrzeugschein ${fahrzeug.kennzeichen || ''}`} wide eingaben={geaendert.length > 0} onClose={onClose}
    footer={<><FotoKnopf onFoto={foto} max={4000} qualitaet={0.9}><Icon name="kamera" /> Vom Foto füllen</FotoKnopf><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy || !geaendert.length}>Speichern</Btn></>}>
    <Loading state={state} />
    {state.data && !state.data.da && <div className="hinweis">Kennzeichen, FIN, HU und die anderen Hauptdaten kannst du speichern. Für die übrigen Felder fehlt in der Datenbank noch 101_fahrzeugschein.sql.</div>}
    {busy && <div className="laden">Einen Moment …</div>}
    {hinweise.map((h) => <div key={h} className="hw gelb">{h}</div>)}
    {state.data && <ScheinMaske werte={werte} halterFest unsicher={unsicher} setze={(k, v) => { setNeu((s) => ({ ...s, [k]: v })); setUnsicher((u) => u.filter((x) => x !== k)) }} />}
  </Modal>
}
