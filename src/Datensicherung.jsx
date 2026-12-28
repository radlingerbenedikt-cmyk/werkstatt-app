import { Fragment, useRef, useState } from 'react'
import JSZip from 'jszip'
import { supabase, q, rpc, demoMode } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Field, Loading, Table, useAction, useLoad } from './ui'
import { datumZeit, download, isoDatum } from './lib/format'
import { ERNSTFALL } from './lib/ernstfall'
import { blattDrucken } from './lib/blatt'
import { nachtProblem, nachtZeilen } from './lib/sicherungsstand'
import { MIN_PASSWORT, belegeMitSupabase, seiteMitSupabase, sicherungErstellen, sicherungPruefen, brauchtPasswort } from '../supabase/functions/datensicherung/kern.js'

const groesse = (b) => (b == null ? '–' : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)

function Nachtsicherung() {
  const stand = useLoad(() => rpc('sicherung_stand'))
  if (demoMode) return <p className="muted">In der echten App läuft zusätzlich jede Nacht eine Sicherung, auf Wunsch auch zu einem zweiten Anbieter außer Haus. In der Demo gibt es sie nicht.</p>
  if (!stand.data) return <Loading state={stand} />
  const problem = nachtProblem(stand.data)
  const { fehler, seit, soll_extern: aussen } = stand.data
  return (
    <>
      <dl className="kv" style={{ marginBottom: 14 }}>{nachtZeilen(stand.data).map(([name, text]) => <Fragment key={name}><dt>{name}</dt><dd>{text}</dd></Fragment>)}</dl>
      {(problem || fehler) && <div className="hinweis" role="alert">⚠ {[problem, fehler].filter(Boolean).join(' ')}</div>}
      {!(seit && aussen) && <p className="muted">Einrichten: Anleitung (README), Abschnitt 9.</p>}
    </>
  )
}

export default function Datensicherung() {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [passwort, setPasswort] = useState('')
  const [belege, setBelege] = useState(true)
  const [fortschritt, setFortschritt] = useState('')
  const [pruefung, setPruefung] = useState(null)
  const datei = useRef()
  const log = useLoad(() => q(supabase.from('datensicherung').select('*').order('erstellt_am', { ascending: false }).limit(10)))

  const sichern = () => run(async () => {
    if (passwort && passwort.length < MIN_PASSWORT) throw new Error(`Passwort bitte mit mindestens ${MIN_PASSWORT} Zeichen – oder leer lassen`)
    const s = await sicherungErstellen({
      seite: seiteMitSupabase(supabase), JSZip, dateien: belege && !demoMode ? belegeMitSupabase(supabase) : null, passwort: passwort || null, status: setFortschritt,
      info: { firma: firma?.name || null, art: 'manuell', quelle: demoMode ? 'demo' : 'app' },
    })
    const tag = isoDatum()
    const name = `sicherung-${(firma?.name || 'werkstatt').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '')}-${tag}${s.verschluesselt ? '-verschluesselt' : ''}.zip`
    setFortschritt('Speichere Datei …')
    const gespeichert = await download(new Blob([s.bytes], { type: 'application/zip' }), name).finally(() => setFortschritt(''))
    if (!gespeichert) throw new Error('Nicht gespeichert – du hast das Speichern abgebrochen.')
    await q(supabase.from('datensicherung').insert({ art: 'manuell', datei: name, bytes: s.bytes.length, tabellen: s.manifest.tabellen.length,
      datensaetze: s.manifest.datensaetze, sha256: s.sha256, verschluesselt: s.verschluesselt }))
    setFortschritt('')
    log.reload()
  }, 'Sicherung erstellt')

  const pruefen = (f) => run(async () => {
    setPruefung(null)
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (!passwort && await brauchtPasswort(bytes, JSZip)) throw new Error('Die Datei ist verschlüsselt – Passwort oben eintragen und nochmal wählen.')
    setPruefung({ name: f.name, ...(await sicherungPruefen({ bytes, passwort, JSZip })) })
  })

  return (
    <Card title="Datensicherung" actions={<Btn variant="primary" onClick={sichern} disabled={busy}>{busy && fortschritt ? fortschritt : '⬇ Sicherung jetzt erstellen'}</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>
        Alle Daten (Kunden, Fahrzeuge, Rechnungen, Lager, Protokolle …) in einer Datei. Am besten an einem zweiten Ort aufbewahren: USB-Stick, Cloud oder beim Steuerberater.
      </p>
      <Nachtsicherung />
      <div className="form">
        <Field label="Passwort (empfohlen)" hint="Mindestens 12 Zeichen. Verschlüsselt die Datei (AES-256). Ohne Passwort kommt niemand mehr an die Daten – gut aufheben!">
          <input type="password" value={passwort} onChange={(e) => setPasswort(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Vorhandene Sicherung prüfen" hint="Öffnet die Datei und vergleicht jede Tabelle mit ihrer Prüfsumme.">
          <input ref={datei} type="file" accept=".zip,.wbak,application/zip" onChange={(e) => { if (e.target.files[0]) pruefen(e.target.files[0]); e.target.value = '' }} aria-label="Sicherung prüfen" />
        </Field>
        {!demoMode && <label className="field check wide"><input type="checkbox" checked={belege} onChange={(e) => setBelege(e.target.checked)} /><span>Rechnungs-PDFs und Belege mitsichern (größere Datei)</span></label>}
      </div>
      {pruefung && (
        <div className={pruefung.ok ? 'info' : 'hinweis'} style={{ marginTop: 12 }}>
          {pruefung.ok
            ? <>✔ <b>{pruefung.name}</b> ist vollständig: {pruefung.manifest.tabellen.length} Tabellen, {pruefung.manifest.datensaetze.toLocaleString('de-DE')} Datensätze{pruefung.manifest.dateien ? `, ${pruefung.manifest.dateien.length.toLocaleString('de-DE')} Belege` : ', ohne Belege'}, erstellt {datumZeit(pruefung.manifest.erstellt_am)}{pruefung.manifest.firma ? ` · ${pruefung.manifest.firma}` : ''}.</>
            : <>⚠ <b>{pruefung.name}</b> ist beschädigt: {pruefung.fehler.join(', ')}</>}
        </div>
      )}
      <details className="ernstfall">
        <summary>Anleitung: üben und zurückspielen</summary>
        {ERNSTFALL.map(([kopf, schritte]) => <Fragment key={kopf}><h4>{kopf}</h4><ol>{schritte.map((t) => <li key={t}>{t}</li>)}</ol></Fragment>)}
        <Btn onClick={() => blattDrucken(`Datensicherung zurückspielen${firma?.name ? ` – ${firma.name}` : ''}`, ERNSTFALL, 'Dieses Blatt und das Sicherungspasswort getrennt aufbewahren. Zuletzt geübt am: ____________  von: ____________')}>Anleitung drucken</Btn>
      </details>
      {(log.data || []).length > 0 && (
        <Table rows={log.data} cols={[
          { key: 'erstellt_am', label: 'Zeit', render: (l) => datumZeit(l.erstellt_am) },
          { key: 'art', label: 'Art', render: (l) => <><Badge color={l.art === 'automatisch' ? 'blau' : 'grau'}>{l.art}</Badge>{l.ausser_haus && <> <Badge color="gruen">außer Haus</Badge></>}</> },
          { key: 'datei', label: 'Datei', render: (l) => <span className="mono">{l.datei}{l.verschluesselt && ' 🔒'}</span> },
          { key: 'datensaetze', label: 'Datensätze', align: 'r', render: (l) => Number(l.datensaetze || 0).toLocaleString('de-DE') },
          { key: 'bytes', label: 'Größe', align: 'r', render: (l) => groesse(l.bytes) },
        ]} />
      )}
    </Card>
  )
}
