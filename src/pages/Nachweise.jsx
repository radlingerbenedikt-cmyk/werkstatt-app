import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { useFirma } from '../App'
import { Unterschrift } from '../Annahme'
import { Badge, Btn, Card, Field, In, Loading, Modal, Page, Sel, Txt, useAction, useDialog, useForm, useLoad } from '../ui'
import { useRechte } from '../Rechte'
import { blattDrucken } from '../lib/blatt'
import { csvExport } from '../lib/csv'
import { clean, datum, datumZeit, download, isoDatum } from '../lib/format'
import { GERAETE, KAELTEMITTEL, NACHWEISE, STOFFE, THEMEN, VORGANG, frist, nachweiseAktuell, stoffSummen, themenAktuell } from '../lib/pflichten'

const REITER = [['geraete', 'Geräte'], ['werkzeug', 'Werkzeugausgabe'], ['unterweisung', 'Unterweisungen'], ['mitarbeiter', 'Mitarbeiter'], ['entsorgung', 'Entsorgung & Kältemittel']]
const Frist = ({ tag }) => { const f = frist(tag, isoDatum()); return <Badge color={f.farbe}>{f.text}</Badge> }
const Vorschlaege = ({ id, liste }) => <datalist id={id}>{liste.map((x) => <option key={x} value={x} />)}</datalist>
const leuteLaden = () => q(supabase.from('werkstatt_mitarbeiter').select('id, name, aktiv').order('sort').order('name'))
const schreiben = (tabelle, w, id) => q(id ? supabase.from(tabelle).update(w).eq('id', id).select('id').single() : supabase.from(tabelle).insert(w).select('id').single())
const lang = (t, was) => { if ((t || '').trim().length < 2) throw new Error(`Bitte eintragen: ${was}.`) }
const Fuss = ({ onClose, busy, los, text = 'Speichern', mehr }) => <>{mehr}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={busy} onClick={los}>{text}</Btn></>

/** Pflichten des Betriebs an einer Stelle: Was ist geprüft, wer ist unterwiesen, was wurde entsorgt? */
export default function Nachweise() {
  const [sp, setSp] = useSearchParams(), { firma } = useFirma(), r = REITER.some(([k]) => k === sp.get('r')) ? sp.get('r') : 'geraete'
  if (firma && !('arbeitszeit_an' in firma)) return <Page title="Nachweise"><p className="hinweis">Dieser Bereich braucht in der Datenbank noch die Erweiterung 117.</p></Page>
  const Inhalt = { geraete: Geraete, werkzeug: Werkzeug, unterweisung: Unterweisungen, mitarbeiter: Mitarbeiter, entsorgung: Stoffe }[r]
  return (
    <Page title="Nachweise" sub="Prüfungen, Unterweisungen und Entsorgung. Welche Fristen gelten, legst du selbst fest, die App erinnert daran.">
      <div className="reiter">{REITER.map(([k, l]) => <button key={k} type="button" aria-pressed={r === k} className={r === k ? 'an' : ''} onClick={() => setSp(k === 'geraete' ? {} : { r: k }, { replace: true })}>{l}</button>)}</div>
      <Inhalt />
    </Page>
  )
}

/* ---------- Geräte und Prüfungen ---------- */
const geraetText = (g) => [g.nummer && `Nr. ${g.nummer}`, g.standort, g.pruefart].filter(Boolean).join(' · ')
function Geraete() {
  const darf = useRechte()('einstellungen'), [form, setForm] = useState(null), [pruefen, setPruefen] = useState(null), [alle, setAlle] = useState(false)
  const state = useLoad(() => q(supabase.from('geraet').select('*, geraet_pruefung(id, datum, ergebnis, pruefer, bemerkung, naechste, erstellt_am)').order('naechste', { nullsFirst: false }).order('name')))
  const l = (state.data || []).filter((g) => alle || g.aktiv), aus = (state.data || []).filter((g) => !g.aktiv).length, fertig = () => { setForm(null); setPruefen(null); state.reload() }
  const verlauf = (g) => [...g.geraet_pruefung].sort((a, b) => b.datum.localeCompare(a.datum) || b.erstellt_am.localeCompare(a.erstellt_am))
  const zeile = (p) => `${datum(p.datum)}: ${p.ergebnis === 'ok' ? 'in Ordnung' : 'Mangel'}, ${p.pruefer}${p.bemerkung ? `, ${p.bemerkung}` : ''}`
  const drucken = () => blattDrucken('Geräteprüfungen', l.map((g) => [`${g.name}${g.gesperrt ? ' (gesperrt)' : ''}`, [geraetText(g), `Nächste Prüfung: ${g.naechste ? datum(g.naechste) : 'kein Termin'}`, ...verlauf(g).map(zeile)].filter(Boolean)]), `Stand ${datum(isoDatum())}`)
  return (
    <Card title="Geräte und Prüfungen" actions={<><Btn className="small" disabled={!l.length} onClick={drucken}>Drucken</Btn>{darf && <Btn className="small" variant="primary" onClick={() => setForm({})}>+ Gerät</Btn>}</>}>
      <Loading state={state} />
      {state.data && !l.length && <p className="muted" style={{ margin: 0 }}>Noch kein Gerät angelegt. Fang mit Hebebühne, Kompressor und Feuerlöscher an.</p>}
      <ul className="nachweis-liste">{l.map((g) => <li key={g.id}>
        <div><b>{g.name}</b>{g.gesperrt ? <Badge color="rot">gesperrt: Mangel</Badge> : <Frist tag={g.naechste} />}{!g.aktiv && <Badge color="grau">ausgeblendet</Badge>}<small className="muted">{[geraetText(g), g.naechste && `nächste Prüfung ${datum(g.naechste)}`].filter(Boolean).join(' · ')}</small>
          {verlauf(g).length > 0 && <details><summary>Bisherige Prüfungen ({verlauf(g).length})</summary><ul>{verlauf(g).map((p) => <li key={p.id}>{zeile(p)}</li>)}</ul></details>}</div>
        <span className="actions"><Btn className="small" aria-label={`Prüfung eintragen: ${g.name}`} onClick={() => setPruefen(g)}>Prüfung eintragen</Btn>{darf && <Btn className="small" aria-label={`Bearbeiten: ${g.name}`} onClick={() => setForm(g)}>Bearbeiten</Btn>}</span></li>)}</ul>
      {aus > 0 && <button type="button" className="link" onClick={() => setAlle(!alle)}>{alle ? 'Ausgeblendete verbergen' : `${aus} ausgeblendete zeigen`}</button>}
      {form && <GeraetFenster g={form} onClose={() => setForm(null)} fertig={fertig} />}
      {pruefen && <PruefFenster g={pruefen} frei={darf || !pruefen.gesperrt} onClose={() => setPruefen(null)} fertig={fertig} />}
    </Card>
  )
}
function GeraetFenster({ g, onClose, fertig }) {
  const [run, busy] = useAction()
  const [f, set] = useForm({ name: '', nummer: '', standort: '', pruefart: '', naechste: '', notiz: '', ausleihbar: false, aktiv: true, ...g, intervall_monate: g.intervall_monate ?? '' })
  const los = () => run(async () => {
    lang(f.name, 'Name des Geräts')
    const w = clean({ name: f.name.trim(), nummer: f.nummer, standort: f.standort, pruefart: f.pruefart, naechste: f.naechste, notiz: f.notiz, intervall_monate: f.intervall_monate, ausleihbar: !!f.ausleihbar, aktiv: !!f.aktiv }, ['intervall_monate'])
    if (w.intervall_monate != null && !(Number.isInteger(w.intervall_monate) && w.intervall_monate >= 1 && w.intervall_monate <= 240)) throw new Error('Monate zwischen Prüfungen: Bitte 1 bis 240 eintragen oder leer lassen.')
    await schreiben('geraet', w, g.id); fertig()
  }, 'Gerät gespeichert')
  return (
    <Modal title={g.id ? g.name : 'Neues Gerät'} onClose={onClose} footer={<Fuss onClose={onClose} busy={busy} los={los} />}>
      <div className="form"><In f={f} set={set} k="name" label="Gerät" list="geraete-namen" maxLength={120} /><In f={f} set={set} k="nummer" label="Nummer" maxLength={60} /><In f={f} set={set} k="standort" label="Standort" maxLength={120} />
        <In f={f} set={set} k="pruefart" label="Art der Prüfung" maxLength={120} placeholder="z. B. Sachkundiger, Eichung" /><In f={f} set={set} k="intervall_monate" label="Monate zwischen Prüfungen" inputMode="numeric" hint="Leer: kein fester Abstand" /><In f={f} set={set} k="naechste" label="Nächste Prüfung" type="date" />
        <In f={f} set={set} k="ausleihbar" label="Wird an Mitarbeiter ausgegeben" type="checkbox" wide />{g.id && <In f={f} set={set} k="aktiv" label="In der Liste zeigen" type="checkbox" wide />}<Txt f={f} set={set} k="notiz" label="Notiz" rows={2} /></div>
      <Vorschlaege id="geraete-namen" liste={GERAETE} />
    </Modal>
  )
}
function PruefFenster({ g, frei, onClose, fertig }) {
  const [run, busy] = useAction(), [f, set] = useForm({ datum: isoDatum(), ergebnis: '', pruefer: '', bemerkung: '', naechste: '' })
  const los = () => run(async () => {
    if (!f.datum) throw new Error('Bitte das Datum der Prüfung eintragen.')
    if (f.datum > isoDatum()) throw new Error('Die Prüfung liegt in der Zukunft.')
    if (!f.ergebnis) throw new Error('Bitte das Ergebnis wählen.')
    lang(f.pruefer, 'wer geprüft hat')
    if (f.ergebnis === 'mangel') lang(f.bemerkung, 'welcher Mangel')
    await schreiben('geraet_pruefung', { ...clean(f), geraet_id: g.id }); fertig()
  }, 'Prüfung eingetragen')
  return (
    <Modal title={`Prüfung: ${g.name}`} onClose={onClose} footer={<Fuss onClose={onClose} busy={busy} los={los} text="Eintragen" />}>
      <div className="form"><In f={f} set={set} k="datum" label="Geprüft am" type="date" max={isoDatum()} /><Sel f={f} set={set} k="ergebnis" label="Ergebnis" leer="Bitte wählen" options={[...(frei ? [{ value: 'ok', label: 'In Ordnung' }] : []), { value: 'mangel', label: 'Mangel, Gerät sperren' }]} />
        <In f={f} set={set} k="pruefer" label="Geprüft von" maxLength={120} placeholder="Name oder Firma" />{f.ergebnis !== 'mangel' && <In f={f} set={set} k="naechste" label="Nächste Prüfung" type="date" hint={g.intervall_monate ? `Leer: ${g.intervall_monate} Monate nach dieser Prüfung` : 'Leer: kein Termin'} />}
        <Txt f={f} set={set} k="bemerkung" label={f.ergebnis === 'mangel' ? 'Welcher Mangel?' : 'Bemerkung'} rows={2} /></div>
      {!frei && <p className="hinweis">Das Gerät ist gesperrt. Freigeben kann es nur, wer das Recht „Einstellungen“ hat.</p>}
      <p className="muted">Eine eingetragene Prüfung bleibt stehen und lässt sich nicht mehr ändern. Ist etwas falsch, trag eine neue ein.</p>
    </Modal>
  )
}

/* ---------- Werkzeugausgabe ---------- */
function Werkzeug() {
  const [run, busy] = useAction(), dialog = useDialog(), [wer, setWer] = useState({})
  const state = useLoad(async () => {
    // Offene Ausgaben immer vollständig: Sonst stünde ein vor langer Zeit ausgegebenes Werkzeug irgendwann als „da“
    const [alle, draussen, zurueck, leute] = await Promise.all([q(supabase.from('geraet').select('*').order('name')), q(supabase.from('geraet_ausgabe').select('*').is('zurueck_am', null)), q(supabase.from('geraet_ausgabe').select('*').not('zurueck_am', 'is', null).order('zurueck_am', { ascending: false }).limit(300)), leuteLaden()])
    const weg = new Set(draussen.map((a) => a.geraet_id))
    return { geraete: alle.filter((g) => (g.aktiv && g.ausleihbar) || weg.has(g.id)), offen: [...draussen, ...zurueck], leute }
  })
  const d = state.data, name = (id) => d.leute.find((m) => m.id === id)?.name || 'Unbekannt'
  const raus = (g) => run(async () => { await schreiben('geraet_ausgabe', { geraet_id: g.id, mitarbeiter_id: wer[g.id] }).catch((e) => { throw e?.code === '23505' ? new Error('Das hat gerade schon jemand anderes ausgegeben. Bitte neu laden.') : e }); setWer({ ...wer, [g.id]: '' }); state.reload() }, `${g.name} ausgegeben`)
  const rein = (g, a) => run(async () => {
    if (!(await dialog.confirm(`${g.name} ist wieder da und in Ordnung?`, { title: 'Zurück', ok: 'Ja, alles in Ordnung', abbruch: 'Nein, etwas fehlt' }))) {
      const t = await dialog.prompt('Was ist kaputt oder fehlt?', { title: g.name, label: 'Zustand', ok: 'Zurücknehmen' }); if (!t) return false
      await schreiben('geraet_ausgabe', { zurueck_am: new Date().toISOString(), zustand: t.slice(0, 500) }, a.id)
    } else await schreiben('geraet_ausgabe', { zurueck_am: new Date().toISOString() }, a.id)
    state.reload()
  }, `${g.name} ist zurück`)
  return (
    <Card title="Wer hat welches Werkzeug?">
      <Loading state={state} />
      {d && !d.geraete.length && <p className="muted" style={{ margin: 0 }}>Noch kein Werkzeug zum Ausgeben. Leg es unter Geräte an und kreuze „Wird an Mitarbeiter ausgegeben“ an.</p>}
      <ul className="nachweis-liste">{(d?.geraete || []).map((g) => {
        const a = d.offen.find((x) => x.geraet_id === g.id && !x.zurueck_am), letzte = d.offen.find((x) => x.geraet_id === g.id && x.zurueck_am)
        return <li key={g.id}><div><b>{g.name}</b>{g.gesperrt ? <Badge color="rot">gesperrt: Mangel</Badge> : <Badge color={a ? 'gelb' : 'gruen'}>{a ? `bei ${name(a.mitarbeiter_id)}` : 'da'}</Badge>}
          <small className="muted">{[geraetText(g), a ? `seit ${datumZeit(a.ausgegeben_am)}` : letzte && `zuletzt ${name(letzte.mitarbeiter_id)}, zurück ${datumZeit(letzte.zurueck_am)}${letzte.zustand ? `, ${letzte.zustand}` : ''}`].filter(Boolean).join(' · ')}</small></div>
          <span className="actions">{a ? <Btn className="small" disabled={busy} aria-label={`Zurück: ${g.name}`} onClick={() => rein(g, a)}>Zurück</Btn> : !g.gesperrt && <><select aria-label={`Wer bekommt ${g.name}?`} value={wer[g.id] || ''} onChange={(e) => setWer({ ...wer, [g.id]: e.target.value })}><option value="">Wer?</option>{d.leute.filter((m) => m.aktiv).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <Btn className="small" variant="primary" disabled={busy || !wer[g.id]} aria-label={`Ausgeben: ${g.name}`} onClick={() => raus(g)}>Ausgeben</Btn></>}</span></li>
      })}</ul>
    </Card>
  )
}

/* ---------- Unterweisungen ---------- */
function Unterweisungen() {
  const darf = useRechte()('einstellungen'), dialog = useDialog(), [run, busy] = useAction(), [neu, setNeu] = useState(false), [zeichnen, setZeichnen] = useState(null)
  const state = useLoad(async () => {
    const [l, leute] = await Promise.all([q(supabase.from('unterweisung').select('*, unterweisung_teilnahme(id, mitarbeiter_id, unterschrieben_am)').eq('storniert', false).order('datum', { ascending: false }).limit(300)), leuteLaden()])
    return { l, leute }
  })
  const d = state.data, name = (id) => d.leute.find((m) => m.id === id)?.name || 'Unbekannt', letzte = new Set(themenAktuell(d?.l || []).map((u) => u.id))
  const stand = (u) => u.unterweisung_teilnahme.map((t) => `${name(t.mitarbeiter_id)}: ${t.unterschrieben_am ? `unterschrieben am ${datumZeit(t.unterschrieben_am)}` : 'noch nicht unterschrieben'}`)
  const weg = (u) => run(async () => { if (!(await dialog.confirm(`„${u.thema}“ vom ${datum(u.datum)} zählt dann nicht mehr. Der Eintrag bleibt als storniert gespeichert.`, { ok: 'Stornieren', danger: true }))) return false; await schreiben('unterweisung', { storniert: true }, u.id); state.reload() }, 'Storniert')
  return (
    <Card title="Unterweisungen" actions={darf && <Btn className="small" variant="primary" onClick={() => setNeu(true)}>+ Unterweisung</Btn>}>
      <Loading state={state} />
      {d && !d.l.length && <p className="muted" style={{ margin: 0 }}>Noch keine Unterweisung eingetragen.</p>}
      <ul className="nachweis-liste">{(d?.l || []).map((u) => <li key={u.id}>
        <div><b>{u.thema}</b>{letzte.has(u.id) && u.naechste && <Frist tag={u.naechste} />}<small className="muted">{datum(u.datum)}, durch {u.durch}{u.naechste && ` · nächste ${datum(u.naechste)}`}</small>{u.inhalt && <details><summary>Inhalt</summary><p style={{ whiteSpace: 'pre-wrap' }}>{u.inhalt}</p></details>}
          <div className="teilnehmer">{u.unterweisung_teilnahme.map((t) => (t.unterschrieben_am ? <span key={t.id}>✓ {name(t.mitarbeiter_id)}</span> : <Btn key={t.id} className="small" onClick={() => setZeichnen({ u, t })}>{name(t.mitarbeiter_id)} unterschreibt</Btn>))}</div></div>
        {darf && <span className="actions"><Btn className="small" aria-label={`Drucken: ${u.thema}, ${datum(u.datum)}`} onClick={() => blattDrucken(`Unterweisung: ${u.thema}`, [[null, [`Datum: ${datum(u.datum)}`, `Durch: ${u.durch}`]], ...(u.inhalt ? [['Inhalt', u.inhalt.split('\n').filter((x) => x.trim())]] : []), ['Teilnehmer', stand(u)]])}>Drucken</Btn><Btn className="small" disabled={busy} aria-label={`Stornieren: ${u.thema}, ${datum(u.datum)}`} onClick={() => weg(u)}>Stornieren</Btn></span>}</li>)}</ul>
      {neu && <UnterweisungFenster leute={d.leute.filter((m) => m.aktiv)} onClose={() => setNeu(false)} fertig={() => { setNeu(false); state.reload() }} />}
      {zeichnen && <UnterschriftFenster {...zeichnen} name={name(zeichnen.t.mitarbeiter_id)} onClose={() => setZeichnen(null)} fertig={() => { setZeichnen(null); state.reload() }} />}
    </Card>
  )
}
function UnterweisungFenster({ leute, onClose, fertig }) {
  const [run, busy] = useAction(), [f, set] = useForm({ thema: '', datum: isoDatum(), durch: '', inhalt: '', naechste: '' }), [dabei, setDabei] = useState([])
  const los = () => run(async () => {
    lang(f.thema, 'Thema'); lang(f.durch, 'wer unterwiesen hat')
    if (!f.datum) throw new Error('Bitte das Datum eintragen.')
    if (!dabei.length) throw new Error('Bitte mindestens einen Teilnehmer ankreuzen.')
    const { id } = await schreiben('unterweisung', clean(f))
    // Scheitert das Eintragen der Teilnehmer, bleibt keine leere Unterweisung stehen
    try { await q(supabase.from('unterweisung_teilnahme').insert(dabei.map((m) => ({ unterweisung_id: id, mitarbeiter_id: m }))).select('id')) } catch (e) { await schreiben('unterweisung', { storniert: true }, id).catch(() => {}); throw e }
    fertig()
  }, 'Unterweisung angelegt')
  return (
    <Modal title="Neue Unterweisung" onClose={onClose} footer={<Fuss onClose={onClose} busy={busy} los={los} text="Anlegen" />}>
      <div className="form"><In f={f} set={set} k="thema" label="Thema" list="themen" maxLength={120} /><In f={f} set={set} k="datum" label="Datum" type="date" /><In f={f} set={set} k="durch" label="Unterwiesen durch" maxLength={120} /><In f={f} set={set} k="naechste" label="Nächste Unterweisung" type="date" hint="Die App erinnert 30 Tage vorher" /><Txt f={f} set={set} k="inhalt" label="Was wurde besprochen?" rows={4} /></div>
      <fieldset className="dabei"><legend>Wer war dabei?</legend>{leute.map((m) => <label key={m.id}><input type="checkbox" checked={dabei.includes(m.id)} onChange={(e) => setDabei(e.target.checked ? [...dabei, m.id] : dabei.filter((x) => x !== m.id))} /> {m.name}</label>)}{!leute.length && <p className="muted">Noch kein Mitarbeiter angelegt. Das geht unter Einstellungen → Werkstatt einrichten.</p>}</fieldset>
      <Vorschlaege id="themen" liste={THEMEN} />
    </Modal>
  )
}
function UnterschriftFenster({ u, t, name, onClose, fertig }) {
  const [run, busy] = useAction(), [bild, setBild] = useState(null)
  const los = () => run(async () => { if (!bild) throw new Error('Bitte im Feld unterschreiben.'); await schreiben('unterweisung_teilnahme', { unterschrift: bild }, t.id); fertig() }, `${name} hat unterschrieben`)
  return (
    <Modal title={`${name} unterschreibt`} onClose={onClose} eingaben={!!bild} footer={<Fuss onClose={onClose} busy={busy} los={los} text="Unterschrift speichern" />}>
      <p style={{ marginTop: 0 }}><b>{u.thema}</b>, {datum(u.datum)}, durch {u.durch}</p>{u.inhalt && <p style={{ whiteSpace: 'pre-wrap' }}>{u.inhalt}</p>}
      <Unterschrift onChange={setBild} /><p className="muted">Danach lässt sich an dieser Unterweisung nichts mehr ändern.</p>
    </Modal>
  )
}

/* ---------- Nachweise der Mitarbeiter: Hochvolt, Klima und andere ---------- */
function Mitarbeiter() {
  const darf = useRechte()('einstellungen'), dialog = useDialog(), [run, busy] = useAction(), [neu, setNeu] = useState(false)
  const state = useLoad(async () => { const [l, leute] = await Promise.all([q(supabase.from('mitarbeiter_nachweis').select('*').eq('storniert', false).order('art')), leuteLaden()]); return { l, leute: leute.filter((m) => m.aktiv) } })
  const d = state.data, gilt = new Set(nachweiseAktuell(d?.l || []).map((n) => n.id))
  const weg = (n, m) => run(async () => { if (!(await dialog.confirm(`„${n.art}“ von ${m.name} zählt dann nicht mehr. Der Eintrag bleibt als storniert gespeichert.`, { ok: 'Stornieren', danger: true }))) return false; await schreiben('mitarbeiter_nachweis', { storniert: true }, n.id); state.reload() }, 'Storniert')
  return (
    <Card title="Nachweise der Mitarbeiter" actions={darf && <Btn className="small" variant="primary" disabled={!d?.leute.length} onClick={() => setNeu(true)}>+ Nachweis</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Zum Beispiel Hochvolt oder Klima. Bei Elektro- und Hybridautos zeigt der Auftrag, wer einen gültigen Hochvolt-Nachweis hat.{!darf && ' Du siehst hier nur deine eigenen.'}</p>
      <Loading state={state} />
      {d && !d.leute.length && <p className="muted">Noch kein Mitarbeiter angelegt. Das geht unter Einstellungen → Werkstatt einrichten.</p>}
      <ul className="nachweis-liste">{(d?.leute || []).map((m) => { const l = d.l.filter((n) => n.mitarbeiter_id === m.id && gilt.has(n.id)); return <li key={m.id}><div><b>{m.name}</b>{!l.length && <small className="muted">Nichts eingetragen</small>}
        {l.map((n) => <div key={n.id} className="nachweis"><span>{n.art} {n.gueltig_bis ? <Frist tag={n.gueltig_bis} /> : <Badge color="gruen">unbefristet</Badge>}<small className="muted">{[n.nummer && `Nr. ${n.nummer}`, n.erworben && `erworben ${datum(n.erworben)}`, n.gueltig_bis && `gültig bis ${datum(n.gueltig_bis)}`, n.notiz].filter(Boolean).join(' · ')}</small></span>{darf && <Btn className="small" disabled={busy} aria-label={`Stornieren: ${n.art}, ${m.name}`} onClick={() => weg(n, m)}>Stornieren</Btn>}</div>)}</div></li> })}</ul>
      {neu && <NachweisFenster leute={d.leute} onClose={() => setNeu(false)} fertig={() => { setNeu(false); state.reload() }} />}
    </Card>
  )
}
function NachweisFenster({ leute, onClose, fertig }) {
  const [run, busy] = useAction(), [f, set] = useForm({ mitarbeiter_id: '', art: '', nummer: '', erworben: '', gueltig_bis: '', notiz: '' })
  const los = () => run(async () => {
    if (!f.mitarbeiter_id) throw new Error('Bitte einen Mitarbeiter wählen.')
    lang(f.art, 'welcher Nachweis')
    if (f.erworben && f.gueltig_bis && f.gueltig_bis < f.erworben) throw new Error('„Gültig bis“ liegt vor „Erworben am“.')
    await schreiben('mitarbeiter_nachweis', clean(f)); fertig()
  }, 'Nachweis gespeichert')
  return (
    <Modal title="Neuer Nachweis" onClose={onClose} footer={<Fuss onClose={onClose} busy={busy} los={los} />}>
      <div className="form"><Sel f={f} set={set} k="mitarbeiter_id" label="Mitarbeiter" leer="Bitte wählen" options={leute.map((m) => ({ value: m.id, label: m.name }))} /><In f={f} set={set} k="art" label="Nachweis" list="nachweis-arten" maxLength={120} /><In f={f} set={set} k="nummer" label="Nummer" maxLength={120} /><In f={f} set={set} k="erworben" label="Erworben am" type="date" /><In f={f} set={set} k="gueltig_bis" label="Gültig bis" type="date" hint="Leer: unbefristet" /><In f={f} set={set} k="notiz" label="Notiz" maxLength={1000} hint="Für alle Mitarbeiter sichtbar" /></div>
      <Vorschlaege id="nachweis-arten" liste={NACHWEISE} />
    </Modal>
  )
}

/* ---------- Entsorgung und Kältemittel ---------- */
const zahl = (n) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: 3 })
function Stoffe() {
  const dialog = useDialog(), [run, busy] = useAction(), [jahr, setJahr] = useState(Number(isoDatum().slice(0, 4))), [neu, setNeu] = useState(null), dies = Number(isoDatum().slice(0, 4))
  const state = useLoad(() => q(supabase.from('stoffnachweis').select('*').gte('datum', `${jahr}-01-01`).lte('datum', `${jahr}-12-31`).order('datum', { ascending: false }).order('erstellt_am', { ascending: false }).limit(2000)), [jahr])
  const l = (state.data || []).filter((s) => !s.storniert), text = (s) => `${s.stoff}, ${zahl(s.menge)} ${s.einheit} ${VORGANG[s.vorgang]}`, dazu = (s) => [s.firma, s.belegnr && `Beleg ${s.belegnr}`, s.kennzeichen, s.durch, s.notiz].filter(Boolean).join(' · ')
  const weg = (s) => run(async () => { if (!(await dialog.confirm(`${text(s)} am ${datum(s.datum)}: Der Eintrag zählt dann nicht mehr, bleibt aber gespeichert.`, { ok: 'Stornieren', danger: true }))) return false; await schreiben('stoffnachweis', { storniert: true }, s.id); state.reload() }, 'Storniert')
  const csv = () => download(csvExport((state.data || []).map((s) => ({ Datum: datum(s.datum), Vorgang: VORGANG[s.vorgang], Stoff: s.stoff, Menge: Number(s.menge), Einheit: s.einheit, Entsorger: s.firma, Beleg: s.belegnr, Kennzeichen: s.kennzeichen, Durch: s.durch, Notiz: s.notiz, Storniert: s.storniert ? 'ja' : '' }))), `Nachweise-Entsorgung-${jahr}.csv`, 'text/csv;charset=utf-8')
  const drucken = () => blattDrucken(`Entsorgung und Kältemittel ${jahr}`, [['Summen', stoffSummen(l).map((s) => `${s.stoff}: ${zahl(s.menge)} ${s.einheit} ${VORGANG[s.vorgang]}`)], ['Einträge', l.map((s) => `${datum(s.datum)}: ${[text(s), dazu(s)].filter(Boolean).join(' · ')}`)]])
  return (
    <Card title="Entsorgung und Kältemittel" actions={<><Btn className="small" variant="primary" onClick={() => setNeu('entsorgung')}>+ Entsorgung</Btn><Btn className="small" onClick={() => setNeu('kaeltemittel')}>+ Kältemittel</Btn></>}>
      <div className="monat-wahl"><Btn aria-label="Voriges Jahr" onClick={() => setJahr(jahr - 1)}>‹</Btn><b>{jahr}</b><Btn aria-label="Nächstes Jahr" disabled={jahr >= dies} onClick={() => setJahr(jahr + 1)}>›</Btn></div>
      <Loading state={state} />
      {state.data && !l.length && <p className="muted" style={{ margin: 0 }}>In diesem Jahr ist nichts eingetragen.</p>}
      {l.length > 0 && <><p>{stoffSummen(l).map((s) => `${s.stoff}: ${zahl(s.menge)} ${s.einheit} ${VORGANG[s.vorgang]}`).join(' · ')}</p><div className="actions"><Btn className="small" onClick={drucken}>Drucken</Btn><Btn className="small" onClick={csv}>Als Tabelle speichern</Btn></div></>}
      <ul className="nachweis-liste">{l.map((s) => <li key={s.id}><div><b>{text(s)}</b><small className="muted">{[datum(s.datum), dazu(s)].filter(Boolean).join(' · ')}</small></div><Btn className="small" disabled={busy} aria-label={`Stornieren: ${text(s)}, ${datum(s.datum)}`} onClick={() => weg(s)}>Stornieren</Btn></li>)}</ul>
      {neu && <StoffFenster art={neu} onClose={() => setNeu(null)} fertig={(tag) => { setNeu(null); if (Number(tag.slice(0, 4)) !== jahr) setJahr(Number(tag.slice(0, 4))); else state.reload() }} />}
    </Card>
  )
}
function StoffFenster({ art, onClose, fertig }) {
  const kalt = art === 'kaeltemittel', [run, busy] = useAction()
  const [f, set] = useForm({ datum: isoDatum(), stoff: '', vorgang: kalt ? '' : 'abgegeben', menge: '', einheit: kalt ? 'g' : 'kg', firma: '', belegnr: '', kennzeichen: '', durch: '', notiz: '' })
  const los = () => run(async () => {
    if (!f.datum) throw new Error('Bitte das Datum eintragen.')
    lang(f.stoff, kalt ? 'welches Kältemittel' : 'was entsorgt wurde')
    if (!f.vorgang) throw new Error('Bitte wählen: entnommen oder eingefüllt?')
    const w = clean({ ...f, stoff: f.stoff.trim() }, ['menge'])
    if (!(w.menge > 0)) throw new Error('Bitte eine Menge größer als 0 eintragen.')
    await schreiben('stoffnachweis', { ...w, art }); fertig(f.datum)
  }, 'Eingetragen')
  return (
    <Modal title={kalt ? 'Kältemittel eintragen' : 'Entsorgung eintragen'} onClose={onClose} footer={<Fuss onClose={onClose} busy={busy} los={los} text="Eintragen" />}>
      <div className="form"><In f={f} set={set} k="datum" label="Datum" type="date" /><In f={f} set={set} k="stoff" label={kalt ? 'Kältemittel' : 'Was?'} list="stoffe" maxLength={120} />
        {kalt && <Sel f={f} set={set} k="vorgang" label="Vorgang" leer="Bitte wählen" options={[{ value: 'entnommen', label: 'Entnommen' }, { value: 'eingefuellt', label: 'Eingefüllt' }]} />}
        <In f={f} set={set} k="menge" label="Menge" inputMode="decimal" /><Sel f={f} set={set} k="einheit" label="Einheit" options={kalt ? ['g', 'kg'] : ['kg', 'l', 'Stück']} />
        {kalt ? <In f={f} set={set} k="kennzeichen" label="Kennzeichen" maxLength={20} /> : <><In f={f} set={set} k="firma" label="Entsorger" maxLength={200} /><In f={f} set={set} k="belegnr" label="Belegnummer" maxLength={120} /></>}
        <In f={f} set={set} k="durch" label="Eingetragen für" maxLength={120} placeholder="Name" /><In f={f} set={set} k="notiz" label="Notiz" maxLength={1000} /></div>
      <Vorschlaege id="stoffe" liste={kalt ? KAELTEMITTEL : STOFFE} />
    </Modal>
  )
}
