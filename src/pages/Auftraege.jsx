import { useNeu } from '../useNeu'
import { uhrLaeuftMit } from '../lib/stempel'
import AuftragZusammen from '../AuftragZusammen'
import Ampel from '../Ampel'
import { prozess } from '../lib/prozess'
import { ZeitpunktEin } from '../ZeitEin'
import { TeamVorschlaege, useTeam } from '../Team'
import { useLive } from '../Fenster'
import { teamText, teamWert } from '../lib/team'
import Gewaehlt from '../Gewaehlt'
import PortalKnopf from '../PortalKnopf'
import { flushSync } from 'react-dom'
import { positionNetto } from '../lib/steuer'
import Icon from '../Icon'
import { kmLesen } from '../lib/zahl'
import { neuesTicket } from '../lib/tickets'
import Uebergabe from '../Uebergabe'
import Unfallakte from '../Unfallakte'
import TeileKarte from '../TeileKarte'
import { LeihwagenKarte } from './Leihwagen'
import { DurchsichtKarte } from "../Durchsicht"
import { Suspense, lazy, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { FahrzeugZelle, WeitereAktionen, AeltereLaden, Badge, Btn, Card, Field, In, Loading, Modal, Page, SearchSelect, Table, Txt, lesbar, useAction, useDialog, useForm, useLoad, useToast } from '../ui'
import { ausLokal, clean, datum, datumZeit, eur, lokalInput, num } from '../lib/format'
import { AUFTRAG_STATUS, fahrzeugText, kundeText, sucheKunden } from '../lib/daten'
import BetragLeiste from '../BetragLeiste'
import Positionen from '../Positionen'
import VorgangsReiter from '../VorgangsReiter'
import { angebotsnr, istAngebot } from '../lib/vorgaenge'
import { FahrzeugForm, KundeForm } from './Kunden'
import ChatThread from '../ChatThread'
import { ProtokollKnopf } from '../Annahmeprotokoll'
import { useFirma } from '../App'
import { Chips, FotoKarte, FreigabeKarte, NachrichtModal, anredeKurz } from '../Annahme'
import { darf } from '../lib/rechte'
import { GRUPPEN, ablauf, abschnitte, gruppe, gueltigeRechnung } from '../lib/ablauf'
import { kmAnsFahrzeug } from '../kmStand'
import { kmFragen, terminFragen } from '../rueckfragen'
import HochvoltHinweis from '../HochvoltHinweis'
import { FachHinweis } from '../Schluessel'
import { kontrolleText, pruefen as endkontrolle } from '../lib/endkontrolle'
import { autorName } from '../lib/team'
import { nichtGeliefert as teileFehlen, rechnungAusAuftrag } from '../lib/abrechnen'
import AblaufLeiste from '../AblaufLeiste'
import ZusatzKarte, { ZusatzHinweis } from '../ZusatzKarte'
import { useGebucht } from '../ScanAnbieter'
import AuftragsTafel from '../AuftragsTafel'
import AngebotKarte from '../Angebot'
import { Ordnen, OrdnenKnopf, useOrdnung } from '../Ordnen'
import ZeitUhr from '../ZeitUhr'
import { NachkalkKarte } from './Nachkalkulation'
import { ja, TANK, zustandErfasst } from '../lib/annahme-werte'
import { KONTAKT, kontaktListe, kontaktText, kontaktWechseln } from '../lib/kontakt'
import Etiketten from '../Etiketten'
import KontaktKnoepfe from '../KontaktKnoepfe'
import { signatur } from '../MailVersand'
import { useAendern } from '../useAendern'
import Selbst from '../Selbst'
import { passt } from '../lib/suchtext'

const WareneingangLeiste = lazy(() => import('../WareneingangLeiste'))
const OFFEN = ['angenommen', 'in_arbeit', 'fertig']

export default function Auftraege() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState('offen')
  const [term, setTerm] = useState('')
  const [gr, setGr] = useState(null)
  const [tafel, setTafel] = useState(() => { try { return localStorage.getItem('werkstatt-auftraege') === 'tafel' } catch { return false } })
  const ansicht = (t) => { setTafel(t); try { localStorage.setItem('werkstatt-auftraege', t ? 'tafel' : 'liste') } catch { /* nur Komfort */ } }
  const alsTafel = tafel && filter === 'offen'
  const [max, setMax] = useState(300)
  useLive(() => state.reload())
  const state = useLoad(async () => {
    let s = supabase.from('auftrag').select('*, kunde(anzeigename, kundennr), fahrzeug(kennzeichen, marke, modell), auftragsposition(menge, einzelpreis_netto, rabatt_prozent)')
      .order('annahme_am', { ascending: false }).limit(max)
    if (filter === 'offen') s = s.in('status', OFFEN)
    else if (filter !== 'alle') s = s.eq('status', filter)
    return q(s)
  }, [filter, max])

  const t = term.trim()
  const alle = (state.data || []).filter((a) => passt(t, [a.auftragsnr, a.kunde?.anzeigename, a.fahrzeug?.kennzeichen, a.kundenwunsch]))
  const rows = filter === 'offen' && gr ? alle.filter((a) => gruppe(a) === gr) : alle
  const summe = (a) => a.auftragsposition.reduce((s, p) => s + positionNetto(p), 0)
  const [run, busy] = useAction(), dialog = useDialog(), toast = useToast()
  const abrechnen = (a) => run(async () => { const r = await rechnungAusAuftrag(a.id, dialog, toast.err); if (r) nav(`/rechnungen/${r}`); return !!r })
  /** Der nächste Schritt: als Knopf, wo er von hier aus geht, sonst als Hinweis. Die Zeile selbst öffnet den Auftrag */
  const schritt = (a) => {
    const g = gruppe(a), k = (text, tun, voll) => <Btn className="small" variant={voll ? 'primary' : undefined} disabled={busy} onClick={(e) => { e.stopPropagation(); tun() }}>{text}</Btn>
    if (g === 'annahme') return k('Check-in', () => nav(`/checkin?auftrag=${a.id}`))
    if (g === 'abrechnen' && a.auftragsposition.length && darf('rechnungen')) return k('Abrechnen', () => abrechnen(a), true)
    const text = { annahme: '', angebot: a.angebot === 'verschickt' ? 'Antwort abwarten' : 'Angebot schicken', bereit: 'Arbeit beginnen', arbeit: a.auftragsposition.length ? 'Fertig melden' : 'Positionen eintragen', abrechnen: a.auftragsposition.length ? 'Rechnung schreiben' : 'Positionen eintragen' }[g]
    return text && <span className="muted">{text}</span>
  }
  const teile = filter === 'offen' && !gr && !t && state.data ? abschnitte(alle) : null   // ohne Suche in Abschnitten, sonst eine Liste
  const spalten = [
    { key: 'fz', handy: 'l1', label: 'Fahrzeug', render: (a) => <FahrzeugZelle f={a.fahrzeug} /> },
    { key: 'kunde', handy: 'l2', label: 'Kunde', render: (a) => <>{a.kunde?.anzeigename}{a.vermittelt && <> <Badge color="orange">vermittelt</Badge></>}<div className="nr muted">{a.auftragsnr}</div></> },
    { key: 'kundenwunsch', handy: 'l3', label: 'Arbeit', render: (a) => <span className="muted">{a.kundenwunsch?.slice(0, 60)}</span> },
    { key: 'termin', handy: 'r2', label: 'Termin', render: (a) => (a.termin ? datumZeit(a.termin) : <span className="muted">seit {datum(a.annahme_am)}</span>) },
    { key: 'status', handy: 'r1', label: 'Status', render: (a) => <Badge color={AUFTRAG_STATUS[a.status].color}>{AUFTRAG_STATUS[a.status].label}</Badge> },
    { key: 'summe', handy: 'r3', label: 'Netto', align: 'r', render: (a) => a.auftragsposition.length ? eur(summe(a)) : <span className="muted" title="Noch keine Positionen">–</span> },
    ...(filter === 'offen' ? [{ key: 'schritt', handy: 'weg', label: 'Nächster Schritt', align: 'r', render: schritt }] : []),
  ]

  return (
    <Page title="Aufträge" actions={<Btn variant="primary" onClick={() => setParams({ neu: '1' })}>+ Neuer Auftrag</Btn>}>
      <VorgangsReiter />
      <div className="toolbar">
        <select aria-label="Aufträge filtern" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ minWidth: 160 }}>
          <option value="offen">Offene</option>
          {Object.entries(AUFTRAG_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          <option value="alle">Alle</option>
        </select>
        <input placeholder="Nr., Kunde, Kennzeichen, Text …" value={term} onChange={(e) => setTerm(e.target.value)} />
        {filter === 'offen' && <div className="tabs" role="group" aria-label="Ansicht">{[[false, 'Liste'], [true, 'Tafel']].map(([k, l]) => <button key={l} type="button" aria-pressed={tafel === k} className={tafel === k ? 'aktiv' : ''} onClick={() => ansicht(k)}>{l}</button>)}</div>}
      </div>
      {alsTafel && <><Loading state={state} />{state.data && <AuftragsTafel auftraege={alle} onOeffnen={(a) => nav(`/auftraege/${a.id}`)} onGeaendert={state.reload} />}<AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Aufträge" /></>}
      {!alsTafel && filter === 'offen' && state.data && <div className="chips ablauf-filter" role="group" aria-label="Nach nächstem Schritt filtern">
        {[[null, 'Alle offenen'], ...Object.entries(GRUPPEN)].map(([k, l]) => <button key={l} type="button" className={`chip ${gr === k ? 'an' : ''}`} aria-pressed={gr === k} onClick={() => setGr(k)}>
          {l} <b>{k ? alle.filter((a) => gruppe(a) === k).length : alle.length}</b></button>)}
      </div>}
      {!alsTafel && teile?.length > 0 && <div className="auftrags-abschnitte">
        {teile.map((g) => <Card key={g.key} title={`${g.name} · ${g.liste.length}`}><Table rows={g.liste} onRow={(a) => nav(`/auftraege/${a.id}`)} cols={spalten} /></Card>)}
        <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Aufträge" />
      </div>}
      {!alsTafel && !teile?.length && <Card>
        <Loading state={state} />
        <Table empty={gr ? 'In diesem Schritt ist gerade nichts offen' : t || !['offen', 'alle'].includes(filter) ? 'Kein Auftrag passt zu dieser Auswahl' : <>{filter === 'offen' ? 'Gerade ist kein Auftrag offen.' : 'Noch keine Aufträge.'} Neue legst du oben mit „+ Neuer Auftrag“ oder beim <Link to="/checkin">Check-in</Link> an.</>} rows={state.data ? rows : null} onRow={(a) => nav(`/auftraege/${a.id}`)} cols={spalten} />
        <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Aufträge" />
      </Card>}
      {params.get('neu') && (
        <NeuerAuftrag kundeId={params.get('kunde')} fahrzeugId={params.get('fahrzeug')} angebot={!!params.get('angebot')}
          onClose={() => setParams({})} onSaved={(a) => nav(`/auftraege/${a.id}`)} />
      )}
    </Page>
  )
}

export function NeuerAuftrag({ kundeId, fahrzeugId, angebot, onClose, onSaved, vorgabe }) {
  const [kunde, setKunde] = useState(null)
  const [f, set, setF] = useForm({ fahrzeug_id: fahrzeugId || '', termin: lokalInput(vorgabe?.termin), buehne_id: vorgabe?.buehne_id || '', dauer_min: vorgabe?.dauer_min || 60, angebot: !!angebot })
  const buehnen = useLoad(() => q(supabase.from('hebebuehne').select('id, name').eq('aktiv', true).order('sort')).catch(() => []))
  const [run, busy] = useAction(), speichern = useNeu('auftrag'), dialog = useDialog()
  const [neu, setNeu] = useState(null), [frage, setFrage] = useState(false)   // neu: 'kunde' | 'fahrzeug' anlegen, ohne das Fenster zu verlassen
  const fahrzeuge = useLoad(async () => {
    if (kundeId && !kunde) setKunde(await q(supabase.from('kunde').select('*').eq('id', kundeId).single()))
    const id = kunde?.id || kundeId
    const l = id ? await q(supabase.from('fahrzeug').select('*').eq('kunde_id', id).eq('aktiv', true)) : []
    if (l.length === 1) setF((x) => (x.fahrzeug_id ? x : { ...x, fahrzeug_id: l[0].id }))   // nur ein Auto: gleich gewählt
    return l
  }, [kunde?.id])
  // Ist schon ein Kunde gewählt, geht beim Schließen nichts still verloren
  const zu = () => (kunde && (kunde.id !== kundeId || f.kundenwunsch?.trim() || f.termin !== lokalInput(vorgabe?.termin)) ? setFrage(true) : onClose())

  const fz = (fahrzeuge.data || []).find((x) => x.id === f.fahrzeug_id)
  const anlegen = () => run(async () => {
    if (!kunde) throw new Error('Kunde wählen')
    if (!speichern.laeuft() && !((await kmFragen(dialog, fz?.km_stand, f.km_stand && kmLesen(f.km_stand))) && (await terminFragen(dialog, { termin: ausLokal(f.termin), dauer: Number(f.dauer_min) || 60, platz: f.buehne_id })))) return false
    if (fz && f.km_stand) await kmAnsFahrzeug(fz.id, kmLesen(f.km_stand))   // zuerst: scheitert es, legt der zweite Versuch keinen doppelten Auftrag an
    const a = await speichern({
      kunde_id: kunde.id, ...clean({ fahrzeug_id: f.fahrzeug_id, km_stand: f.km_stand, kundenwunsch: f.kundenwunsch, termin: ausLokal(f.termin), buehne_id: f.buehne_id, vermittelt: !!f.vermittelt }, ['km_stand']),
      dauer_min: Number(f.dauer_min) || 60, ...(f.angebot ? { angebot: 'offen' } : {}),
    })
    onSaved(a)
  })

  return (
    <Modal title={angebot ? 'Neues Angebot' : 'Neuer Auftrag'} onClose={zu} eingaben={kunde ? false : undefined} wide
      footer={<><Btn onClick={zu}>Abbrechen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy}>{angebot ? 'Angebot anlegen' : 'Auftrag anlegen'}</Btn></>}>
      <Gewaehlt kunde={kunde} fahrzeug={fz} />
      <div className="form">
        <SearchSelect label="Kunde *" search={sucheKunden} render={kundeText} value={kunde} autoFocus={!kundeId}
          onSelect={(k) => { setKunde(k); setF((x) => ({ ...x, fahrzeug_id: '' })) }} />
        <div className="field"><span>&nbsp;</span><div className="actions"><Btn onClick={() => setNeu('kunde')}>+ Neuer Kunde</Btn>{kunde && <Btn onClick={() => setNeu('fahrzeug')}>+ Neues Fahrzeug</Btn>}</div></div>
        <Field label="Fahrzeug">
          <select value={f.fahrzeug_id} onChange={set('fahrzeug_id')} disabled={!kunde}>
            <option value="">— ohne Fahrzeug —</option>
            {(fahrzeuge.data || []).map((x) => <option key={x.id} value={x.id}>{fahrzeugText(x)}</option>)}
          </select>
        </Field>
        <In f={f} set={set} k="km_stand" label="km-Stand" inputMode="numeric" hint={fz?.km_stand ? `zuletzt ${num(fz.km_stand)} km` : ''} />
        <In f={f} set={set} k="termin" label="Termin" type="datetime-local" />
        <Field label="Platz">
          <select value={f.buehne_id} onChange={set('buehne_id')}>
            <option value="">— noch offen —</option>
            {(buehnen.data || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Dauer">
          <select value={f.dauer_min} onChange={set('dauer_min')}>
            {[15, 30, 45, 60, 90, 120, 180, 240, 360, 480].map((m) => <option key={m} value={m}>{m < 60 ? `${m} Min.` : `${num(m / 60)} Std.`}</option>)}
          </select>
        </Field>
        <Txt f={f} set={set} k="kundenwunsch" label="Kundenwunsch / Auftrag" />
        <In f={f} set={set} k="angebot" type="checkbox" label="Kunde braucht zuerst ein Angebot" />
        <In f={f} set={set} k="vermittelt" type="checkbox" label="An Kooperationspartner vermittelt" />
      </div>
      {neu === 'kunde' && <KundeForm onClose={() => setNeu((n) => (n === 'kunde' ? null : n))} onSaved={(k, schonDa) => { setKunde(k); setF((x) => ({ ...x, fahrzeug_id: '' })); setNeu(schonDa ? null : 'fahrzeug') }} />}
      {neu === 'fahrzeug' && <FahrzeugForm kundeId={kunde.id} onClose={() => setNeu(null)} onSaved={(x) => { setF((y) => ({ ...y, fahrzeug_id: x.id })); fahrzeuge.reload() }} />}
      {frage && <Modal title={angebot ? 'Angebot noch nicht gespeichert' : 'Auftrag noch nicht gespeichert'} eingaben={false} onClose={() => setFrage(false)}
        footer={<><Btn onClick={() => setFrage(false)}>Weiter bearbeiten</Btn><Btn variant="danger" onClick={onClose}>Verwerfen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy}>Speichern</Btn></>}>
        <p style={{ margin: 0 }}>Soll {angebot ? 'das Angebot' : 'der Auftrag'} für {kunde.anzeigename} gespeichert werden? Du kannst später weitermachen.</p>
      </Modal>}
    </Modal>
  )
}

const AUFTRAG_BLOECKE = [
  ['kunde', 'Kunde und Fahrzeug', 6], ['auftrag', 'Auftrag', 6], ['angebot', 'Angebot', 12, true], ['annahme', 'Fahrzeugannahme', 12], ['uebergabe', 'Fahrzeugübergabe', 12], ['unfall', 'Unfall und Versicherung', 6], ['leihwagen', 'Leihwagen', 6],
  ['durchsicht', 'Durchsicht', 12], ['positionen', 'Positionen', 12, true], ['zusatz', 'War noch was?', 12], ['teile', 'Teile bestellen', 12], ['freigabe', 'Zusatzarbeiten und Freigaben', 6], ['zeit', 'Arbeitszeit', 6], ['nachkalk', 'Nachkalkulation', 6],
  ['chat', 'Team-Chat', 12], ['fotos', 'Fotos', 12],
].map(([id, name, g, fest]) => ({ id, name, g, fest }))

export function AuftragDetail() {
  const ordnung = useOrdnung('auftrag', AUFTRAG_BLOECKE)
  const [weLeiste, setWeLeiste] = useState(() => { try { return localStorage.getItem('werkstatt.we-leiste') === 'an' } catch { return false } })
  const weUmschalten = (an) => { setWeLeiste(an); try { localStorage.setItem('werkstatt.we-leiste', an ? 'an' : 'aus') } catch { /* nur Komfort */ } }
  const { id } = useParams()
  const nav = useNavigate()
  const dialog = useDialog()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [mail, setMail] = useState(false), [etikett, setEtikett] = useState(false)
  const [uhrKey, setUhrKey] = useState(0)
  const aendern = useAendern()
  const [frKey, setFrKey] = useState(0)
  useGebucht(id, () => state.reload())
  useTeam()
  useLive(() => state.reload())
  const [reiter, setReiter] = useState('arbeit'), toast = useToast()
  // Am Computer: Reiter wie am Handy oder alles untereinander, je Gerät gemerkt
  const [alles, setAlles] = useState(() => { try { return localStorage.getItem('werkstatt-auftrag-alles') === '1' } catch { return false } })
  const ansicht = (k) => { const an = k === 'alles'; setAlles(an); if (!an) setReiter(k); try { localStorage.setItem('werkstatt-auftrag-alles', an ? '1' : '0') } catch { /* nur Komfort */ } }
  const state = useLoad(async () => {
    const [a, pos, rechnungen] = await Promise.all([
      q(supabase.from('auftrag').select('*, kunde(*), fahrzeug(*)').eq('id', id).single()),
      q(supabase.from('auftragsposition').select('*, artikel(artikelnr, herstellernr, kategorie), bestellposition(artikelnr)').eq('auftrag_id', id).order('pos')),
      q(supabase.from('rechnung').select('id, rechnungsnr, typ, status, summe_brutto, rechnungsdatum, storno_von_id').eq('auftrag_id', id).order('erstellt_am')),
    ])
    const zeit = (await q(supabase.from('v_auftrag_zeit').select('minuten').eq('auftrag_id', id)).catch(() => []))[0]?.minuten || 0   // nur für die Hinweise
    // Offener Betrag nur für die Anzeige. Bei einer Störung bleibt er unbekannt und gilt nicht als bezahlt
    const gilt = gueltigeRechnung(rechnungen)
    const offen = gilt?.status === 'festgeschrieben'
      ? await q(supabase.from('v_offene_posten').select('offen').eq('id', gilt.id)).then((l) => Number(l[0]?.offen || 0), () => null) : null
    const [checks, freigaben] = await Promise.all([supabase.from('fahrzeugcheck').select('art').eq('auftrag_id', id), supabase.from('freigabe').select('status, betrag_netto').eq('auftrag_id', id)].map((x) => q(x).catch(() => null)))   // nur für die Ampel
    return { a, pos, rechnungen, offen, zeit, checks, freigaben }
  }, [id], { behalten: true })

  if (!state.data) return <Page title="Auftrag"><Loading state={state} /></Page>
  const { a, pos, rechnungen, offen, zeit, checks, freigaben } = state.data
  const gesperrt = ['abgerechnet', 'storniert'].includes(a.status)
  const st = AUFTRAG_STATUS[a.status]

  const feld = (k, v, vorher) => run(async () => {
    if (k === 'km_stand') v = kmLesen(v)
    // Steht der eigene Tippfehler schon am Fahrzeug, ist weniger eine Berichtigung: dann ohne Rückfrage
    if (k === 'km_stand' && Number(a.km_stand) !== Number(a.fahrzeug?.km_stand) && !(await kmFragen(dialog, a.fahrzeug?.km_stand, v))) return false
    if (k === 'termin' && v && !(await terminFragen(dialog, { termin: v, dauer: a.dauer_min, platz: a.buehne_id, ohne: a.id }))) return false
    if (!(await aendern('auftrag', { [k]: v === '' ? null : v }, undefined, vorher === undefined ? a : { ...a, [k]: vorher }))) { state.reload(); return false }
    if (k === 'km_stand' && a.fahrzeug_id && v) await kmAnsFahrzeug(a.fahrzeug_id, v, a.km_stand)
    state.reload()
    return true
  })

  const nochAngebot = () => istAngebot(a) && dialog.confirm('Der Kunde hat das Angebot noch nicht zugesagt. Trotzdem weitermachen?', { title: 'Angebot noch offen', ok: 'Trotzdem weiter' })
  const status = (s) => run(async () => {
    if (s === 'in_arbeit' && istAngebot(a) && !(await nochAngebot())) return false
    const upd = { status: s }, kontrolle = s === 'fertig' ? await endkontrolle(dialog, firma, a) : undefined
    if (kontrolle === null) return false
    if (kontrolle) upd.endkontrolle = kontrolle
    if (s === 'fertig' && !a.fertig_am) upd.fertig_am = new Date().toISOString()
    await q(supabase.from('auftrag').update(upd).eq('id', id).eq('status', a.status)).catch((e) => { state.reload(); throw e })   // nur, wenn kein anderes Gerät schneller war
    let uhr
    if (s === 'in_arbeit' && uhrLaeuftMit()) await rpc('zeit_start', { p_auftrag: id }).catch((e) => { uhr = e })
    if (s === 'fertig' || s === 'storniert') await rpc('zeit_stopp', { p_auftrag: id }).catch((e) => { uhr = e })
    setUhrKey((k) => k + 1)
    state.reload()
    if (uhr) throw new Error('Der Status ist gespeichert, aber die Arbeitszeit-Uhr nicht. Bitte unter „Arbeitszeit“ prüfen. ' + lesbar(uhr.message))
  })

  const nichtGeliefert = () => teileFehlen(id, pos)
  const rechnungErstellen = () => run(async () => {
    const r = await rechnungAusAuftrag(id, dialog, toast.err)
    if (!r) return false
    nav(`/rechnungen/${r}`)
  }, 'Rechnungsentwurf erstellt')

  const zeigen = (elId, block) => { flushSync(() => setReiter('arbeit')); const ziel = document.getElementById(elId); ziel?.scrollIntoView({ block }); return ziel }
  const zuPositionen = () => zeigen('positionen', 'start')?.querySelector('input')?.focus({ preventScroll: true })
  const entwurf = rechnungen.find((r) => r.status === 'entwurf')
  const unterschrieben = !!a.unterschrieben_am
  const weg = ablauf({ auftrag: a, anzahlPositionen: pos.length, rechnungen, offen, darfRechnung: darf('rechnungen') })
  // Der eine orange Knopf ist immer der nächste Schritt
  const haupt = {
    checkin: () => <Btn variant="primary" onClick={() => nav(`/checkin?auftrag=${id}`)}><Icon name="pkw" /> Check-in durchführen</Btn>,
    beginnen: () => <Btn variant="primary" onClick={() => status('in_arbeit')} disabled={busy}>▶ In Arbeit</Btn>,
    angebot: () => <Btn variant="primary" onClick={() => zeigen('angebot', 'center')}>Zum Angebot</Btn>,
    zusage: () => <Btn variant="primary" onClick={() => zeigen('angebot', 'center')}>Antwort eintragen</Btn>,
    positionen: () => <Btn variant="primary" onClick={zuPositionen}>Arbeit und Teile eintragen</Btn>,
    fertig: () => <Btn variant="primary" onClick={() => status('fertig')} disabled={busy}>✔ Fertig</Btn>,
    informieren: () => <Btn variant="primary" onClick={() => setMail(true)}><Icon name="mail" /> Kunde: abholbereit</Btn>,
    abrechnen: () => <Btn variant="primary" onClick={rechnungErstellen} disabled={busy}>Rechnung erstellen</Btn>,
    entwurf: () => <Btn variant="primary" onClick={() => nav(`/rechnungen/${entwurf.id}`)}>Zum Rechnungsentwurf</Btn>,
    rechnung: () => <Btn variant="primary" onClick={() => nav(`/rechnungen/${gueltigeRechnung(rechnungen).id}`)}>{offen > 0 ? 'Zahlung erfassen' : 'Rechnung öffnen'}</Btn>,
  }[weg?.aktion]?.()

  return (
    <Page title={istAngebot(a) ? `Angebot ${angebotsnr(a)}` : `Auftrag ${a.auftragsnr}`} back={istAngebot(a) ? '/vorgaenge?art=angebote' : '/vorgaenge'}
      sub={<><Badge color={st.color}>{st.label}</Badge> · seit {datumZeit(a.annahme_am)}{a.fertig_am && ` · fertig ${datumZeit(a.fertig_am)}`}</>}
      actions={<>
        {haupt}
        {a.status === 'angenommen' && weg.aktion !== 'beginnen' && <Btn onClick={() => status('in_arbeit')} disabled={busy}>▶ In Arbeit</Btn>}
        {a.status === 'in_arbeit' && weg.aktion !== 'fertig' && <Btn onClick={() => status('fertig')} disabled={busy}>✔ Fertig</Btn>}
        {a.status === 'fertig' && weg.aktion !== 'informieren' && <Btn onClick={() => setMail(true)}><Icon name="mail" /> Kunde: abholbereit{a.benachrichtigt_am ? ' ✔' : ''}</Btn>}
        {['angenommen', 'in_arbeit'].includes(a.status) && !istAngebot(a) && !entwurf && pos.length > 0 && darf('rechnungen') && <Btn onClick={rechnungErstellen} disabled={busy}>Fertig &amp; Rechnung erstellen</Btn>}
        <WeitereAktionen immer={!alles}>
          {!gesperrt && !a.angebot && a.status !== 'fertig' && <Btn onClick={() => feld('angebot', 'offen')}>Angebot nötig</Btn>}
          {a.status === 'angenommen' && !a.da_seit && !unterschrieben && <Btn onClick={() => feld('da_seit', new Date().toISOString())}>Auto steht auf dem Hof</Btn>}
          <OrdnenKnopf o={ordnung} />
          <Btn onClick={() => nav(neuesTicket({ auftrag: id, kunde: a.kunde_id }))}>+ Ticket</Btn>
          {!gesperrt && !entwurf && weg.aktion !== 'abrechnen' && (a.status === 'fertig' || istAngebot(a)) && pos.length > 0 && darf('rechnungen') && <Btn onClick={rechnungErstellen} disabled={busy}>Rechnung erstellen</Btn>}
          {OFFEN.includes(a.status) && !rechnungen.length &&
            <Btn variant="danger" onClick={async () => { const n = await nichtGeliefert().then((l) => l.length, () => null); return (await dialog.confirm(n === null ? 'Auftrag stornieren? Ob noch bestellte Teile unterwegs sind, konnte gerade nicht geprüft werden.' : n ? `Auftrag stornieren? ${n} bestellte(s) Teil(e) sind noch unterwegs. Die Bestellung beim Händler bitte selbst stornieren.` : 'Auftrag stornieren?', { ok: 'Stornieren', danger: true, halten: true })) && status('storniert') }} disabled={busy}>Stornieren</Btn>}
        </WeitereAktionen>
      </>}>
      <Loading state={state} />
      <Gewaehlt fest kunde={a.kunde} fahrzeug={a.fahrzeug} link={`#/kunden/${a.kunde.id}`}>{a.fahrzeug && <><Btn className="small" data-taste="e" onClick={() => setEtikett(true)}>Etikett</Btn><Btn className="small" data-taste="h" onClick={() => nav(`/fahrzeug/${a.fahrzeug.id}`)}>Historie</Btn></>}<PortalKnopf className="small" kunde={a.kunde} auftrag={a} /></Gewaehlt>
      {etikett && a.fahrzeug && <Etiketten fahrzeug={a.fahrzeug} auftrag={a} positionen={pos} onClose={() => setEtikett(false)} />}
      <AuftragZusammen auftrag={a} onFertig={state.reload} />
      <AblaufLeiste weg={weg} />
      <Ampel l={prozess(a, { checks, freigaben, positionen: pos })} wege={{
        checkin: ['Check-in durchführen', () => nav(`/checkin?auftrag=${id}`)], durchsicht: ['Zur Durchsicht', () => zeigen('durchsicht', 'start')],
        freigabe: istAngebot(a) || a.angebot === 'offen' || a.angebot === 'verschickt' ? ['Zum Angebot', () => zeigen('angebot', 'center')] : ['Zu den Freigaben', () => zeigen('freigaben', 'start')],
        kontakt: a.status === 'fertig' ? ['Kunde informieren', () => setMail(true)] : a.kunde.mobil || a.kunde.telefon || a.kunde.email ? <Chips werte={KONTAKT} aktiv={(w) => kontaktListe(a.kontakt_weg).includes(w)} onToggle={(w) => feld('kontakt_weg', kontaktWechseln(a.kontakt_weg, w))} /> : ['Kontaktdaten eintragen', () => nav(`/kunden/${a.kunde_id}`)] }} />
      <ZusatzHinweis key={`z${id}`} auftrag={a} positionen={pos} onZeigen={() => setReiter('arbeit')} />
      <div className={`auftrag-kurz ${alles ? '' : 'am-pc'}`}>
        <KontaktKnoepfe K={a.kunde} wunsch={a.kontakt_weg} auftragId={a.id} betreff={`Auftrag ${a.auftragsnr}`} />
        {a.kundenwunsch && <p>{a.kundenwunsch}</p>}
        <ProtokollKnopf auftrag={a} />
      </div>
      {!gesperrt && darf('einkauf') && (weLeiste ? <Suspense fallback={null}><WareneingangLeiste auftrag={a} onChange={state.reload} onClose={() => weUmschalten(false)} /></Suspense> : <button type="button" className="we-lasche" onClick={() => weUmschalten(true)}><Icon name="paket" /> Wareneingang</button>)}
      <div className="auftrag-reiter am-pc" role="group" aria-label="Bereich">
        {[['arbeit', 'Arbeit'], ['auto', 'Auto & Kunde'], ['teile', 'Teile'], ['fotos', 'Fotos & Chat']].map(([k, l]) => <button key={k} type="button" aria-pressed={reiter === k} data-taste={k === 'arbeit' && reiter !== k && !alles ? 't' : undefined} className={alles ? 'pc-aus' : ''} onClick={() => ansicht(k)}>{l}</button>)}
        <button type="button" className="nur-pc" aria-pressed={alles} onClick={() => ansicht('alles')}>Alles</button>
      </div>
      <Ordnen o={ordnung} className={`auftrag-teile ${alles || ordnung.um ? '' : 'am-pc'}`} data-reiter={reiter} teile={[
        { id: 'kunde', klasse: 'ab-auto', el: <Card title="Kunde & Fahrzeug">
          <dl className="kv">
            <dt>Kunde</dt><dd><a href={`#/kunden/${a.kunde.id}`}>{a.kunde.anzeigename}</a> ({a.kunde.kundennr})</dd>
            <dt>Telefon</dt><dd>{a.kunde.mobil || a.kunde.telefon || '–'}</dd>
            <dt>Fahrzeug</dt><dd><FahrzeugZelle f={a.fahrzeug} /></dd>
            {a.fahrzeug?.fin && <><dt>FIN</dt><dd className="mono">{a.fahrzeug.fin}</dd></>}
            {a.fahrzeug?.hsn && <><dt>HSN/TSN</dt><dd className="mono">{a.fahrzeug.hsn} / {a.fahrzeug.tsn}</dd></>}
            {a.fahrzeug?.motorcode && <><dt>Motor</dt><dd>{a.fahrzeug.motorcode}</dd></>}
          </dl>
          <HochvoltHinweis kraftstoff={a.fahrzeug?.kraftstoff} />
          <KontaktKnoepfe K={a.kunde} wunsch={a.kontakt_weg} auftragId={a.id} betreff={`Auftrag ${a.auftragsnr}`} />
        </Card> },
        { id: 'auftrag', klasse: 'ab-auto auch-arbeit', el: <Card title="Auftrag">
          <div className="form">
            <Field label="km-Stand"><Selbst key={`k${a.id}`} wert={String(a.km_stand ?? '')} disabled={gesperrt || unterschrieben} inputMode="numeric" speichern={(t, alt) => feld('km_stand', t, alt)} /></Field>
            <Field label="Termin"><Selbst als={ZeitpunktEin} key={`t${a.id}`} wert={lokalInput(a.termin) || ''} disabled={gesperrt} speichern={(t, alt) => feld('termin', ausLokal(t), alt === undefined ? alt : ausLokal(alt))} /></Field>
            {'mechaniker' in a && [['mechaniker', 'Mechaniker'], ['berater', 'Berater']].map(([k, l]) => <Field key={k} label={l}>
              <Selbst key={`${k}${a.id}`} wert={teamText(a[k])} disabled={gesperrt} list="auftrag-team" maxLength={200} placeholder="Name" speichern={(t, alt) => feld(k, teamWert(t), alt === undefined ? alt : teamWert(alt))} /></Field>)}
            <Field label="Schlüsselfach"><Selbst key={`s${a.id}`} wert={a.schluessel_fach || ''} disabled={gesperrt} maxLength={40} placeholder="z. B. 12" speichern={(t, alt) => feld('schluessel_fach', t.trim(), alt)} /></Field>
            <TeamVorschlaege id="auftrag-team" />
            <label className="field check"><input type="checkbox" checked={a.vermittelt} disabled={gesperrt} onChange={(e) => feld('vermittelt', e.target.checked)} /><span>vermittelt</span></label>
            <Field label="Kundenwunsch" wide><Selbst als="textarea" rows={2} key={`w${a.id}`} wert={a.kundenwunsch || ''} disabled={gesperrt || unterschrieben} speichern={(t, alt) => feld('kundenwunsch', t, alt)} /></Field>
            <Field label="Interne Notiz (nicht auf Rechnung)" wide><Selbst als="textarea" rows={2} key={`n${a.id}`} wert={a.interne_notiz || ''} speichern={(t, alt) => feld('interne_notiz', t, alt)} /></Field>
          </div>
          {a.endkontrolle?.punkte && ['fertig', 'abgerechnet'].includes(a.status) && <p className="muted endkontrolle" style={{ marginBottom: 0 }}><b>Endkontrolle</b> am {datumZeit(a.endkontrolle.am)}, {autorName(a.endkontrolle.von)}: {kontrolleText(a.endkontrolle)}</p>}
          {!gesperrt && <FachHinweis fach={a.schluessel_fach} auftragId={id} onWahl={(n) => feld('schluessel_fach', n)} />}
        </Card> },
        { id: 'angebot', klasse: 'ab-arbeit', anker: 'angebot', el: a.angebot && <AngebotKarte auftrag={a} positionen={pos} gesperrt={gesperrt} onChange={state.reload} onAbgelehnt={async () => (await dialog.confirm('Kunde sagt ab. Auftrag stornieren?', { ok: 'Stornieren', danger: true, halten: true })) && status('storniert')} /> },
        { id: 'annahme', klasse: 'ab-auto', el: <Card title="Fahrzeugannahme" actions={unterschrieben
        ? <ProtokollKnopf auftrag={a} />
        : !gesperrt && a.status !== 'angenommen' && <Btn onClick={() => nav(`/checkin?auftrag=${id}`)}><Icon name="pkw" /> Check-in durchführen</Btn>}>
        {unterschrieben ? (
          <dl className="kv">
            <dt>Unterschrieben</dt><dd>{a.unterschrift_name} · {datumZeit(a.unterschrieben_am)}</dd>
            <dt>Tank</dt><dd>{a.tank != null ? TANK[a.tank] : '–'}</dd>
            <dt>Warnleuchten</dt><dd>{a.warnleuchten?.length ? a.warnleuchten.join(', ') : zustandErfasst(a) ? 'keine' : '–'}</dd>
            <dt>Schlüssel</dt><dd>{a.schluessel_fach ? `Fach ${a.schluessel_fach}` : '–'} · Felgenschloss {ja(a.felgenschloss)} · Serviceheft {ja(a.serviceheft)}</dd>
            {a.wertsachen && <><dt>Wertsachen</dt><dd>{a.wertsachen}</dd></>}
            <dt>Kostengrenze</dt><dd>{a.kostengrenze != null ? `${eur(a.kostengrenze)} netto` : 'Rücksprache bei Mehrkosten'}</dd>
            {a.abholung && <><dt>Abholung</dt><dd>{datumZeit(a.abholung)}</dd></>}
            {a.kontakt_weg && <><dt>Kontakt</dt><dd>{kontaktText(a.kontakt_weg)}</dd></>}
          </dl>
        ) : <p className="muted" style={{ margin: 0 }}>Noch kein Annahmeprotokoll. Beim Check-in entstehen Fotos, Tacho, Vorschäden und die Unterschrift des Kunden.</p>}
      </Card> },
        { id: 'uebergabe', klasse: 'ab-auto', el: <Uebergabe key={`uebergabe-${id}`} auftrag={a} /> },
        { id: 'unfall', klasse: 'ab-auto', el: <Unfallakte key={`unfall-${id}`} auftrag={a} positionen={pos} /> },
        { id: 'leihwagen', klasse: 'ab-auto', el: <LeihwagenKarte key={`leih-${id}`} auftrag={a} /> },
        { id: 'durchsicht', klasse: 'ab-arbeit nachher', anker: 'durchsicht', el: a.fahrzeug && <DurchsichtKarte key={`durchsicht-${id}`} auftrag={a} gesperrt={gesperrt} onChange={() => { setFrKey((k) => k + 1); state.reload() }} /> },
        { id: 'positionen', klasse: 'ab-arbeit', anker: 'positionen', ziel: weLeiste ? 'positionen' : undefined, el: <Positionen table="auftragsposition" fk="auftrag_id" parentId={id} kundeId={a.kunde_id} rows={pos} locked={gesperrt} pruefen={{ zeitMinuten: Number(zeit) }} onChange={state.reload} /> },
        { id: 'zusatz', klasse: 'ab-arbeit', el: ['angenommen', 'in_arbeit', 'fertig'].includes(a.status) && <ZusatzKarte auftrag={a} positionen={pos} /> },
        { id: 'teile', klasse: 'ab-teile', el: <TeileKarte key={`teile-${id}`} auftrag={a} positionen={pos} gesperrt={gesperrt} onChange={state.reload} /> },
        { id: 'freigabe', klasse: 'ab-arbeit', anker: 'freigaben', el: <FreigabeKarte key={`freigabe-${frKey}`} auftrag={a} onChange={state.reload} /> },
        { id: 'zeit', klasse: 'ab-arbeit', el: <ZeitUhr key={`uhr-${uhrKey}`} auftragId={id} kennzeichen={a.fahrzeug?.kennzeichen} gesperrt={gesperrt} /> },
        { id: 'nachkalk', klasse: 'ab-arbeit', el: a.status === 'abgerechnet' && <NachkalkKarte auftragId={id} /> },
        { id: 'chat', klasse: 'ab-fotos nachher', el: <Card title="👥 Team-Chat zum Auftrag"><ChatThread kanal="team" auftragId={id} hoehe={240} /></Card> },
        { id: 'fotos', klasse: 'ab-fotos', el: <FotoKarte auftragId={id} /> },
      ]} />
      {mail && <NachrichtModal titel="Kunde informieren: abholbereit" kunde={a.kunde} art="abholbereit" auftragId={id} an={a.kunde.email || ''}
        betreff={`Ihr Fahrzeug ${a.fahrzeug?.kennzeichen || ''} ist abholbereit`}
        text={`${anredeKurz(a.kunde)}\n\nIhr Fahrzeug ${a.fahrzeug?.kennzeichen || ''} ist fertig und kann abgeholt werden.\n\n${signatur(firma)}`}
        onClose={() => setMail(false)} onSent={() => q(supabase.from('auftrag').update({ benachrichtigt_am: new Date().toISOString() }).eq('id', id)).then(state.reload)} />}
      {rechnungen.length > 0 && (
        <Card title="Rechnungen zu diesem Auftrag">
          <Table rows={rechnungen} onRow={(r) => nav(`/rechnungen/${r.id}`)} cols={[
            { key: 'rechnungsnr', label: 'Nr.', render: (r) => r.rechnungsnr || <Badge color="gelb">Entwurf</Badge> },
            { key: 'typ', label: 'Typ', render: (r) => r.typ === 'storno' ? <Badge color="rot">Storno</Badge> : 'Rechnung' },
            { key: 'rechnungsdatum', label: 'Datum', render: (r) => datum(r.rechnungsdatum) },
            { key: 'summe_brutto', label: 'Brutto', align: 'r', render: (r) => eur(r.summe_brutto) },
          ]} />
        </Card>
      )}
      {!ordnung.um && <BetragLeiste positionen={pos} onClick={() => { ansicht(alles ? 'alles' : 'arbeit'); setTimeout(() => document.getElementById('positionen')?.scrollIntoView({ block: 'start' }), 60) }} />}
    </Page>
  )
}
