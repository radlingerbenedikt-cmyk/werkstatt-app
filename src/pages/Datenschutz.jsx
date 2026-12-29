import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc, demoMode, devJwt } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, Loading, Modal, Page, Table, useAction, useDialog, useLoad } from '../ui'
import { useAendern } from '../useAendern'
import { ImpressumEinstellungen, Widerrufe } from '../Widerrufe'
import { ausLokal, datum, datumZeit, download, lokalInput } from '../lib/format'
import { DIENSTLEISTER, FRIST_TEXT, MASSNAHMEN, VERZEICHNIS, VORGANG, mitarbeiterAbschnitte, monateText, restzeit } from '../lib/datenschutz'

const REITER = [['vorgaenge', 'Anfragen und Pannen'], ['fristen', 'Löschfristen'], ['verzeichnis', 'Verzeichnis'], ['widerruf', 'Widerrufe'], ['angaben', 'Impressum und Hinweise']]

export default function Datenschutz() {
  const [params, setParams] = useSearchParams()
  const r = params.get('r') || 'vorgaenge'
  return (
    <Page title="Datenschutz" sub="DSGVO, Impressum und Widerruf">
      <div className="reiter">{REITER.map(([k, l]) => <button key={k} className={r === k ? 'an' : ''} onClick={() => setParams(k === 'vorgaenge' ? {} : { r: k })}>{l}</button>)}</div>
      {r === 'vorgaenge' && <Vorgaenge />}
      {r === 'fristen' && <Fristen />}
      {r === 'verzeichnis' && <Verzeichnis />}
      {r === 'widerruf' && <Widerrufe />}
      {r === 'angaben' && <><ImpressumEinstellungen /><Angaben /><FuerMitarbeiter /></>}
    </Page>
  )
}

const HILFE = {
  auskunft: 'Kunde öffnen → Datenschutz → „Auskunft als PDF“. Vorher prüfen, ob die Person wirklich der Kunde ist.',
  loeschung: 'Kunde öffnen → Datenschutz → „Kundendaten löschen“. Rechnungen bleiben wegen der Aufbewahrungspflicht.',
  berichtigung: 'Kunde öffnen → „Bearbeiten“ und die Angaben ändern.',
  widerspruch: 'Kunde öffnen → „erinnern erlaubt“ ausschalten. Das beendet auch Einwilligungen in Werbung.',
  einschraenkung: 'Daten nicht weiter verwenden, bis die Frage geklärt ist, und das im Kunden notieren.',
  panne: 'Verlorenes Gerät: Einstellungen → Zugänge → „Abmelden“ oder „Sperren“. Dann innerhalb von 72 Stunden entscheiden, ob die Aufsichtsbehörde informiert werden muss. Bei hohem Risiko auch die Betroffenen informieren.',
}

function Vorgaenge() {
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [offen, setOffen] = useState(null)
  const state = useLoad(() => q(supabase.from('datenschutz_vorgang').select('*, kunde(anzeigename)').order('status', { ascending: false }).order('frist').limit(300)))
  const aendern = useAendern()
  const neu = (art) => setOffen({ art, betreff: '', notiz: '', eingang: lokalInput(new Date()), ergebnis: '' })
  const speichern = (erledigt) => run(async () => {
    const o = offen
    if (new Date(ausLokal(o.eingang)) > new Date(Date.now() + 60000)) throw new Error('Der Eingang kann nicht in der Zukunft liegen. Davon hängt die Frist ab.')
    const werte = { betreff: o.betreff.trim(), notiz: o.notiz || null, eingang_am: new Date(ausLokal(o.eingang)).toISOString() }
    if (o.id) { if (!(await aendern('datenschutz_vorgang', { ...werte, ergebnis: o.ergebnis || null, status: erledigt ? 'erledigt' : 'offen' }, undefined, state.data.find((x) => x.id === o.id)))) return false }
    else await q(supabase.from('datenschutz_vorgang').insert({ ...werte, art: o.art }))
    setOffen(null); state.reload()
  }, erledigt ? 'Vorgang abgeschlossen' : 'Gespeichert')
  const zu = offen?.status === 'erledigt'
  return (
    <Card title="Vorgänge" actions={<><Btn className="small" onClick={() => neu('panne')}>Datenpanne melden</Btn><Btn className="small" variant="primary" onClick={() => neu('auskunft')}>+ Anfrage</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>Anfragen von Kunden müssen innerhalb eines Monats beantwortet sein. Bei einer Datenpanne sind es 72 Stunden.</p>
      <Loading state={state} />
      <Table rows={state.data} empty="Keine Vorgänge" onRow={(v) => setOffen({ ...v, notiz: v.notiz || '', ergebnis: v.ergebnis || '', eingang: lokalInput(v.eingang_am) })} cols={[
        { key: 'betreff', label: 'Vorgang', handy: 'l1', render: (v) => <b>{v.betreff}</b> },
        { key: 'art', label: 'Art', handy: 'l2', render: (v) => VORGANG[v.art] },
        { key: 'eingang_am', label: 'Eingang', handy: 'r2', render: (v) => datum(v.eingang_am) },
        { key: 'status', label: 'Stand', handy: 'r1', render: (v) => { const x = restzeit(v.frist); return v.status === 'erledigt' ? <Badge color="gruen">erledigt</Badge> : <Badge color={x.ton}>{x.text}</Badge> } },
      ]} />
      {offen && <Modal title={offen.id ? VORGANG[offen.art] : offen.art === 'panne' ? 'Datenpanne melden' : 'Anfrage aufnehmen'} onClose={() => setOffen(null)} footer={<>
        <Btn onClick={() => setOffen(null)}>{zu ? 'Schließen' : 'Abbrechen'}</Btn>
        {!zu && <Btn variant={offen.id ? 'default' : 'primary'} disabled={busy || !offen.betreff.trim() || !offen.eingang} onClick={() => speichern(false)}>Speichern</Btn>}
        {!zu && offen.id && <Btn variant="primary" disabled={busy || !offen.ergebnis.trim()} onClick={() => speichern(true)}>Abschließen</Btn>}</>}>
        {!zu && HILFE[offen.art] && <div className="info" style={{ marginBottom: 12 }}>{HILFE[offen.art]}</div>}
        <div className="form">
          {!offen.id && offen.art !== 'panne' && <Field label="Was möchte der Kunde?"><select value={offen.art} onChange={(e) => setOffen({ ...offen, art: e.target.value })}>{['auskunft', 'loeschung', 'berichtigung', 'widerspruch', 'einschraenkung'].map((a) => <option key={a} value={a}>{VORGANG[a]}</option>)}</select></Field>}
          <Field label={offen.art === 'panne' ? 'Bekannt seit' : 'Eingegangen am'}><input type="datetime-local" disabled={zu} value={offen.eingang} onChange={(e) => setOffen({ ...offen, eingang: e.target.value })} /></Field>
          <Field label={offen.art === 'panne' ? 'Was ist passiert?' : 'Wer fragt an?'} wide><input value={offen.betreff} disabled={zu} maxLength={200} onChange={(e) => setOffen({ ...offen, betreff: e.target.value })} /></Field>
          <Field label={offen.art === 'panne' ? 'Welche Daten, wie viele Personen, welche Folgen?' : 'Notiz'} wide><textarea rows={3} disabled={zu} maxLength={4000} value={offen.notiz} onChange={(e) => setOffen({ ...offen, notiz: e.target.value })} /></Field>
          {offen.id && <Field label="Ergebnis" hint={zu ? `Abgeschlossen am ${datumZeit(offen.erledigt_am)}` : 'Zum Abschließen nötig. Danach bleibt der Eintrag als Nachweis unverändert.'} wide><textarea rows={2} disabled={zu} maxLength={4000} value={offen.ergebnis} onChange={(e) => setOffen({ ...offen, ergebnis: e.target.value })} /></Field>}
        </div>
        {offen.kunde_id && <button className="link" onClick={() => nav(`/kunden/${offen.kunde_id}`)}>Kunde öffnen</button>}
      </Modal>}
    </Card>
  )
}

function Fristen() {
  const dialog = useDialog()
  const [run, busy] = useAction()
  // Mitarbeiterkonten bekommen einen Hinweis statt einer abgelehnten Anfrage
  const state = useLoad(async () => (!demoMode && !devJwt && (await supabase.rpc('zugang_ich')).data?.chef === false ? 'nur-chef' : rpc('loeschfristen_stand')))
  if (state.data === 'nur-chef') return <Card title="Löschfristen"><p className="muted" style={{ margin: 0 }}>Löschfristen sieht und ändert nur ein Chef-Konto.</p></Card>
  const liste = Object.keys(FRIST_TEXT).map((a) => (state.data || []).find((x) => x.art === a)).filter(Boolean)
  const setzen = (l, m) => run(async () => { await rpc('loeschfrist_setzen', { p_art: l.art, p_monate: m }); state.reload() }, 'Frist gespeichert')
  return (
    <Card title="Löschfristen">
      <p className="muted" style={{ marginTop: 0 }}>Gelöscht wird nur, wenn du auf „Löschen“ klickst. Rechnungen sind ausgenommen, sie bleiben 8 Jahre ab Jahresende. Die Zeiten sind Vorschläge, bitte für deinen Betrieb prüfen.</p>
      <Loading state={state} />
      {state.data && liste.map((l) => {
        const stufen = [...new Set([1, 3, 6, 12, 24, 36, 48, 72, 96, 120, l.minimum, l.monate].filter((m) => m && m >= l.minimum))].sort((a, b) => a - b)
        return (
          <div key={l.art} className="dok-zeile">
            <span style={{ flex: '1 1 260px' }}><b>{FRIST_TEXT[l.art][0]}</b><br /><span className="muted">{FRIST_TEXT[l.art][1]}</span></span>
            <select aria-label={`Frist: ${FRIST_TEXT[l.art][0]}`} style={{ width: 'auto' }} disabled={busy} value={l.monate ?? ''} onChange={(e) => setzen(l, e.target.value ? Number(e.target.value) : null)}>
              {stufen.map((m) => <option key={m} value={m}>{monateText(m)}</option>)}<option value="">nie</option></select>
            <Btn className="small" disabled={busy || !l.faellig} onClick={() => run(async () => {
              if (!(await dialog.confirm(`${FRIST_TEXT[l.art][0]}: ${l.faellig} fällig.\n\nDas Löschen lässt sich nicht rückgängig machen. Große Mengen werden in Schritten gelöscht.`, { ok: 'Löschen', danger: true }))) return false
              await rpc('loeschfrist_ausfuehren', { p_art: l.art }); state.reload()
            }, 'Gelöscht')}>{l.faellig ? `${l.faellig} löschen` : 'nichts fällig'}</Btn>
          </div>
        )
      })}
    </Card>
  )
}

function Verzeichnis() {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const pdf = () => run(async () => {
    const fristen = await q(supabase.from('loeschfrist').select('art, monate'))
    const { verzeichnisPdf } = await import('../lib/dokument-pdf')
    return download(await verzeichnisPdf({ F: firma, verzeichnis: VERZEICHNIS, massnahmen: MASSNAHMEN,
      fristen: fristen.filter((x) => FRIST_TEXT[x.art]).map((x) => `${FRIST_TEXT[x.art][0]}: ${monateText(x.monate)}${x.monate ? ` ${FRIST_TEXT[x.art][1]}` : ''}`) }), 'verarbeitungsverzeichnis.pdf', 'application/pdf')
  })
  return (
    <>
      <Card title="Verzeichnis der Verarbeitungen" actions={<Btn variant="primary" className="small" disabled={busy} onClick={pdf}>Als PDF</Btn>}>
        <p className="muted" style={{ marginTop: 0 }}>Vorlage nach Art. 30 DSGVO, passend zu dieser App. Ergänze, was du außerhalb der App machst, zum Beispiel Lohnabrechnung oder Videoüberwachung.</p>
        {VERZEICHNIS.map((v) => <details key={v.name} className="dok-zeile" style={{ display: 'block' }}><summary><b>{v.name}</b></summary>
          <dl className="kv" style={{ marginTop: 8 }}>{[['Zweck', v.zweck], ['Personen', v.personen], ['Daten', v.daten], ['Grundlage', v.grundlage], ['Empfänger', v.empfaenger], ['Dauer', v.dauer]].flatMap(([a, b]) => [<dt key={a}>{a}</dt>, <dd key={a + 'd'}>{b}</dd>])}</dl></details>)}
      </Card>
      <Card title="Verträge mit Dienstleistern">
        <p className="muted" style={{ marginTop: 0 }}>Mit jedem Dienst, der Kundendaten für dich verarbeitet, brauchst du einen Vertrag zur Auftragsverarbeitung (AVV). Er steht meist im Konto des Anbieters unter „DPA“ oder „Data Processing“.</p>
        <ul>{DIENSTLEISTER.map(([n, w]) => <li key={n}><b>{n}</b>: {w}</li>)}</ul>
      </Card>
      <Card title="Umgesetzter Schutz"><ul style={{ margin: 0 }}>{MASSNAHMEN.map((m) => <li key={m}>{m}</li>)}</ul></Card>
    </>
  )
}

function Angaben() {
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  const [f, setF] = useState({ datenschutz_kontakt: firma?.datenschutz_kontakt || '', datenschutz_aufsicht: firma?.datenschutz_aufsicht || '', datenschutz_url: firma?.datenschutz_url || '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const aendern = useAendern(firma)
  return (
    <Card title="Datenschutzhinweis für Kunden" actions={<Btn variant="primary" className="small" disabled={busy} onClick={() => run(async () => {
      const url = f.datenschutz_url.trim()
      if (url && !/^https:\/\/\S+$/.test(url)) throw new Error('Die Adresse muss mit https:// beginnen.')
      if (!(await aendern('firma', { datenschutz_kontakt: f.datenschutz_kontakt.trim() || null, datenschutz_aufsicht: f.datenschutz_aufsicht.trim() || null, datenschutz_url: url || null }))) return false
      await reloadFirma()
    }, 'Gespeichert')}>Speichern</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Er ist bei Online-Termin, Kundenportal und Freigabe verlinkt und übernimmt deine Firmendaten und Löschfristen. <a href="#/datenschutz-hinweis" target="_blank" rel="noreferrer noopener">Hinweis ansehen</a></p>
      <div className="form">
        <Field label="Kontakt für Datenschutz" hint="Leer lassen, wenn es die normale Firmenadresse ist."><input value={f.datenschutz_kontakt} onChange={set('datenschutz_kontakt')} /></Field>
        <Field label="Zuständige Aufsichtsbehörde" hint="Freiwillig, hilft dem Kunden. In Bayern für Betriebe: Bayerisches Landesamt für Datenschutzaufsicht, Ansbach"><input value={f.datenschutz_aufsicht} onChange={set('datenschutz_aufsicht')} /></Field>
        <Field label="Ausführliche Datenschutzerklärung (Link)" wide><input type="url" value={f.datenschutz_url} onChange={set('datenschutz_url')} placeholder="https://…" /></Field>
      </div>
    </Card>
  )
}

/** Auch die eigenen Leute müssen wissen, was über sie gespeichert wird (Art. 13 DSGVO) */
function FuerMitarbeiter() {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const state = useLoad(() => rpc('datenschutz_angaben'))
  const pdf = () => run(async () => {
    const { mitarbeiterPdf } = await import('../lib/dokument-pdf')
    return download(await mitarbeiterPdf({ F: firma, abschnitte: mitarbeiterAbschnitte(state.data) }), 'datenschutz-mitarbeiter.pdf', 'application/pdf')
  })
  return (
    <Card title="Information für Mitarbeiter" actions={<Btn className="small" disabled={busy || !state.data} onClick={pdf}>Als PDF</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Der Text ist eine Vorlage, bitte prüfen. Gib ihn jedem, bevor er mit der App arbeitet, und hebe das unterschriebene Blatt auf. Es bestätigt nur den Empfang. Gibt es einen Betriebsrat, muss er der Zeiterfassung zustimmen.</p>
      <Loading state={state} />
      {state.data && <details className="aufklapp"><summary>Text ansehen</summary>
        {mitarbeiterAbschnitte(state.data).map(([t, x]) => <section key={t}><h3 style={{ margin: '16px 0 4px' }}>{t}</h3><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{x}</p></section>)}</details>}
    </Card>
  )
}
