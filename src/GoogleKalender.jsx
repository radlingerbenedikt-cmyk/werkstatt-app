import { useCallback, useEffect, useRef, useState } from 'react'
import { demoMode, rpc, supabase } from './supabase'
import { Badge, Btn, Card, Field, Loading, Modal, useAction, useDialog, useLoad } from './ui'
import { falls } from './lib/ladefehler'
import { datum, uhr, zeitText } from './lib/format'
import { plusTage } from './lib/kalender'

const ALT = 10 * 60000   // so lange gilt ein Abruf als frisch
const stand = (t) => zeitText(t, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Server holen lassen. Der Browser darf Googles Datei nicht selbst laden, und die Adresse bleibt geheim */
async function abrufen() {
  if (demoMode) return
  const { error } = await supabase.functions.invoke('kalender-abrufen', { body: {} })
  const status = error?.context?.status
  if (status && status !== 404) throw new Error('Die Google-Termine ließen sich gerade nicht abrufen. Bitte in ein paar Minuten nochmal versuchen.')
  if (error) throw new Error('Der Abruf auf dem Server ist noch nicht eingerichtet („kalender-abrufen“). Der Kalender ist gespeichert und erscheint, sobald das erledigt ist.')
}

/** Termine der verbundenen Kalender für den gezeigten Zeitraum. Ist der letzte Abruf älter als zehn Minuten, holt die App still neue */
export function useGoogle(von, bis) {
  const quellen = useLoad(() => falls(rpc('kalender_quellen', {}), []))
  const aktiv = (quellen.data || []).filter((k) => k.aktiv), hat = aktiv.length > 0
  const termine = useLoad(async () => (hat ? { von: von.getTime(), l: await falls(rpc('kalender_termine', { p_von: von.toISOString(), p_bis: bis.toISOString() }), []) } : null), [hat, von.getTime(), bis.getTime()])
  const [run, busy] = useAction(), still = useRef(false)
  const neu = useCallback(() => { quellen.reload(); termine.reload() }, [quellen, termine])
  const faellig = aktiv.some((k) => !k.versucht_am || Date.now() - new Date(k.versucht_am) > ALT)
  useEffect(() => {
    if (!faellig || still.current || demoMode) return
    still.current = true
    abrufen().then(neu, () => {})
  }, [faellig, neu])
  // Ein Terminplan, der den ganzen Tag offen steht, holt weiter neue Termine
  const frisch = useRef(neu); useEffect(() => { frisch.current = neu })
  useEffect(() => {
    if (!hat || demoMode) return
    const t = setInterval(() => { if (!document.hidden) abrufen().then(() => frisch.current(), () => {}) }, ALT)
    return () => clearInterval(t)
  }, [hat])
  return { aktiv, busy, fehlt: Boolean(quellen.error || termine.error), nochmal: neu, termine: termine.data?.von === von.getTime() ? termine.data.l : [], holen: () => run(async () => { await abrufen(); neu() }, 'Google Kalender abgerufen') }
}

/** Eine Zeile im Terminplan: Stand und Knopf zum Nachladen */
export function GoogleStand({ g }) {
  if (g.fehlt) return <p className="kal-google kal-fehler">Google-Termine nicht geladen. <button type="button" className="link" onClick={g.nochmal}>Nochmal laden</button></p>
  if (!g.aktiv.length) return null
  const fehler = g.aktiv.filter((k) => k.fehler), alt = g.aktiv.map((k) => k.geholt_am).filter(Boolean).sort()[0]
  return <p className="kal-google"><i className="art-google" aria-hidden="true" /> {g.aktiv.map((k) => k.name).join(', ')}: {alt ? `Stand ${stand(alt)} Uhr` : 'noch nicht abgerufen'}
    {!demoMode && <> · <button type="button" className="link" disabled={g.busy} onClick={g.holen}>Jetzt abrufen</button></>}
    {fehler.map((k) => <span key={k.id} className="kal-fehler"> {k.name}: {k.fehler}</span>)}</p>
}

export function GoogleTermin({ t, onClose }) {
  const letzter = plusTage(new Date(new Date(t.ende).getTime() - 1), 0), mehr = datum(t.start) !== datum(letzter)
  return <Modal title={t.titel} onClose={onClose} footer={<Btn onClick={onClose}>Schließen</Btn>}>
    <dl className="kv"><dt>Wann</dt><dd>{t.ganztags ? `${datum(t.start)}${mehr ? ` bis ${datum(letzter)}` : ''}, ganztägig` : `${datum(t.start)}, ${uhr(t.start)} bis ${mehr ? `${datum(t.ende)}, ` : ''}${uhr(t.ende)} Uhr`}</dd>
      {t.ort && <><dt>Ort</dt><dd>{t.ort}</dd></>}<dt>Kalender</dt><dd>{t.kalender}</dd></dl>
    <p className="muted">Aus Google. Ändern oder löschen kannst du den Termin nur dort.{t.sperrt && t.belegt ? ' In dieser Zeit können Kunden online nichts buchen.' : ''}</p>
  </Modal>
}

const LEER = { name: 'Google Kalender', adresse: '', nur_belegt: false, sperrt: true }

/** Terminplan → Buchung einrichten: Kalender verbinden, einstellen, trennen */
export function GoogleEinrichten() {
  const quellen = useLoad(() => falls(rpc('kalender_quellen', {}), null)), dialog = useDialog()
  const [f, setF] = useState(null), [run, busy] = useAction()
  if (quellen.data === null && !quellen.loading) return <Card title="Google Kalender"><p className="muted">Dafür fehlt der Datenbank noch die Erweiterung 115.</p></Card>
  const setzen = (k) => rpc('kalender_quelle_setzen', { p_id: k.id || null, p_name: k.name, p_adresse: k.adresse || null, p_nur_belegt: k.nur_belegt, p_sperrt: k.sperrt, p_aktiv: k.aktiv ?? true })
  const holen = () => run(async () => { try { await abrufen() } finally { quellen.reload() } }, demoMode ? 'In der Demo sind die Termine fest eingetragen' : 'Abgerufen')
  const verbinden = () => run(async () => { await setzen(f); setF(null); quellen.reload(); try { await abrufen() } finally { quellen.reload() } }, 'Kalender verbunden')
  const aendern = (k, was) => run(async () => { await setzen({ ...k, ...was }); quellen.reload(); if (was.nur_belegt === false) await abrufen().catch(() => {}) }, 'Gespeichert')
  const trennen = (k) => run(async () => {
    if (!(await dialog.confirm(`„${k.name}“ trennen? Seine Termine verschwinden aus dem Terminplan. In Google ändert sich nichts.`, { ok: 'Trennen', danger: true, title: 'Kalender trennen' }))) return false
    await rpc('kalender_quelle_trennen', { p_id: k.id }); quellen.reload()
  }, 'Getrennt')
  const liste = quellen.data || []
  return (
    <Card title="Google Kalender" actions={<>{liste.length > 0 && <Btn className="small" disabled={busy} onClick={holen}>Jetzt abrufen</Btn>}{!f && <Btn className="small" onClick={() => setF(LEER)}>+ Kalender verbinden</Btn>}</>}>
      <Loading state={quellen} />
      <p className="muted" style={{ marginTop: 0 }}>Termine aus Google erscheinen im Terminplan. Die App liest nur und ändert in Google nichts.</p>
      {liste.map((k) => (
        <div key={k.id} className="google-quelle">
          <div><b>{k.name}</b> {k.fehler ? <Badge color="rot">Fehler</Badge> : !k.aktiv ? <Badge>aus</Badge> : null}
            <div className={k.fehler ? 'kal-fehler' : 'muted'}>{k.fehler || (k.geholt_am ? `${k.anzahl} Termine, Stand ${stand(k.geholt_am)} Uhr` : 'Noch nicht abgerufen')}</div></div>
          <label className="field check"><input type="checkbox" checked={k.aktiv} disabled={busy} onChange={(e) => aendern(k, { aktiv: e.target.checked })} /> Im Terminplan zeigen</label>
          <label className="field check"><input type="checkbox" checked={k.nur_belegt} disabled={busy} onChange={(e) => aendern(k, { nur_belegt: e.target.checked })} /> Nur „Belegt“ zeigen, ohne Titel und Ort</label>
          <label className="field check"><input type="checkbox" checked={k.sperrt} disabled={busy} onChange={(e) => aendern(k, { sperrt: e.target.checked })} /> In dieser Zeit keine Online-Termine anbieten</label>
          <button type="button" className="link" disabled={busy} onClick={() => trennen(k)}>Trennen</button>
        </div>
      ))}
      {!liste.length && !f && !quellen.loading && <p>Noch kein Kalender verbunden.</p>}
      {f && <form onSubmit={(e) => { e.preventDefault(); verbinden() }}>
        <ol className="google-schritte">
          <li>Am PC <a href="https://calendar.google.com/calendar/u/0/r/settings" target="_blank" rel="noreferrer">Google Kalender, Einstellungen</a> öffnen.</li>
          <li>Links unter „Einstellungen für meine Kalender“ den Kalender anklicken.</li>
          <li>Ganz unten bei „Privatadresse im iCal-Format“ auf Kopieren klicken und hier einfügen.</li>
        </ol>
        <div className="form">
          <Field label="Name im Terminplan"><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Privatadresse im iCal-Format" wide hint="Wer diese Adresse kennt, kann den Kalender lesen. Hier wird sie nach dem Speichern nicht mehr angezeigt."><input value={f.adresse} autoComplete="off" spellCheck={false} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" onChange={(e) => setF({ ...f, adresse: e.target.value })} /></Field>
        </div>
        <label className="field check"><input type="checkbox" checked={f.nur_belegt} onChange={(e) => setF({ ...f, nur_belegt: e.target.checked })} /> Nur „Belegt“ zeigen, ohne Titel und Ort (gut für private Kalender)</label>
        <label className="field check"><input type="checkbox" checked={f.sperrt} onChange={(e) => setF({ ...f, sperrt: e.target.checked })} /> In dieser Zeit keine Online-Termine anbieten</label>
        <div className="actions"><Btn type="button" onClick={() => setF(null)}>Abbrechen</Btn><Btn variant="primary" type="submit" disabled={busy || !f.adresse.trim() || !f.name.trim()}>Verbinden</Btn></div>
      </form>}
    </Card>
  )
}
