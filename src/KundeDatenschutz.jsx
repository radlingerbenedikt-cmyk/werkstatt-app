import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Badge, Btn, Card, Field, Modal, useAction, useDialog, useLoad } from './ui'
import { useFirma } from './App'
import { datum, download, isoDatum } from './lib/format'
import { falls } from './lib/ladefehler'
import { ZWECK, auskunftAbschnitte, hinweisAbschnitte, monateText } from './lib/datenschutz'

const fehlt = (e) => /PGRST20[25]|does not exist|schema cache|Unbekannte Tabelle/i.test(`${e?.code} ${e?.message}`)

/** Karte am Kunden: Einwilligungen, Auskunft, Anonymisieren (Migration 067) */
export default function KundeDatenschutz({ k, onChange }) {
  const { firma } = useFirma()
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [neu, setNeu] = useState(null)
  const [loeschen, setLoeschen] = useState(null)
  const liste = useLoad(() => q(supabase.from('einwilligung').select('*').eq('kunde_id', k.id).order('erteilt_am', { ascending: false })).catch((e) => { if (fehlt(e)) return null; throw e }), [k.id])
  if (liste.data === null && !liste.loading && !liste.error) return <Card title="Datenschutz"><p className="muted" style={{ margin: 0 }}>Dafür fehlt Migration 067 in der Datenbank.</p></Card>
  if (k.anonymisiert_am) return <Card title="Datenschutz"><p style={{ margin: 0 }}>Am {datum(k.anonymisiert_am)} anonymisiert. Nur Unterlagen mit Aufbewahrungsfrist sind noch vorhanden.</p></Card>

  const auskunft = (art) => run(async () => {
    const j = await rpc('kunde_auskunft', { p_kunde: k.id })
    j.widerrufe = await falls(q(supabase.from('widerruf').select('name, vertrag, email, eingang_am, status, ergebnis').eq('kunde_id', k.id)), [])   // Störung: lieber keine Auskunft als eine unvollständige
    const name = `auskunft-${k.kundennr}-${isoDatum()}`
    if (art === 'json') return download(new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' }), `${name}.json`)
    const { auskunftPdf } = await import('./lib/dokument-pdf')
    const angaben = await rpc('datenschutz_angaben')
    return download(await auskunftPdf({ F: firma, name: k.anzeigename, abschnitte: auskunftAbschnitte(j), hinweise: hinweisAbschnitte(angaben).slice(1, -1) }), `${name}.pdf`, 'application/pdf')
  }, 'Auskunft erstellt. Vor der Herausgabe Identität prüfen und Notizen durchsehen.')

  return (
    <Card title="Datenschutz" actions={<><Btn className="small" disabled={busy} onClick={() => auskunft('pdf')}>Auskunft als PDF</Btn><Btn className="small" disabled={busy} onClick={() => auskunft('json')}>Als Datei (JSON)</Btn></>}>
      {(liste.data || []).map((e) => (
        <div key={e.id} className="dok-zeile">
          <span><b>{ZWECK[e.zweck]}</b> <span className="muted">seit {datum(e.erteilt_am)} · {e.quelle}</span> {e.widerrufen_am && <Badge color="rot">widerrufen {datum(e.widerrufen_am)}</Badge>}</span>
          {!e.widerrufen_am && <Btn className="small" onClick={() => run(async () => {
            if (!(await dialog.confirm(`Einwilligung „${ZWECK[e.zweck]}“ widerrufen?`, { ok: 'Widerrufen' }))) return false
            await q(supabase.from('einwilligung').update({ widerrufen_am: new Date().toISOString() }).eq('id', e.id)); liste.reload()
          }, 'Widerruf eingetragen')}>Widerrufen</Btn>}
        </div>
      ))}
      {liste.data?.length === 0 && <p className="muted" style={{ marginTop: 0 }}>Keine Einwilligung in Werbung eingetragen.</p>}
      <div className="actions" style={{ marginTop: 12 }}>
        <Btn className="small" onClick={() => setNeu({ zweck: 'werbung_email', quelle: '' })}>+ Einwilligung eintragen</Btn>
        <Btn className="small" disabled={busy} onClick={() => run(async () => setLoeschen({ grund: 'Wunsch des Kunden', ...(await rpc('kunde_loeschvorschau', { p_kunde: k.id })) }))}>Kundendaten löschen …</Btn>
      </div>
      {neu && <Modal title="Einwilligung eintragen" onClose={() => setNeu(null)} footer={<><Btn onClick={() => setNeu(null)}>Abbrechen</Btn><Btn variant="primary" disabled={busy || !neu.quelle.trim()} onClick={() => run(async () => {
        await q(supabase.from('einwilligung').insert({ kunde_id: k.id, zweck: neu.zweck, quelle: neu.quelle.trim() })).catch((e) => { throw /einwilligung_gueltig|duplicate/.test(e.message) ? new Error('Dafür gibt es schon eine gültige Einwilligung.') : e })
        setNeu(null); liste.reload()
      }, 'Einwilligung gespeichert')}>Speichern</Btn></>}>
        <div className="form">
          <Field label="Wofür" wide><select value={neu.zweck} onChange={(e) => setNeu({ ...neu, zweck: e.target.value })}>{Object.entries(ZWECK).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>
          <Field label="Wie wurde sie erteilt?" hint="Im Streitfall musst du sie nachweisen können, am besten schriftlich." wide><input value={neu.quelle} maxLength={300} onChange={(e) => setNeu({ ...neu, quelle: e.target.value })} placeholder="z. B. Formular vom 12.3., liegt im Ordner" /></Field>
        </div>
      </Modal>}
      {loeschen && <Modal title={`${k.anzeigename} löschen`} onClose={() => setLoeschen(null)} footer={<><Btn onClick={() => setLoeschen(null)}>Abbrechen</Btn>
        {!loeschen.hindernisse.length && <Btn variant="danger" disabled={busy || !loeschen.grund.trim() || !loeschen.sicher} onClick={() => run(async () => {
          await rpc('kunde_anonymisieren', { p_kunde: k.id, p_grund: loeschen.grund }); setLoeschen(null); onChange()
        }, 'Kundendaten gelöscht')}>Endgültig löschen</Btn>}</>}>
        {loeschen.hindernisse.length > 0
          ? <><p style={{ marginTop: 0 }}>Das geht im Moment noch nicht:</p><ul>{loeschen.hindernisse.map((h) => <li key={h}>{h}</li>)}</ul></>
          : <>
            <p style={{ marginTop: 0 }}><b>Sofort weg:</b> Name, Anschrift, Telefon, E-Mail, Notizen, Kennzeichen, Fahrgestellnummer, Chat, Teamnachrichten zum Auftrag, E-Mail-Verlauf, Erinnerungen, Terminanfragen und Portal-Link. Auch im Änderungsprotokoll.</p>
            <p><b>Bleibt vorerst:</b></p>
            <ul>
              <li>{loeschen.rechnungen} Rechnungen mit Name und Anschrift, dazu die E-Mails mit diesen Rechnungen (gesetzliche Aufbewahrung)</li>
              {loeschen.fotos > 0 && <li>{loeschen.fotos} Fotos und Unterschriften am Auftrag, Löschfrist: {monateText(loeschen.fristen.auftragsbeweise)}</li>}
              {loeschen.dokumente + loeschen.unfaelle > 0 && <li>{loeschen.dokumente} Dokumente und {loeschen.unfaelle} Unfallakten, Löschfrist: {monateText(loeschen.fristen.dokumente)}</li>}
              {loeschen.leihvertraege > 0 && <li>{loeschen.leihvertraege} Leihwagen-Verträge, Löschfrist: {monateText(loeschen.fristen.schriftverkehr)}</li>}
            </ul>
            <Field label="Grund" wide><input value={loeschen.grund} maxLength={500} onChange={(e) => setLoeschen({ ...loeschen, grund: e.target.value })} /></Field>
            <label className="field check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!loeschen.sicher} onChange={(e) => setLoeschen({ ...loeschen, sicher: e.target.checked })} /><span>Mir ist klar, dass sich das nicht rückgängig machen lässt.</span></label>
          </>}
      </Modal>}
    </Card>
  )
}
