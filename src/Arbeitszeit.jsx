import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Field, In, Loading, Modal, Txt, useAction, useDialog, useForm, useLoad } from './ui'
import { useLive } from './Fenster'
import { useRechte } from './Rechte'
import { dauer } from './ZeitUhr'
import { mitCache, versuche } from './lib/offline'
import { blattDrucken } from './lib/blatt'
import { WOCHE, arbzgHinweise, monat, pauseVorschlag, saldoText, summen, wocheLesen, wochenstunden } from './lib/arbeitszeit'
import { ausLokal, datum, isoDatum, lokalInput, monatsName, uhr, zeitText } from './lib/format'
import { zahlLesen } from './lib/zahl'

const kontoLaden = () => mitCache('arbeitszeit-konto', async () => ({ l: await rpc('arbeitszeit_konto') }))
const tagText = (iso) => zeitText(iso, { weekday: 'short', day: '2-digit', month: '2-digit' })

/** Stempeluhr: Kommen und Gehen am eigenen Konto. Geht auch ohne Netz, die Uhrzeit von jetzt wird nachgereicht */
export function Arbeitstag({ onChange }) {
  const [run, busy] = useAction(), [pause, setPause] = useState(null), [wartet, setWartet] = useState(null)
  const state = useLoad(kontoLaden)
  useLive(() => state.reload())   // bleibt die Seite über Nacht offen, gilt am Morgen der neue Tag
  const ich = state.data?.l.find((x) => x.eigen)
  const seit = wartet ? (wartet.was === 'kommen' ? wartet.zeit : null) : ich?.da_seit
  const minuten = pause ?? (seit ? pauseVorschlag(seit) : '0')
  const stempeln = (was) => run(async () => {
    const zeit = new Date().toISOString()
    const r = await versuche('arbeit', { was, zeit, pause: was === 'gehen' ? Number(minuten) : null }, was === 'kommen' ? 'Kommen' : 'Gehen')
    setWartet(r.offline ? { was, zeit } : null); setPause(null)
    if (!r.offline) { state.reload(); onChange?.() }
  }, was === 'kommen' ? 'Kommen eingetragen' : 'Gehen eingetragen')
  return (
    <Card title="Dein Arbeitstag">
      <Loading state={state} />
      {state.data && !ich && <p className="muted" style={{ margin: 0 }}>Dein Konto ist noch keinem Mitarbeiter zugeordnet. Ein Chef macht das unter Einstellungen → Werkstatt einrichten.</p>}
      {ich && <div className="arbeitstag">
        <p>{seit ? <>Du bist da seit <b>{uhr(seit)}</b>.</> : 'Du bist gerade nicht eingetragen.'}{wartet && ' Wird gesendet, sobald wieder Netz da ist.'} {ich.seit && <span className="muted">Dein Konto bis gestern: {saldoText(ich.saldo_min)} Stunden.</span>}</p>
        {seit ? <><Field label="Pause heute"><select value={minuten} onChange={(e) => setPause(e.target.value)}>{['0', '15', '30', '45', '60', '90'].map((m) => <option key={m} value={m}>{m === '0' ? 'keine' : `${m} Minuten`}</option>)}</select></Field>
          <Btn variant="danger" disabled={busy} onClick={() => stempeln('gehen')}>Gehen</Btn></>
          : <Btn variant="primary" disabled={busy} onClick={() => stempeln('kommen')}>Kommen</Btn>}
      </div>}
      {ich?.fehlt > 0 && <p className="hinweis" style={{ marginBottom: 0 }}>An {ich.fehlt === 1 ? 'einem Tag' : `${ich.fehlt} Tagen`} fehlt das Gehen. Sag kurz einem Chef Bescheid, er trägt es nach.</p>}
    </Card>
  )
}

/** Team → Arbeitszeit. Chefs sehen alle, sonst jeder nur sein eigenes Konto */
export default function Arbeitszeit() {
  const { firma, reloadFirma } = useFirma(), chef = useRechte()('chef'), dialog = useDialog()
  const [run, busy] = useAction(), [wahl, setWahl] = useState(null)
  const an = !!firma?.arbeitszeit_an
  const state = useLoad(() => (an ? kontoLaden() : Promise.resolve({ l: [] })), [an])
  const schalten = (wert) => run(async () => {
    if (!wert && !(await dialog.confirm('Kommen und Gehen verschwinden aus der Stempeluhr. Alle eingetragenen Zeiten bleiben gespeichert.', { ok: 'Ausschalten' }))) return false
    await q(supabase.from('firma').update({ arbeitszeit_an: wert }).eq('id', firma.id).select('id')); await reloadFirma()
  }, wert ? 'Arbeitszeit eingeschaltet' : 'Arbeitszeit ausgeschaltet')
  if (!an) return (
    <Card title="Arbeitszeitkonto">
      <p style={{ marginTop: 0 }}>Jeder stempelt Kommen und Gehen in der Stempeluhr. Die App rechnet gegen die Sollstunden und zeigt Plus und Minus. Feiertage, Betriebsruhe und freie Tage zählen dabei nicht als Fehlzeit.</p>
      <p className="muted">Jeder sieht nur sein eigenes Konto, Chefs sehen alle. Sprich mit deinen Leuten, bevor du es einschaltest.</p>
      {chef ? <Btn variant="primary" disabled={busy || !firma} onClick={() => schalten(true)}>Arbeitszeit einschalten</Btn> : <p className="muted" style={{ margin: 0 }}>Einschalten kann das ein Chef.</p>}
    </Card>
  )
  const l = state.data?.l || [], person = l.find((x) => x.mitarbeiter_id === (wahl || (l.length === 1 && l[0].mitarbeiter_id)))
  return <>
    <Card title={chef ? 'Arbeitszeitkonten' : 'Dein Arbeitszeitkonto'} actions={chef && <Btn className="small" disabled={busy} onClick={() => schalten(false)}>Ausschalten</Btn>}>
      <Loading state={state} />
      {state.data && !l.length && <p className="muted" style={{ margin: 0 }}>{chef ? 'Noch kein Mitarbeiter angelegt. Das geht unter Einstellungen → Werkstatt einrichten.' : 'Dein Konto ist noch keinem Mitarbeiter zugeordnet. Ein Chef macht das unter Einstellungen → Werkstatt einrichten.'}</p>}
      <ul className="tag-liste">{l.map((x) => <li key={x.mitarbeiter_id}><button type="button" aria-expanded={person === x} onClick={() => setWahl(x.mitarbeiter_id)}>
        <b>{x.name}</b><span>{x.seit ? `${saldoText(x.saldo_min)} Stunden bis gestern` : 'Sollstunden fehlen'}{x.fehlt > 0 && ` · ${x.fehlt}-mal fehlt das Gehen`}</span>{x.da_seit && <Badge color="gruen">da seit {uhr(x.da_seit)}</Badge>}<i aria-hidden="true">›</i></button></li>)}</ul>
    </Card>
    {person && <Zeitkonto key={person.mitarbeiter_id} m={person} chef={chef} onChange={state.reload} />}
  </>
}

function Zeitkonto({ m, chef, onChange }) {
  const [von, setVon] = useState(() => monat(isoDatum())[0]), [zeit, setZeit] = useState(null), [soll, setSoll] = useState(false)
  const [, bis] = monat(von), heute = isoDatum(), id = m.mitarbeiter_id
  const state = useLoad(async () => {
    const [tage, zeiten, sollen] = await Promise.all([
      rpc('arbeitszeit_tage', { p_mitarbeiter: id, p_von: von, p_bis: bis }),
      q(supabase.from('arbeitszeit').select('*').eq('mitarbeiter_id', id).eq('storniert', false).gte('kommen', new Date(new Date(ausLokal(`${von}T00:00`)) - 2 * 86400000).toISOString()).lte('kommen', ausLokal(`${bis}T23:59`)).order('kommen')),
      q(supabase.from('mitarbeiter_soll').select('*').eq('mitarbeiter_id', id).order('ab')),
    ])
    return { tage, zeiten, sollen }
  }, [von])
  const d = state.data, neu = () => { state.reload(); onChange() }
  const tage = (d?.tage || []).filter((t) => t.tag <= heute && (t.soll_min || t.ist_min || t.frei || t.offen)), s = summen(tage.filter((t) => t.tag < heute))
  const vonTag = (t) => d.zeiten.filter((z) => isoDatum(new Date(z.kommen)) === t.tag)
  const hinweise = d ? arbzgHinweise(d.zeiten, (k) => isoDatum(new Date(k))) : new Map(), auffaellig = tage.filter((t) => hinweise.has(t.tag)).length
  const zeitZeile = (z) => `${uhr(z.kommen)}–${z.gehen ? uhr(z.gehen) : '?'}${z.pause_min ? `, ${z.pause_min} Min. Pause` : ''}`
  const drucken = () => blattDrucken(`Arbeitszeit ${m.name}, ${monatsName(von)}`, [
    [null, tage.map((t) => `${tagText(t.tag)}: ${[vonTag(t).map(zeitZeile).join('; '), t.frei, `Soll ${dauer(t.soll_min)}, gearbeitet ${dauer(t.ist_min)}`, ...(hinweise.get(t.tag) || [])].filter(Boolean).join(' · ')}`)],
    ['Summe bis gestern', [`Soll ${dauer(s.soll)}, gearbeitet ${dauer(s.ist)}, Unterschied ${saldoText(s.ist - s.soll)}`]],
  ])
  const aktuell = d?.sollen.filter((x) => x.ab <= heute).at(-1) || d?.sollen[0]
  return (
    <Card title={m.name} actions={<><Btn className="small" onClick={drucken} disabled={!tage.length}>Drucken</Btn>{chef && <><Btn className="small" onClick={() => setSoll(true)} disabled={!d}>Sollstunden</Btn><Btn className="small" variant="primary" onClick={() => setZeit({})}>+ Zeit</Btn></>}</>}>
      <div className="monat-wahl"><Btn aria-label="Voriger Monat" onClick={() => setVon(monat(von, -1)[0])}>‹</Btn><b>{monatsName(von)}</b><Btn aria-label="Nächster Monat" disabled={von >= monat(heute)[0]} onClick={() => setVon(monat(von, 1)[0])}>›</Btn></div>
      <Loading state={state} />
      {d && <p className="muted">{aktuell ? `${wochenstunden(aktuell.stunden).toLocaleString('de-DE')} Stunden pro Woche, Konto läuft seit ${datum(d.sollen[0].ab)}.` : 'Noch keine Sollstunden eingetragen, deshalb gibt es noch keinen Kontostand.'}{tage.length > 0 && ` Bis gestern in diesem Monat: Soll ${dauer(s.soll)}, gearbeitet ${dauer(s.ist)}, Unterschied ${saldoText(s.ist - s.soll)}.`}</p>}
      {d && !tage.length && <p className="muted" style={{ margin: 0 }}>In diesem Monat ist nichts eingetragen.</p>}
      {auffaellig > 0 && <p className="hinweis">{auffaellig === 1 ? 'Ein Tag passt' : `${auffaellig} Tage passen`} nicht zum Arbeitszeitgesetz. Geprüft werden höchstens 10 Stunden am Tag, Pausen und 11 Stunden Ruhe. Für Mitarbeiter unter 18 gelten strengere Regeln, die prüft die App nicht.</p>}
      <ul className="zeitkonto">{tage.map((t) => <li key={t.tag}>
        <b>{tagText(t.tag)}</b>
        <span>{vonTag(t).map((z) => (chef ? <button key={z.id} type="button" className="link" aria-label={`Zeit ändern: ${tagText(t.tag)}, ${zeitZeile(z)}`} onClick={() => setZeit(z)}>{zeitZeile(z)}</button> : <span key={z.id}>{zeitZeile(z)}</span>))}
          {t.frei && <small className="muted">{t.frei}</small>}{t.offen && t.tag < heute && <small className="fehlt">Gehen fehlt</small>}{(hinweise.get(t.tag) || []).map((h) => <small key={h} className="fehlt">{h}</small>)}</span>
        <span className="mono">{t.tag === heute ? 'heute' : saldoText(t.ist_min - t.soll_min)}</span></li>)}</ul>
      {zeit && <ZeitFenster z={zeit} id={id} name={m.name} onClose={() => setZeit(null)} fertig={() => { setZeit(null); neu() }} />}
      {soll && <SollFenster sollen={d.sollen} id={id} name={m.name} onClose={() => setSoll(false)} fertig={() => { setSoll(false); neu() }} />}
    </Card>
  )
}

function ZeitFenster({ z, id, name, onClose, fertig }) {
  const [run, busy] = useAction(), dialog = useDialog()
  const [f, set] = useForm({ kommen: lokalInput(z.kommen), gehen: lokalInput(z.gehen), pause_min: String(z.pause_min ?? 0), notiz: z.notiz || '' })
  const speichern = () => run(async () => {
    if (!f.kommen) throw new Error('Bitte das Kommen eintragen.')
    const w = { kommen: ausLokal(f.kommen), gehen: ausLokal(f.gehen), pause_min: zahlLesen(f.pause_min || '0'), notiz: f.notiz.trim() || null }
    if (w.gehen && w.gehen <= w.kommen) throw new Error('Das Gehen muss nach dem Kommen liegen.')
    if (w.gehen && w.pause_min * 60000 >= new Date(w.gehen) - new Date(w.kommen)) throw new Error('Die Pause ist länger als die Zeit.')
    await q(z.id ? supabase.from('arbeitszeit').update(w).eq('id', z.id).select('id').single() : supabase.from('arbeitszeit').insert({ ...w, mitarbeiter_id: id }).select('id').single()); fertig()
  }, 'Zeit gespeichert')
  const weg = () => run(async () => {
    if (!(await dialog.confirm('Diese Zeit zählt dann nicht mehr. Sie bleibt als storniert gespeichert.', { ok: 'Stornieren', danger: true }))) return false
    await q(supabase.from('arbeitszeit').update({ storniert: true }).eq('id', z.id).select('id').single()); fertig()
  }, 'Zeit storniert')
  return (
    <Modal title={`${z.id ? 'Zeit ändern' : 'Zeit nachtragen'}: ${name}`} onClose={onClose} footer={<>{z.id && <Btn variant="danger" disabled={busy} onClick={weg}>Stornieren</Btn>}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={busy} onClick={speichern}>Speichern</Btn></>}>
      <div className="form"><In f={f} set={set} k="kommen" label="Kommen" type="datetime-local" /><In f={f} set={set} k="gehen" label="Gehen" type="datetime-local" /><In f={f} set={set} k="pause_min" label="Pause in Minuten" inputMode="numeric" /><Txt f={f} set={set} k="notiz" label="Notiz" rows={2} /></div>
    </Modal>
  )
}

function SollFenster({ sollen, id, name, onClose, fertig }) {
  const [run, busy] = useAction(), letzte = sollen.at(-1)
  const [ab, setAb] = useState(sollen.length ? isoDatum() : monat(isoDatum())[0]), [start, setStart] = useState(sollen.length ? String(sollen[0].startsaldo).replace('.', ',') : '')
  const [tage, setTage] = useState(() => (letzte ? letzte.stunden.map((x) => String(Number(x)).replace('.', ',')) : WOCHE.map(() => '')))
  const erster = !sollen.length || ab <= sollen[0].ab
  let summe = null; try { summe = wochenstunden(wocheLesen(tage)) } catch { /* steht beim Speichern da */ }
  const speichern = () => run(async () => {
    if (!ab) throw new Error('Bitte eintragen, ab wann das gilt.')
    const w = { stunden: wocheLesen(tage), ...(erster ? { startsaldo: start.trim() ? zahlLesen(start) : 0 } : {}) }, da = sollen.find((x) => x.ab === ab)
    await q(da ? supabase.from('mitarbeiter_soll').update(w).eq('id', da.id).select('id').single() : supabase.from('mitarbeiter_soll').insert({ ...w, ab, mitarbeiter_id: id }).select('id').single()); fertig()
  }, 'Sollstunden gespeichert')
  return (
    <Modal title={`Sollstunden: ${name}`} onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={busy} onClick={speichern}>Speichern</Btn></>}>
      <Field label="Gilt ab"><input type="date" value={ab} onChange={(e) => setAb(e.target.value)} /></Field>
      <div className="soll-woche">{WOCHE.map((t, i) => <Field key={t} label={t}><input inputMode="decimal" value={tage[i]} placeholder="0" onChange={(e) => setTage(tage.map((x, j) => (j === i ? e.target.value : x)))} /></Field>)}</div>
      <p className="muted">{summe == null ? 'Stunden je Tag, zum Beispiel 8 oder 7,5. Leer heißt frei.' : `Zusammen ${summe.toLocaleString('de-DE')} Stunden pro Woche.`}</p>
      {erster && <Field label="Stand zu Beginn in Stunden" hint="Überstunden, die schon da sind. Minusstunden mit Minus davor."><input inputMode="text" value={start} placeholder="0" onChange={(e) => setStart(e.target.value)} /></Field>}
      {sollen.length > 0 && <p className="muted">Bisher: {sollen.map((x) => `ab ${datum(x.ab)} ${wochenstunden(x.stunden).toLocaleString('de-DE')} Stunden`).join(', ')}. Ältere Wochen behalten ihre Stunden.</p>}
    </Modal>
  )
}
