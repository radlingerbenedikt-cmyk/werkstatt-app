import { useNeu } from '../useNeu'
import LoeschKnopf from '../LoeschKnopf'
import KontaktKnoepfe from '../KontaktKnoepfe'
import { Ordnen, OrdnenKnopf, useOrdnung } from '../Ordnen'
import { neuesTicket } from '../lib/tickets'
import { fahrzeugCode } from '../lib/etiketten'
import { qrDataUrl } from '../lib/girocode'
import Technikarchiv from './Technikarchiv'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { laender } from '../lib/land'
import { gleicheKunden, nummerKern } from '../lib/doppelkunde'
import { fahrzeugFinden, normKz } from '../lib/fahrzeugtreffer'
import { BREMSE, bremseTermin } from '../lib/bremse'
import { Field, AeltereLaden, Badge, Btn, Card, In, Kennzeichen, Loading, Modal, Page, Sel, Table, Txt, useAction, useDialog, useForm, useLoad, useToast } from '../ui'
import { useFirma } from '../App'
import { NachrichtModal } from '../Annahme'
import { signatur } from '../MailVersand'
import { TYPEN, anrede, portalLink } from '../lib/kundentexte'
import { portalAktiv } from '../lib/kundenlink'
import { datumPflicht, finHinweis, finKern, finPruefziffer, huVorbei, monatText } from '../lib/eingabe'
import { emailFehler, kennzeichenFehler, kennzeichenUeblich, kmFehler, plzFehler, pruefen, telefonFehler, ustIdFehler, zwischen } from '../lib/gueltig'
import DatumEin from '../DatumEin'
import { portalLinkFuer } from '../lib/portallink'
import ChatThread from '../ChatThread'
import KundeDatenschutz from '../KundeDatenschutz'
import Fahrzeugtechnik from './Fahrzeugtechnik'
import MaintenancePro from './MaintenancePro'
import Betriebsstoffe from './Betriebsstoffe'
import Wartungsintervalle from './Wartungsintervalle'
import { clean, datum, eur, isoDatum, num, pick } from '../lib/format'
import { AUFTRAG_STATUS, sucheFahrzeuge, sucheKunden } from '../lib/daten'
import { darf } from '../lib/rechte'
import { useAendern } from '../useAendern'
import { ScheinFenster } from '../ScheinMaske'

const KUNDE_FELDER = ['typ', 'anrede', 'vorname', 'nachname', 'firmenname', 'strasse', 'plz', 'ort', 'land', 'telefon',
  'mobil', 'email', 'ust_id', 'leitweg_id', 'ist_kooperationspartner', 'aufschlag_prozent', 'zahlungsziel_tage', 'notiz', 'aktiv', 'alt_nr']

export default function Kunden() {
  const nav = useNavigate()
  const [term, setTerm] = useState('')
  const [neu, setNeu] = useState(false)
  const [max, setMax] = useState(50)
  const [alte, setAlte] = useState(false)
  const state = useLoad(() => sucheKunden(term, max, '*, fahrzeug(kennzeichen, aktiv)', { auchAlte: alte }), [term, max, alte])
  return (
    <Page title="Kunden & Fahrzeuge" actions={<Btn variant="primary" onClick={() => setNeu(true)}>+ Neuer Kunde</Btn>}>
      <div className="toolbar breit">
        <input placeholder="Name, Kundennr., Telefon, Ort …" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus />
        <KennzeichenSuche />
        <label className="historie-schalter"><input type="checkbox" checked={alte} onChange={(e) => setAlte(e.target.checked)} /> auch stillgelegte</label>
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty={term.trim() ? 'Kein Kunde gefunden. Andere Schreibweise oder Telefonnummer versuchen.' : <>Noch keine Kunden. Den ersten legst du oben mit „+ Neuer Kunde“ oder direkt beim <Link to="/checkin">Check-in</Link> an.{darf('einstellungen') && <> Eine Liste aus dem alten Programm liest die <Link to="/datenuebernahme">Datenübernahme</Link> ein.</>}</>} onRow={(k) => nav(`/kunden/${k.id}`)} cols={[
          { key: 'kundennr', handy: 'r1', label: 'Nr.', sort: (k) => k.kundennr },
          { key: 'anzeigename', handy: 'l1', label: 'Name', sort: (k) => k.anzeigename, start: true, render: (k) => <>{k.anzeigename} {k.aktiv === false && <Badge>stillgelegt</Badge>} {k.ist_kooperationspartner && <Badge color="orange">Partner</Badge>}</> },
          { key: 'typ', handy: 'weg', label: 'Typ', sort: (k) => k.typ, render: (k) => (k.typ === 'gewerbe' ? 'Gewerbe' : 'Privat') },
          { key: 'autos', handy: 'l3', label: 'Autos', render: (k) => { const l = (k.fahrzeug || []).filter((f) => f.aktiv && f.kennzeichen); return <span className="muted">{l.slice(0, 3).map((f) => f.kennzeichen).join(', ')}{l.length > 3 && ` +${l.length - 3}`}</span> } },
          { key: 'ort', handy: 'l2', label: 'Ort', sort: (k) => k.ort, render: (k) => [k.plz, k.ort].filter(Boolean).join(' ') },
          { key: 'telefon', handy: 'r2', label: 'Telefon', render: (k) => k.mobil || k.telefon },
        ]} />
        {state.data?.length >= max && <div className="hinweis" style={{ marginTop: 12 }}>Hier stehen die ersten {max} Kunden nach Alphabet. Die Suche geht über alle. <Btn onClick={() => setMax(max * 4)}>Mehr laden</Btn></div>}
      </Card>
      {neu && <KundeForm onClose={() => setNeu(false)} onSaved={(k) => nav(`/kunden/${k.id}`)} />}
    </Page>
  )
}

function KennzeichenSuche() {
  const nav = useNavigate()
  const [kz, setKz] = useState('')
  const [liste, setListe] = useState([])
  const [run] = useAction()
  const suchen = (e) => {
    e.preventDefault()
    run(async () => {
      const t = kz.trim()
      const r = t ? await sucheFahrzeuge(t, { felder: 'id, kennzeichen, fin, aktiv, kunde_id, kunde(anzeigename)', auchAlte: true, max: 10 }) : []
      if (!r.length) throw new Error('Kein Fahrzeug gefunden')
      if (new Set(r.map((x) => x.kunde_id)).size > 1) return setListe(r)
      nav(`/kunden/${r[0].kunde_id}`)
    })
  }
  return (
    <>
    <form onSubmit={suchen} style={{ display: 'flex', gap: 8, flex: '1 1 260px', minWidth: 0 }}>
      <input placeholder="Kennzeichen oder FIN" value={kz} onChange={(e) => setKz(e.target.value)} style={{ minWidth: 0, flex: 1 }} />
      <Btn>Fahrzeug suchen</Btn>
    </form>
      {liste.length > 0 && <Modal title="Mehrere Treffer" onClose={() => setListe([])}>
        {liste.map((x) => <Btn key={x.id} type="button" style={{ display: 'block', width: '100%', minHeight: 44, marginBottom: 8, textAlign: 'left' }} onClick={() => nav(`/kunden/${x.kunde_id}`)}><Kennzeichen kz={x.kennzeichen} ersatz="ohne Kennzeichen" /> · {x.kunde?.anzeigename}{x.aktiv ? '' : ' (nicht mehr aktiv)'}</Btn>)}
      </Modal>}
    </>
  )
}

export function KundeForm({ kunde, onClose, onSaved }) {
  const aendern = useAendern(kunde), anlegen = useNeu('kunde')
  const [f, set] = useForm(kunde || { typ: 'privat', land: 'DE', aktiv: true })
  const [run, busy] = useAction()
  const [doppelt, setDoppelt] = useState(null)
  const speichern = (trotzdem) => run(async () => {
    if (!f.nachname?.trim() && !f.firmenname?.trim()) throw new Error('Name oder Firmenname angeben')
    const alt = (k) => (kunde ? kunde[k] ?? '' : undefined)
    pruefen([['PLZ', f.plz, (v) => plzFehler(v, f.land), alt('plz')], ['Telefon', f.telefon, telefonFehler, alt('telefon')], ['Mobil', f.mobil, telefonFehler, alt('mobil')], ['E-Mail', f.email, emailFehler, alt('email')],
      ['USt-IdNr.', f.ust_id, ustIdFehler, alt('ust_id')], ['Zahlungsziel', f.zahlungsziel_tage, zwischen(0, 365), alt('zahlungsziel_tage')], ['Aufschlag', f.aufschlag_prozent, zwischen(-100, 1000), alt('aufschlag_prozent')]])
    const d = clean(pick(f, KUNDE_FELDER), ['aufschlag_prozent', 'zahlungsziel_tage'])
    if (!kunde && !trotzdem && !anlegen.laeuft()) {
      const suchen = [f.nachname, f.firmenname, f.email, nummerKern(f.telefon), nummerKern(f.mobil)].filter((t) => t?.trim())
      const l = (await Promise.all(suchen.map((t) => sucheKunden(t.trim(), 100)))).flat()
      const da = gleicheKunden([...new Map(l.map((k) => [k.id, k])).values()], f)
      if (da.length) { setDoppelt(da); return false }
    }
    const r = kunde
      ? await aendern('kunde', d)
      : await anlegen(d)
    if (!r) return false
    onSaved?.(r)
    onClose()
  }, 'Kunde gespeichert')
  return (
    <Modal title={kunde ? 'Kunde bearbeiten' : 'Neuer Kunde'} onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={() => speichern()} disabled={busy}>Speichern</Btn></>}>
      {doppelt && <Modal title="Diesen Kunden gibt es vielleicht schon" eingaben={false} onClose={() => setDoppelt(null)}
        footer={<><Btn onClick={() => setDoppelt(null)}>Zurück</Btn><Btn onClick={() => { setDoppelt(null); speichern(true) }} disabled={busy}>Trotzdem neu anlegen</Btn></>}>
        {doppelt.slice(0, 8).map(({ kunde: k, grund }) => <div key={k.id} className="treffer-zeile">
          <div><b>{k.anzeigename}</b> <span className="muted">{k.kundennr}</span><div className="muted">{[grund, [k.plz, k.ort].filter(Boolean).join(' '), k.mobil || k.telefon].filter(Boolean).join(' · ')}</div></div>
          <Btn variant="primary" onClick={() => { onSaved?.(k, true); onClose() }}>Diesen nehmen</Btn></div>)}
      </Modal>}
      <div className="form">
        <Sel f={f} set={set} k="typ" label="Typ" options={[{ value: 'privat', label: 'Privat' }, { value: 'gewerbe', label: 'Gewerbe' }]} />
        <In f={f} set={set} k="firmenname" label="Firmenname" />
        <In f={f} set={set} k="anrede" label="Anrede" />
        <In f={f} set={set} k="vorname" label="Vorname" />
        <In f={f} set={set} k="nachname" label="Nachname" />
        <In f={f} set={set} k="strasse" label="Straße" />
        <In f={f} set={set} k="plz" label="PLZ" inputMode={(f.land || 'DE') === 'DE' ? 'numeric' : undefined} pruefe={(v) => plzFehler(v, f.land)} />
        <In f={f} set={set} k="ort" label="Ort" />
        <Sel f={{ ...f, land: f.land || 'DE' }} set={set} k="land" label="Land" options={laender(f.land)} />
        <In f={f} set={set} k="telefon" label="Telefon" type="tel" pruefe={telefonFehler} />
        <In f={f} set={set} k="mobil" label="Mobil" type="tel" pruefe={telefonFehler} />
        <In f={f} set={set} k="email" label="E-Mail" type="email" pruefe={emailFehler} />
        <In f={f} set={set} k="ust_id" label="USt-IdNr." pruefe={ustIdFehler} />
        <In f={f} set={set} k="leitweg_id" label="Leitweg-ID" hint="Nur für Behörden-Rechnungen" />
        <In f={f} set={set} k="alt_nr" label="Alte Kundennr." hint="Aus dem bisherigen Programm" />
        <In f={f} set={set} k="zahlungsziel_tage" label="Zahlungsziel (Tage)" inputMode="numeric" pruefe={zwischen(0, 365)} hint="Leer = Standard" />
        <In f={f} set={set} k="aufschlag_prozent" label="Eigener Aufschlag (%)" inputMode="decimal" pruefe={zwischen(-100, 1000)} hint="Leer = Standard" />
        <In f={f} set={set} k="ist_kooperationspartner" type="checkbox" label="Kooperationspartner" />
        <In f={f} set={set} k="aktiv" type="checkbox" label="Aktiv" />
        <Txt f={f} set={set} k="notiz" label="Notiz" />
      </div>
    </Modal>
  )
}

const FAHRZEUG_FELDER = ['kunde_id', 'kennzeichen', 'fin', 'hsn', 'tsn', 'marke', 'modell', 'motorcode', 'kraftstoff',
  'erstzulassung', 'naechste_hu', 'km_stand', 'km_datum', 'notiz', 'aktiv']

export function FahrzeugForm({ fahrzeug, kundeId, onClose, onSaved }) {
  const aendern = useAendern(fahrzeug), anlegen = useNeu('fahrzeug')
  const [f, set] = useForm(fahrzeug || { kunde_id: kundeId, aktiv: true })
  const [run, busy] = useAction()
  const toast = useToast(), dialog = useDialog()
  const wartung = useLoad(() => fahrzeug ? q(supabase.from('wartungsintervall').select('arbeit, faellig_am, erstellt_am').eq('fahrzeug_id', fahrzeug.id)).catch(() => []) : Promise.resolve([]), [fahrzeug?.id])
  const [bremse, setBremse] = useState(null)      // null: nicht angefasst
  const bremseAlt = bremseTermin(wartung.data || []) || ''
  const [doppelt, setDoppelt] = useState(null)
  /** wahl: undefined = erst nachsehen, 'dazu' = trotzdem speichern, 'halter' = bei den bisherigen Haltern stilllegen */
  const speichern = (wahl) => run(async () => {
    pruefen([['Kennzeichen', f.kennzeichen, kennzeichenFehler, fahrzeug ? fahrzeug.kennzeichen ?? '' : undefined], ['km-Stand', f.km_stand, kmFehler]])
    if (!f.kennzeichen?.trim() && !f.fin?.trim()) throw new Error('Bitte das Kennzeichen eintragen. Hat das Auto noch keins, dann die FIN.')
    const bremseNeu = bremse == null || bremse === bremseAlt ? null : datumPflicht(bremse, 'Bremsflüssigkeit fällig')
    if (bremse === '' && bremseAlt) throw new Error('Der Termin für die Bremsflüssigkeit lässt sich ändern, aber nicht leeren.')
    const d = clean(pick(f, FAHRZEUG_FELDER), ['km_stand'])
    if (d.kennzeichen) d.kennzeichen = d.kennzeichen.toUpperCase()
    if (d.fin) d.fin = finKern(d.fin)
    if (d.fin && d.fin.length !== 17) throw new Error('FIN muss 17 Zeichen haben')
    if (d.fin && d.fin !== fahrzeug?.fin && !finPruefziffer(d.fin)) throw new Error(finHinweis(d.fin))
    for (const [k, n] of [['erstzulassung', 'Erstzulassung'], ['naechste_hu', 'Nächste HU'], ['km_datum', 'km-Stand vom']]) d[k] = datumPflicht(d[k], n)
    if (d.km_stand != null && d.km_stand !== (fahrzeug?.km_stand ?? null) && (d.km_datum || null) === (fahrzeug?.km_datum || null)) d.km_datum = isoDatum()
    const km = Number(d.km_stand), vorher = Number(fahrzeug?.km_stand)
    if (d.km_stand != null && fahrzeug?.km_stand != null && km < vorher && !(await dialog.confirm(`Der km-Stand sinkt von ${vorher.toLocaleString('de-DE')} auf ${km.toLocaleString('de-DE')} km. Stimmt das?`, { title: 'Weniger Kilometer', ok: 'Ja, stimmt', abbruch: 'Ändern' }))) return false
    const kzNeu = d.kennzeichen && normKz(d.kennzeichen) !== normKz(fahrzeug?.kennzeichen), finNeu = d.fin && d.fin !== fahrzeug?.fin
    if (!wahl && d.aktiv !== false && !anlegen.laeuft() && (kzNeu || finNeu)) {
      const felder = 'id, kennzeichen, fin, aktiv, marke, modell, kunde_id, kunde(anzeigename)'
      const l = (await Promise.all([kzNeu && d.kennzeichen, finNeu && d.fin].filter(Boolean).map((t) => sucheFahrzeuge(t, { felder, max: 50 })))).flat()
      const { treffer } = fahrzeugFinden([...new Map(l.map((x) => [x.id, x])).values()].filter((x) => x.id !== fahrzeug?.id), { kennzeichen: kzNeu ? d.kennzeichen : '', fin: finNeu ? d.fin : '' })
      if (treffer.length) { setDoppelt(treffer); return false }
    }
    const r = fahrzeug
      ? await aendern('fahrzeug', d)
      : await anlegen(d)
    if (!r) return false
    if (wahl === 'halter') await q(supabase.from('fahrzeug').update({ aktiv: false }).in('id', doppelt.filter((x) => x.kunde_id !== r.kunde_id).map((x) => x.id)))
      .catch((e) => toast.err(`Das Auto ist gespeichert, steht aber noch beim bisherigen Halter: ${e.message}`))
    // Das Auto ist schon gespeichert: Geht nur der Termin schief, darf ein zweiter Klick es nicht doppelt anlegen
    if (bremseNeu) await rpc('wartung_erfassen', { p_fahrzeug: r.id, p_arbeit: BREMSE, p_quelle: 'Am Fahrzeug eingetragen', p_faellig_am: bremseNeu, p_faellig_km: null }).catch((e) => toast.err(`Der Termin für die Bremsflüssigkeit wurde nicht gespeichert: ${e.message}`))
    onSaved?.(r)
    onClose()
  }, 'Fahrzeug gespeichert')
  return (
    <Modal title={fahrzeug ? 'Fahrzeug bearbeiten' : 'Neues Fahrzeug'} onClose={onClose} wide
      footer={<>{fahrzeug && <LoeschKnopf art="fahrzeug" id={fahrzeug.id} name={fahrzeug.kennzeichen || 'Fahrzeug'} onWeg={() => { onSaved?.(null); onClose() }} />}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={() => speichern()} disabled={busy}>Speichern</Btn></>}>
      {doppelt && <Modal title="Dieses Auto gibt es schon" eingaben={false} onClose={() => setDoppelt(null)}
        footer={<><Btn onClick={() => setDoppelt(null)}>Zurück</Btn><Btn onClick={() => { setDoppelt(null); speichern('dazu') }} disabled={busy}>Trotzdem zusätzlich</Btn>
          {doppelt.some((x) => x.kunde_id !== (fahrzeug?.kunde_id || kundeId)) && <Btn variant="primary" onClick={() => { setDoppelt(null); speichern('halter') }} disabled={busy}>Halterwechsel</Btn>}</>}>
        {doppelt.map((x) => <p key={x.id} style={{ marginTop: 0 }}><Kennzeichen kz={x.kennzeichen} ersatz={x.fin} /> {[x.marke, x.modell].filter(Boolean).join(' ')} steht bei <b>{x.kunde_id === (fahrzeug?.kunde_id || kundeId) ? 'diesem Kunden' : x.kunde?.anzeigename}</b>.</p>)}
        {doppelt.some((x) => x.kunde_id !== (fahrzeug?.kunde_id || kundeId)) && <p className="muted" style={{ marginBottom: 0 }}>Halterwechsel: Beim bisherigen Kunden wird das Auto stillgelegt, seine Aufträge und Rechnungen bleiben dort.</p>}
      </Modal>}
      <div className="form">
        <In f={f} set={set} k="kennzeichen" label="Kennzeichen *" autoFocus autoCapitalize="characters" pruefe={kennzeichenFehler} hint={f.kennzeichen && !kennzeichenUeblich(f.kennzeichen) ? 'Kein übliches deutsches Kennzeichen, bitte kurz prüfen' : ''} />
        <In f={f} set={set} k="marke" label="Marke" />
        <In f={f} set={set} k="modell" label="Modell" />
        <In f={f} set={set} k="fin" label="FIN" maxLength={25} autoCapitalize="characters" hint={finHinweis(f.fin)} />
        <In f={f} set={set} k="hsn" label="HSN (2.1)" maxLength={4} />
        <In f={f} set={set} k="tsn" label="TSN (2.2)" maxLength={3} />
        <In f={f} set={set} k="motorcode" label="Motorcode" />
        <In f={f} set={set} k="kraftstoff" label="Kraftstoff" />
        <Field label="Erstzulassung"><DatumEin value={f.erstzulassung} onChange={set('erstzulassung')} /></Field>
        <Field label="Nächste HU"><DatumEin monat value={f.naechste_hu} onChange={set('naechste_hu')} /></Field>
        <Field label="Bremsflüssigkeit fällig"><DatumEin monat value={bremse ?? bremseAlt} onChange={(e) => setBremse(e.target.value)} /></Field>
        <In f={f} set={set} k="km_stand" label="km-Stand" inputMode="numeric" pruefe={kmFehler} />
        <Field label="km-Stand vom" hint="Bei neuem km-Stand von selbst heute"><DatumEin value={f.km_datum} onChange={set('km_datum')} /></Field>
        <In f={f} set={set} k="aktiv" type="checkbox" label="Aktiv" />
        <Txt f={f} set={set} k="notiz" label="Notiz" />
      </div>
    </Modal>
  )
}

const KUNDE_BLOECKE = [
  ['kontakt', 'Kontakt', 6, true], ['fahrzeuge', 'Fahrzeuge', 6], ['auftraege', 'Aufträge', 6], ['rechnungen', 'Rechnungen', 6], ['technikakte', 'Technische Fahrzeugakte', 12], ['wartung', 'Wartungsintervalle', 12], ['maintenance', 'Wartungsplan', 12],
  ['stoffe', 'Betriebsstoffe', 12], ['archiv', 'Technisches Archiv', 12], ['portal', 'Kundenportal, Erinnerungen und Nachrichten', 12], ['datenschutz', 'Datenschutz', 12], ['chat', 'Chat mit dem Kunden', 12], ['reifen', 'Eingelagerte Reifen', 12],
].map(([id, name, g, fest]) => ({ id, name, g, fest }))

export function KundeDetail() {
  const ordnung = useOrdnung('kunde', KUNDE_BLOECKE)
  const { id } = useParams()
  const nav = useNavigate()
  const [edit, setEdit] = useState(false)
  const [qr, setQr] = useState(null)
  const [run, busy] = useAction()
  const [max, setMax] = useState(30)
  const [reiter, setReiter] = useState('akte')   // nur am Handy, am PC steht alles untereinander
  const [schein, setSchein] = useState(null)
  const [fz, setFz] = useState(null) // null | 'neu' | fahrzeug
  const state = useLoad(async () => {
    const [kunde, fahrzeuge, auftraege, rechnungen, reifen] = await Promise.all([
      q(supabase.from('kunde').select('*').eq('id', id).single()),
      q(supabase.from('fahrzeug').select('*').eq('kunde_id', id).order('erstellt_am')),
      q(supabase.from('auftrag').select('*, fahrzeug(kennzeichen)').eq('kunde_id', id).order('annahme_am', { ascending: false }).limit(max)),
      q(supabase.from('rechnung').select('id, rechnungsnr, typ, status, rechnungsdatum, summe_brutto').eq('kunde_id', id).order('erstellt_am', { ascending: false }).limit(max)),
      q(supabase.from('reifeneinlagerung').select('*').eq('kunde_id', id).eq('status', 'eingelagert')),
    ])
    return { kunde, fahrzeuge, auftraege, rechnungen, reifen }
  }, [id, max])

  if (!state.data) return <Page title="Kunde"><Loading state={state} /></Page>
  const { kunde: k, fahrzeuge, auftraege, rechnungen, reifen } = state.data

  const neuerAuftrag = async (fahrzeugId) => {
    nav(`/auftraege?neu=1&kunde=${k.id}${fahrzeugId ? `&fahrzeug=${fahrzeugId}` : ''}`)
  }

  return (
    <Page title={k.anzeigename} sub={`${k.kundennr} · ${k.typ === 'gewerbe' ? 'Gewerbe' : 'Privat'}${k.ist_kooperationspartner ? ' · Kooperationspartner' : ''}`}
      back="/kunden"
      actions={<><Btn onClick={() => setEdit(true)}>Bearbeiten</Btn><OrdnenKnopf o={ordnung} /><Btn onClick={() => nav(neuesTicket({ kunde: k.id, art: 'anfrage' }))}>+ Ticket</Btn>{k.aktiv && <Btn variant="primary" onClick={() => neuerAuftrag()}>+ Auftrag</Btn>}</>}>
      {!k.aktiv && !k.anonymisiert_am && <div className="hinweis zeile-zwischen"><span>Dieser Kunde ist stillgelegt: keine Auswahl bei neuen Aufträgen, keine Erinnerungen. Alles Bisherige bleibt lesbar.</span>
        <Btn disabled={busy} onClick={() => run(async () => { await q(supabase.from('kunde').update({ aktiv: true }).eq('id', k.id)); await state.reload() }, 'Kunde ist wieder aktiv')}>Wieder aktivieren</Btn></div>}
      <div className="auftrag-reiter drei" role="group" aria-label="Bereich">
        {[['akte', 'Akte'], ['technik', 'Technik'], ['nachrichten', 'Nachrichten']].map(([k2, l]) => <button key={k2} type="button" aria-pressed={reiter === k2} onClick={() => setReiter(k2)}>{l}</button>)}
      </div>
      <Ordnen o={ordnung} className="auftrag-teile" data-reiter={reiter} teile={[
        { id: 'kontakt', klasse: 'ab-akte', el: <Card title="Kontakt">
          <dl className="kv">
            <dt>Adresse</dt><dd>{[k.strasse, [k.plz, k.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '–'}</dd>
            <dt>Telefon</dt><dd className="nummern">{[k.telefon, k.mobil].filter(Boolean).map((n) => <a key={n} href={`tel:${n.replace(/[^0-9+]/g, '')}`}>{n}</a>)}{!k.telefon && !k.mobil && '–'}</dd>
            <dt>E-Mail</dt><dd>{k.email || '–'}</dd>
            {k.ust_id && <><dt>USt-IdNr.</dt><dd>{k.ust_id}</dd></>}
            {k.aufschlag_prozent != null && <><dt>Aufschlag</dt><dd>{num(k.aufschlag_prozent)} %</dd></>}
            {k.notiz && <><dt>Notiz</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{k.notiz}</dd></>}
          </dl>
          <KontaktKnoepfe K={k} />
        </Card> },
        { id: 'fahrzeuge', klasse: 'ab-akte', el: <Card title="Fahrzeuge" actions={<Btn className="small" onClick={() => setFz('neu')}>+ Fahrzeug</Btn>}>
          <Table rows={fahrzeuge} empty="Noch kein Fahrzeug" onRow={(x) => setFz(x)} cols={[
            { key: 'kennzeichen', handy: 'l1', label: 'Kennzeichen', render: (x) => <><Kennzeichen kz={x.kennzeichen} />{!x.aktiv && <div className="muted">nicht mehr aktiv</div>}</> },
            { key: 'modell', handy: 'l2', label: 'Fahrzeug', render: (x) => [x.marke, x.modell].filter(Boolean).join(' ') },
            { key: 'km_stand', handy: 'l3', label: 'km', align: 'r', render: (x) => x.km_stand == null ? '–' : <>{num(x.km_stand)}<span className="nur-handy"> km</span></> },
            { key: 'hu', handy: 'l4', label: 'HU', render: (x) => x.naechste_hu ? <><span className="nur-handy">HU </span><span style={{ color: huVorbei(x.naechste_hu) ? 'var(--rot)' : '' }}>{monatText(x.naechste_hu)}</span></> : <><span className="nur-handy">HU </span>–</> },
            { key: 'a', handy: 'unten', label: '', align: 'r', render: (x) => <span className="zeilen-knoepfe"><Btn className="small" onClick={(e) => { e.stopPropagation(); nav(`/fahrzeug/${x.id}`) }}>Historie</Btn><Btn className="small" onClick={(e) => { e.stopPropagation(); setSchein(x) }}>Schein</Btn><Btn className="small" onClick={async e=>{e.stopPropagation(); try { setQr(await qrDataUrl(fahrzeugCode(x.id))) } catch { setQr('fehler') }}}>QR</Btn>{x.aktiv && k.aktiv && <Btn className="small" onClick={(e) => { e.stopPropagation(); neuerAuftrag(x.id) }}>Auftrag</Btn>}</span> },
          ]} />
        </Card> },
        { id: 'auftraege', klasse: 'ab-akte', el: <Card title="Aufträge">
          <Table rows={auftraege} empty="Keine Aufträge" onRow={(a) => nav(`/auftraege/${a.id}`)} cols={[
            { key: 'auftragsnr', handy: 'l1', label: 'Nr.' },
            { key: 'annahme_am', handy: 'l2', label: 'Datum', render: (a) => datum(a.annahme_am) },
            { key: 'fz', handy: 'r2', label: 'Fahrzeug', render: (a) => <Kennzeichen kz={a.fahrzeug?.kennzeichen} /> },
            { key: 'status', handy: 'r1', label: 'Status', render: (a) => <Badge color={AUFTRAG_STATUS[a.status].color}>{AUFTRAG_STATUS[a.status].label}</Badge> },
          ]} />
          <AeltereLaden anzahl={auftraege.length} max={max} setMax={setMax} was="Aufträge" />
        </Card> },
        { id: 'rechnungen', klasse: 'ab-akte', el: darf('rechnungen') && <Card title="Rechnungen">
          <Table rows={rechnungen} empty="Keine Rechnungen" onRow={(r) => nav(`/rechnungen/${r.id}`)} cols={[
            { key: 'rechnungsnr', handy: 'l1', label: 'Nr.', render: (r) => r.rechnungsnr || <Badge>Entwurf</Badge> },
            { key: 'rechnungsdatum', handy: 'l2', label: 'Datum', render: (r) => datum(r.rechnungsdatum) },
            { key: 'typ', handy: 'r2', label: '', render: (r) => r.typ === 'storno' && <Badge color="rot">Storno</Badge> },
            { key: 'summe_brutto', handy: 'r1', label: 'Brutto', align: 'r', render: (r) => eur(r.summe_brutto) },
          ]} />
          <AeltereLaden anzahl={rechnungen.length} max={max} setMax={setMax} was="Rechnungen" />
        </Card> },
        { id: 'technikakte', klasse: 'ab-technik', el: <Fahrzeugtechnik fahrzeuge={fahrzeuge} /> },
        { id: 'wartung', klasse: 'ab-technik', el: <Wartungsintervalle fahrzeuge={fahrzeuge} /> },
        { id: 'maintenance', klasse: 'ab-technik', el: <MaintenancePro key={k.id} fahrzeuge={fahrzeuge} /> },
        { id: 'stoffe', klasse: 'ab-technik', el: <Betriebsstoffe fahrzeuge={fahrzeuge} /> },
        { id: 'archiv', klasse: 'ab-technik', el: <Technikarchiv fahrzeuge={fahrzeuge} /> },
        { id: 'portal', klasse: 'ab-nachrichten', el: <KundePortal k={k} onChange={state.reload} /> },
        { id: 'datenschutz', klasse: 'ab-nachrichten', el: <KundeDatenschutz k={k} onChange={state.reload} /> },
        { id: 'chat', klasse: 'ab-nachrichten', el: <Card title="💬 Chat mit dem Kunden" actions={<a className="btn small" href={`#/chat?kunde=${k.id}`}>Groß öffnen</a>}><ChatThread kanal="kunde" kunde={k} hoehe={280} /></Card> },
        { id: 'reifen', klasse: 'ab-akte', el: reifen.length > 0 && <Card title="Eingelagerte Reifen">
          <Table rows={reifen} onRow={() => nav('/reifenhotel')} cols={[
            { key: 'einlagerungsnr', label: 'Nr.' },
            { key: 'lagerplatz', label: 'Lagerplatz' },
            { key: 'saison', label: 'Saison' },
            { key: 'dimension', label: 'Dimension' },
          ]} />
        </Card> },
      ]} />
      {edit && <KundeForm kunde={k} onClose={() => setEdit(false)} onSaved={state.reload} />}
      {qr && <Modal title="Interner Fahrzeugcode" onClose={()=>setQr(null)}>{qr==='fehler'? <p>QR-Code konnte nicht erstellt werden.</p>:<><img src={qr} alt="Interner Fahrzeugcode" style={{maxWidth:'100%'}}/><p>Nur für die interne Nutzung. Kein öffentlicher Zugriff.</p></>}</Modal>}
      {schein && <ScheinFenster fahrzeug={schein} kunde={k} onClose={() => setSchein(null)} onSaved={state.reload} />}
      {fz && <FahrzeugForm fahrzeug={fz === 'neu' ? null : fz} kundeId={k.id} onClose={() => setFz(null)} onSaved={state.reload} />}
    </Page>
  )
}

function KundePortal({ k, onChange }) {
  const { firma } = useFirma()
  const dialog = useDialog()
  const toast = useToast()
  const [run] = useAction()
  const [mail, setMail] = useState(false)
  const verlauf = useLoad(() => q(supabase.from('kunde_nachricht').select('*').eq('kunde_id', k.id).order('erstellt_am', { ascending: false }).limit(20)), [k.id])
  const link = portalAktiv(k) ? portalLink(k.portal_token) : null
  const abgelaufen = k.portal_token && !link
  const verlaengern = () => run(async () => {
    const bis = new Date(); bis.setFullYear(bis.getFullYear() + 1)
    await q(supabase.from('kunde').update({ portal_bis: bis.toISOString() }).eq('id', k.id)); onChange()
  }, 'Link um 12 Monate verlängert')
  const erzeugen = async (neu) => {
    if (neu && !(await dialog.confirm('Neuen Link erzeugen? Der alte Link funktioniert dann nicht mehr.', { ok: 'Neuer Link' }))) return false
    run(async () => { await q(supabase.from('kunde').update({ portal_token: crypto.randomUUID() }).eq('id', k.id)); onChange() }, 'Portal-Link erstellt')
  }
  const kopieren = async () => { try { await navigator.clipboard.writeText(link); toast.ok(`Link für ${k.anzeigename} kopiert`) } catch { toast.err('Nicht kopiert, in der Zwischenablage liegt noch etwas Altes. Der Link: ' + link) } }
  const senden = () => run(async () => { const l = await portalLinkFuer(k.id); setMail(l); if (l !== link) onChange() })
  return (
    <div className="grid2">
      <Card title="Kundenportal" actions={link
        ? <><Btn className="small" onClick={kopieren}>Link kopieren</Btn><Btn className="small" onClick={senden}>Per E-Mail</Btn><Btn className="small" onClick={() => { window.location.hash = `#/portal/${k.portal_token}` }}>Ansehen</Btn></>
        : <><Btn className="small" onClick={() => erzeugen(false)}>Portal-Link erstellen</Btn><Btn className="small" variant="primary" onClick={senden}>Erstellen und senden</Btn></>}>
        {link
          ? <><p style={{ marginTop: 0 }}>Der Kunde sieht über seinen persönlichen Link: Auto in der Werkstatt (Status), offene Freigaben, Fahrzeuge mit HU-Termin, eingelagerte Reifen und seine Rechnungen als PDF.</p>
            <div className="mono" style={{ fontSize: '.8rem', wordBreak: 'break-all' }}>{link}</div>
            {k.portal_bis && <p className="muted" style={{ margin: '8px 0 0' }}>Gültig bis {datum(k.portal_bis)}. Jeder neue Auftrag verlängert automatisch. <button className="link" onClick={verlaengern}>Jetzt verlängern</button></p>}
            <button className="link" style={{ marginTop: 8 }} onClick={() => erzeugen(true)}>Neuen Link erzeugen (alter wird ungültig)</button>
            <button className="link" style={{ marginTop: 8 }} onClick={async () => { if (await dialog.confirm('Portal-Link widerrufen?', {ok: 'Widerrufen'})) run(async () => { await q(supabase.from('kunde').update({portal_token:null}).eq('id',k.id)); onChange() }, 'Portal-Link widerrufen') }}>Portal-Link widerrufen</button></>
          : abgelaufen ? <p className="hinweis" style={{ margin: 0 }}>Der alte Link ist am {datum(k.portal_bis)} abgelaufen und funktioniert nicht mehr. Mit „Portal-Link erstellen“ bekommt der Kunde einen neuen.</p>
          : <p className="muted" style={{ margin: 0 }}>Noch kein Portal. Mit dem Link sieht der Kunde Status, Fahrzeuge, Reifen und Rechnungen – ohne Passwort, ohne Anruf.</p>}
      </Card>
      <Card title="Erinnerungen & Nachrichten" actions={<label className="field check" style={{ padding: 0 }}>
        <input type="checkbox" checked={k.erinnerung_ok} onChange={(e) => run(async () => { await q(supabase.from('kunde').update({ erinnerung_ok: e.target.checked }).eq('id', k.id)); onChange() })} />
        <span>erinnern erlaubt</span></label>}>
        <Table rows={verlauf.data} empty="Noch keine Nachrichten" cols={[
          { key: 'erstellt_am', label: 'Wann', render: (n) => datum(n.erstellt_am) },
          { key: 'typ', label: 'Anlass', render: (n) => TYPEN[n.typ]?.label || n.typ },
          { key: 'kanal', label: 'Weg', render: (n) => ({ email: '✉', whatsapp: '💬', telefon: '📞' }[n.kanal] || n.kanal) },
          { key: 'status', label: '', render: (n) => n.status === 'fehler' ? <Badge color="rot">Fehler</Badge> : '' },
        ]} />
      </Card>
      {mail && <NachrichtModal titel={`Portal-Link an ${k.anzeigename} senden`} kunde={k} art="portal" an={k.email || ''} onClose={() => setMail(false)}
        betreff={`Ihr Kundenbereich bei ${firma?.name || 'uns'}`}
        text={`${anrede(k)}\n\nab sofort sehen Sie online, wann Ihr Auto fertig ist, wann die nächste HU ansteht, welche Reifen bei uns lagern – und können Ihre Rechnungen jederzeit herunterladen:\n\n${mail}\n\nDer Link ist persönlich und gilt 12 Monate – bitte nicht weitergeben.\n\n${signatur(firma)}`} />}
    </div>
  )
}
