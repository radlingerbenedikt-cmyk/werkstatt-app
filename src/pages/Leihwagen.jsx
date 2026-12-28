import { useNeu } from '../useNeu'
import LoeschKnopf from '../LoeschKnopf'
import { datumPflicht, monatText, huVorbei } from '../lib/eingabe'
import { ZeitpunktEin } from '../ZeitEin'
import { OrdnenFenster, OrdnenKnopf, useOrdnung } from '../Ordnen'
import DatumEin from '../DatumEin'
import { kmLesen } from '../lib/zahl'
import { kennzeichenFehler, kmAuffaellig, kmFehler, pruefen, zwischen } from '../lib/gueltig'
import { useState } from 'react'
import Icon from '../Icon'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, In, Loading, Modal, Page, SearchSelect, Sel, Table, Txt, useAction, useDialog, useForm, useLoad } from '../ui'
import { ausLokal, clean, datum, datumZeit, download, eur, isoDatum, lokalInput, num, zeitText } from '../lib/format'
import { plusTage, tagStart, wochentag, zeitAmTag } from '../lib/kalender'
import { kundeText, sucheKunden } from '../lib/daten'
import { amTag, ausgabeHinweise, ende, fahrerZu, istFrei, rueckgabeLesen, TANK, ueberfaellig, zustand } from '../lib/leihwagen'
import { leihvertragPdf } from '../lib/dokument-pdf'
import { FotoKnopf, Unterschrift } from '../Annahme'
import PdfViewer from '../PdfViewer'
import { Vorlagen } from './Dokumente'
import { useAendern } from '../useAendern'

const VOLL = '*, kunde(id, typ, anzeigename, telefon, mobil, strasse, plz, ort), leihwagen(*), auftrag(id, auftragsnr, status)'
const STATUS = { reserviert: ['blau', 'reserviert'], ausgegeben: ['orange', 'unterwegs'], zurueck: ['gruen', 'zurück'], storniert: ['grau', 'storniert'] }
const ZUSTAND = { frei: ['gruen', 'frei'], unterwegs: ['orange', 'unterwegs'], ueberfaellig: ['rot', 'überfällig'], reserviert: ['blau', 'gleich reserviert'] }
const wagenText = (w) => [w?.kennzeichen, [w?.marke, w?.modell].filter(Boolean).join(' ')].filter(Boolean).join(' · ')

function StatusBadge({ v }) {
  return ueberfaellig(v) ? <Badge color="rot">überfällig</Badge> : <Badge color={STATUS[v.status][0]}>{STATUS[v.status][1]}</Badge>
}

const REITER = [['uebersicht', 'Übersicht', true], ['vertraege', 'Verträge'], ['flotte', 'Wagen'], ['vorlagen', 'Bedingungen']].map(([id, name, fest]) => ({ id, name, fest }))

export default function Leihwagen() {
  const ordnung = useOrdnung('leihwagen', REITER)
  const [params, setParams] = useSearchParams()
  const reiter = params.get('r') || ordnung.liste.find((x) => !x.weg).id
  const [vertrag, setVertrag] = useState(null)
  const [neu, setNeu] = useState(null)
  const [wagen, setWagen] = useState(null)
  const state = useLoad(async () => {
    const [flotte, vertraege] = await Promise.all([
      q(supabase.from('leihwagen').select('*').order('kennzeichen')),
      q(supabase.from('leihvertrag').select(VOLL).order('von', { ascending: false }).limit(500)),
    ])
    return { flotte, vertraege }
  }, [])
  const d = state.data
  return (
    <Page title="Leihwagen" sub="Werkstattersatzwagen und Mietwagen"
      actions={<><OrdnenKnopf o={ordnung}>Reiter ordnen</OrdnenKnopf><Btn onClick={() => setWagen({})}>+ Wagen</Btn><Btn variant="primary" disabled={!d?.flotte.some((w) => w.aktiv)} onClick={() => setNeu({})}>+ Reservieren / ausgeben</Btn></>}>
      <OrdnenFenster o={ordnung} titel="Reiter ordnen" text="Der oberste Reiter ist beim Öffnen gewählt." />
      <div className="reiter">
        {ordnung.liste.filter((x) => !x.weg).map(({ id: k, name: l }) =>
          <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setParams({ r: k })}>{l}</button>)}
      </div>
      {!d ? <Loading state={state} /> : <>
        {reiter === 'uebersicht' && <Uebersicht d={d} onVertrag={setVertrag} onNeu={setNeu} onWagen={setWagen} />}
        {reiter === 'vertraege' && <Vertraege d={d} onVertrag={setVertrag} />}
        {reiter === 'flotte' && <Card><Table rows={d.flotte} onRow={setWagen} empty="Noch kein Leihwagen angelegt" cols={[
          { key: 'k', label: 'Wagen', render: (w) => <><b>{w.kennzeichen}</b> {w.marke} {w.modell}{!w.aktiv && <> <Badge>inaktiv</Badge></>}</> },
          { key: 'km', label: 'km', align: 'r', render: (w) => num(w.km_stand) },
          { key: 'hu', label: 'HU bis', render: (w) => monatText(w.naechste_hu) || '–' },
          { key: 't', label: 'Miete/Tag', align: 'r', render: (w) => Number(w.tagessatz_brutto) ? eur(w.tagessatz_brutto) : 'kostenlos' },
          { key: 's', label: 'Schäden', render: (w) => w.schaeden || '–' },
        ]} /></Card>}
        {reiter === 'vorlagen' && <Vorlagen bereich="leihwagen" />}
      </>}
      {neu && d && <NeuerVertrag vorgabe={neu} flotte={d.flotte.filter((w) => w.aktiv)} vertraege={d.vertraege} onClose={() => setNeu(null)}
        onSaved={(v) => { setNeu(null); state.reload(); setVertrag(v) }} />}
      {wagen && <WagenForm wagen={wagen} onClose={() => setWagen(null)} onSaved={() => { setWagen(null); state.reload() }} />}
      {vertrag && <Vertrag id={vertrag.id} onClose={() => { setVertrag(null); state.reload() }} />}
    </Page>
  )
}

function Uebersicht({ d, onVertrag, onNeu, onWagen }) {
  const [start, setStart] = useState(() => tagStart(new Date()))
  const tage = Array.from({ length: 14 }, (_, i) => plusTage(start, i))
  const flotte = d.flotte.filter((w) => w.aktiv)
  const schieben = (n) => setStart((s) => plusTage(s, n))
  if (!flotte.length) return <Card><p className="muted">Lege zuerst deine Leihwagen an („+ Wagen“).</p></Card>
  return <>
    <div className="leih-karten">
      {flotte.map((w) => {
        const z = zustand(w.id, d.vertraege)
        const huBald = w.naechste_hu && new Date(w.naechste_hu) - Date.now() < 30 * 86400e3
        return <button key={w.id} className={`leih-karte ${z.art}`} onClick={() => z.vertrag && z.art !== 'frei' ? onVertrag(z.vertrag) : onNeu({ leihwagen_id: w.id })}>
          <span className="teil-kopf"><b>{w.kennzeichen}</b><Badge color={ZUSTAND[z.art][0]}>{ZUSTAND[z.art][1]}</Badge></span>
          <span className="muted">{w.marke} {w.modell} · {num(w.km_stand)} km</span>
          <span>{z.art === 'frei' ? (z.vertrag ? `nächste Reservierung ${datumZeit(z.vertrag.von)}` : 'antippen zum Ausgeben') : `${z.vertrag.kunde?.anzeigename} · bis ${datumZeit(ende(z.vertrag))}`}</span>
          {huBald && <Badge color="gelb">HU {monatText(w.naechste_hu)}</Badge>}
        </button>
      })}
    </div>
    <Card title="Belegung" actions={<><Btn className="small" onClick={() => schieben(-7)} aria-label="Eine Woche zurück">←</Btn><Btn className="small" onClick={() => schieben(7)} aria-label="Eine Woche weiter">→</Btn></>}>
      <div className="table-wrap"><table className="leih-plan"><thead><tr><th>Wagen</th>{tage.map((t) => <th key={t.getTime()} className={[0, 6].includes(wochentag(t)) ? 'we' : ''}>{zeitText(t, { weekday: 'short' })}<br />{zeitText(t, { day: 'numeric', month: 'numeric' })}</th>)}</tr></thead>
        <tbody>{flotte.map((w) => <tr key={w.id}><td><button className="link" onClick={() => onWagen(w)}>{w.kennzeichen}</button></td>
          {tage.map((t) => { const v = amTag(d.vertraege, w.id, t)[0]
            return <td key={t.getTime()} className={v ? `belegt ${ueberfaellig(v) ? 'ueberfaellig' : v.status}` : ''}>
              {v ? <button title={`${v.kunde?.anzeigename} · ${STATUS[v.status][1]}`} onClick={() => onVertrag(v)}>{(v.kunde?.typ === 'gewerbe' ? v.kunde.anzeigename : (v.kunde?.anzeigename || '').split(' ').pop()).slice(0, 8)}</button>
                : <button aria-label={`${w.kennzeichen} am ${datum(t)} reservieren`} onClick={() => { const von = zeitAmTag(t, 8 * 60); const jetzt = new Date(); onNeu({ leihwagen_id: w.id, von: von < jetzt ? jetzt : von }) }}>+</button>}</td> })}</tr>)}</tbody></table></div>
    </Card>
  </>
}

function Vertraege({ d, onVertrag }) {
  const [filter, setFilter] = useState('offen')
  const [wer, setWer] = useState({ wagen: '', zeit: '' })
  const treffer = wer.wagen && wer.zeit ? fahrerZu(d.vertraege, wer.wagen, new Date(ausLokal(wer.zeit))) : undefined
  const rows = d.vertraege.filter((v) => filter === 'alle' || (filter === 'offen' ? ['reserviert', 'ausgegeben'].includes(v.status) : v.status === filter))
  return <>
    <Card title="Wer ist gefahren?">
      <p className="muted" style={{ marginTop: 0 }}>Zum Beispiel für einen Bußgeldbescheid.</p>
      <div className="form">
        <Field label="Wagen"><select value={wer.wagen} onChange={(e) => setWer({ ...wer, wagen: e.target.value })}><option value="">— wählen —</option>{d.flotte.map((w) => <option key={w.id} value={w.id}>{wagenText(w)}</option>)}</select></Field>
        <Field label="Zeitpunkt"><input type="datetime-local" value={wer.zeit} onChange={(e) => setWer({ ...wer, zeit: e.target.value })} /></Field>
      </div>
      {treffer === null && <p>Zu diesem Zeitpunkt war der Wagen nicht ausgegeben.</p>}
      {treffer && <p><b>{treffer.fahrer_name}</b> ({treffer.kunde?.anzeigename}) · <button className="link" onClick={() => onVertrag(treffer)}>Vertrag {treffer.nummer}</button></p>}
    </Card>
    <div className="toolbar"><select aria-label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="offen">Offene</option><option value="zurueck">Zurückgegeben</option><option value="storniert">Stornierte</option><option value="alle">Alle</option></select></div>
    <Card><Table rows={rows} empty={filter === 'offen' ? 'Gerade ist kein Leihwagen reserviert oder ausgegeben' : d.vertraege.length ? 'Kein Vertrag passt zu dieser Auswahl' : 'Noch keine Verträge. Neue entstehen oben mit „+ Reservieren / ausgeben“.'} onRow={onVertrag} cols={[
      { key: 'nummer', label: 'Nr.' }, { key: 'w', label: 'Wagen', render: (v) => v.leihwagen?.kennzeichen }, { key: 'k', label: 'Kunde', render: (v) => v.kunde?.anzeigename },
      { key: 'z', label: 'Zeitraum', render: (v) => `${datumZeit(v.ausgabe_am || v.von)} – ${datumZeit(v.rueckgabe_am || ende(v))}` },
      { key: 'a', label: 'Art', render: (v) => v.art === 'miete' ? 'Miete' : 'kostenlos' }, { key: 's', label: 'Status', render: (v) => <StatusBadge v={v} /> },
    ]} /></Card>
  </>
}

function WagenForm({ wagen, onClose, onSaved }) {
  const aendern = useAendern(wagen)
  const [f, set] = useForm({ kennzeichen: '', marke: '', modell: '', fin: '', kraftstoff: '', km_stand: 0, naechste_hu: '', versicherung: '', vermietfahrzeug: false, tagessatz_brutto: 0, km_frei_tag: '', mehrkm_brutto: 0, kaution: 0, selbstbeteiligung: '', schaeden: '', notiz: '', aktiv: true, ...wagen })
  const [run, busy] = useAction()
  const speichern = () => run(async () => {
    if (!f.kennzeichen.trim()) throw new Error('Kennzeichen fehlt')
    datumPflicht(f.naechste_hu, 'HU bis')
    pruefen([['Kennzeichen', f.kennzeichen, kennzeichenFehler, wagen.kennzeichen], ['km-Stand', f.km_stand, kmFehler], ['Miete je Tag', f.tagessatz_brutto, zwischen(0, 5000)], ['Freikilometer', f.km_frei_tag, zwischen(0, 10000)], ['Mehrkilometer', f.mehrkm_brutto, zwischen(0, 100)], ['Kaution', f.kaution, zwischen(0, 100000)], ['Selbstbeteiligung', f.selbstbeteiligung, zwischen(0, 100000)]])
    const { id, erstellt_am: _e, ...rest } = f
    const z = clean({ ...rest, kennzeichen: f.kennzeichen.trim().toUpperCase(), fin: (f.fin || '').trim().toUpperCase() }, ['km_stand', 'tagessatz_brutto', 'km_frei_tag', 'mehrkm_brutto', 'kaution', 'selbstbeteiligung'])
    for (const k of ['km_stand', 'tagessatz_brutto', 'mehrkm_brutto', 'kaution']) z[k] = z[k] || 0
    if (id) { if (!(await aendern('leihwagen', z))) return false } else await q(supabase.from('leihwagen').insert(z))
    onSaved()
  }, 'Leihwagen gespeichert')
  const p = { f, set }
  return <Modal title={wagen.id ? `Leihwagen ${wagen.kennzeichen}` : 'Neuer Leihwagen'} onClose={onClose} wide footer={<>{wagen.id && <LoeschKnopf art="leihwagen" id={wagen.id} name={`Leihwagen ${wagen.kennzeichen}`} onWeg={onSaved} />}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
    <div className="form">
      <In {...p} k="kennzeichen" label="Kennzeichen *" /><In {...p} k="marke" label="Marke" /><In {...p} k="modell" label="Modell" /><In {...p} k="fin" label="Fahrgestellnummer" maxLength={17} />
      <Sel {...p} k="kraftstoff" label="Kraftstoff" options={[...new Set(['', 'Benzin', 'Diesel', 'Elektro', 'Hybrid (Benzin)', 'Hybrid (Diesel)', 'Autogas', 'Erdgas', wagen.kraftstoff || ''])].map((x) => ({ value: x, label: x || '—' }))} /><In {...p} k="km_stand" label="km-Stand" inputMode="numeric" /><Field label="HU bis"><DatumEin monat value={f.naechste_hu} onChange={set('naechste_hu')} /></Field><In {...p} k="versicherung" label="Versicherung / Vertragsnr." />
      <In {...p} k="tagessatz_brutto" label="Miete je Tag (brutto)" inputMode="decimal" hint="0 = kostenlos" /><In {...p} k="km_frei_tag" label="Freikilometer je Tag" inputMode="numeric" hint="leer = unbegrenzt" /><In {...p} k="mehrkm_brutto" label="Mehrkilometer (brutto)" inputMode="decimal" />
      <In {...p} k="kaution" label="Kaution" inputMode="decimal" /><In {...p} k="selbstbeteiligung" label="Selbstbeteiligung" inputMode="decimal" />
      <In {...p} k="vermietfahrzeug" type="checkbox" label="Als Selbstfahrervermietfahrzeug zugelassen und versichert" wide />
      <Txt {...p} k="schaeden" label="Bekannte Schäden" rows={2} /><Txt {...p} k="notiz" label="Notiz" rows={2} />
      <In {...p} k="aktiv" type="checkbox" label="Aktiv (kann vergeben werden)" />
    </div>
  </Modal>
}

export function NeuerVertrag({ vorgabe, flotte, vertraege, onClose, onSaved }) {
  const von0 = vorgabe.von || new Date(); const bis0 = zeitAmTag(plusTage(von0, 1), 17 * 60)
  const [kunde, setKunde] = useState(vorgabe.kunde || null)
  const start = vorgabe.leihwagen_id || ''
  const konditionen = (id) => { const w = flotte.find((x) => x.id === id); return w ? { tagessatz_brutto: w.tagessatz_brutto, km_frei_tag: w.km_frei_tag ?? '', mehrkm_brutto: w.mehrkm_brutto, kaution: w.kaution, selbstbeteiligung: w.selbstbeteiligung ?? '' } : {} }
  const [f, set, setF] = useForm({ leihwagen_id: start, art: 'leihe', von: lokalInput(von0), bis: lokalInput(bis0), notiz: '', ...konditionen(start) })
  const [run, busy] = useAction(), speichern = useNeu('leihvertrag')
  const von = f.von && new Date(ausLokal(f.von)), bis = f.bis && new Date(ausLokal(f.bis))
  const anlegen = () => run(async () => {
    if (!kunde) throw new Error('Kunde wählen'); if (!f.leihwagen_id) throw new Error('Wagen wählen')
    if (!(von < bis)) throw new Error('Rückgabe muss nach der Ausgabe liegen')
    if (bis < new Date()) throw new Error('Der Zeitraum liegt in der Vergangenheit.')
    pruefen([['Miete je Tag', f.tagessatz_brutto, zwischen(0, 5000)], ['Freikilometer', f.km_frei_tag, zwischen(0, 10000)], ['Mehrkilometer', f.mehrkm_brutto, zwischen(0, 100)], ['Kaution', f.kaution, zwischen(0, 100000)], ['Selbstbeteiligung', f.selbstbeteiligung, zwischen(0, 100000)]])
    const z = clean({ ...f, von: von.toISOString(), bis: bis.toISOString() }, ['tagessatz_brutto', 'km_frei_tag', 'mehrkm_brutto', 'kaution', 'selbstbeteiligung'])
    for (const k of ['tagessatz_brutto', 'mehrkm_brutto', 'kaution']) z[k] = f.art === 'miete' || k === 'kaution' ? z[k] || 0 : 0
    onSaved(await speichern({ ...z, kunde_id: kunde.id, auftrag_id: vorgabe.auftrag_id || null }))
  }, 'Reserviert')
  return <Modal title="Leihwagen reservieren" onClose={onClose} wide footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy}>Reservieren</Btn></>}>
    <div className="form">
      {vorgabe.kunde ? <Field label="Kunde"><input value={vorgabe.kunde.anzeigename} disabled /></Field> : <SearchSelect label="Kunde *" search={sucheKunden} render={kundeText} value={kunde} onSelect={setKunde} />}
      <Field label="Ausgabe"><ZeitpunktEin value={f.von} onChange={set('von')} /></Field>
      <Field label="Rückgabe"><ZeitpunktEin value={f.bis} onChange={set('bis')} /></Field>
      <Field label="Wagen *"><select value={f.leihwagen_id} onChange={(e) => setF((x) => ({ ...x, leihwagen_id: e.target.value, ...konditionen(e.target.value) }))}>
        <option value="">— wählen —</option>
        {flotte.map((w) => { const frei = von && bis ? istFrei(w.id, vertraege, von, bis) : true; return <option key={w.id} value={w.id} disabled={!frei}>{wagenText(w)}{frei ? '' : ' – belegt'}</option> })}</select></Field>
      <Sel f={f} set={set} k="art" label="Art" options={[{ value: 'leihe', label: 'Leihwagen (kostenlos)' }, { value: 'miete', label: 'Mietwagen (gegen Entgelt)' }]} />
      {f.art === 'miete' && <><In f={f} set={set} k="tagessatz_brutto" label="Miete je Tag (brutto)" inputMode="decimal" /><In f={f} set={set} k="mehrkm_brutto" label="Mehrkilometer (brutto)" inputMode="decimal" /></>}
      <In f={f} set={set} k="km_frei_tag" label="Freikilometer je Tag" inputMode="numeric" hint="leer = unbegrenzt" />
      <In f={f} set={set} k="kaution" label="Kaution" inputMode="decimal" /><In f={f} set={set} k="selbstbeteiligung" label="Selbstbeteiligung" inputMode="decimal" />
      <Txt f={f} set={set} k="notiz" label="Interne Notiz" rows={2} />
    </div>
    <p className="muted">Fahrer, Führerschein und Unterschrift kommen im nächsten Schritt bei der Ausgabe.</p>
  </Modal>
}

function Vertrag({ id, onClose }) {
  const nav = useNavigate()
  const { firma } = useFirma()
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [schritt, setSchritt] = useState(null)
  const [pdf, setPdf] = useState(null)
  const state = useLoad(async () => {
    const [v, fotos] = await Promise.all([q(supabase.from('leihvertrag').select(VOLL).eq('id', id).single()), q(supabase.from('leihvertrag_foto').select('*').eq('leihvertrag_id', id).order('erstellt_am'))])
    return { v, fotos, kosten: v.status === 'zurueck' && v.art === 'miete' ? await rpc('leihvertrag_kosten', { p_id: id }) : null }
  }, [id])
  const d = state.data, v = d?.v
  if (!d) return <Modal title="Vertrag" onClose={onClose}><Loading state={state} /></Modal>
  if (schritt) return <Uebergabe phase={schritt} v={v} fotos={d.fotos.filter((f) => f.phase === schritt)} onFoto={state.reload} onClose={() => setSchritt(null)} onSaved={() => { setSchritt(null); state.reload() }} />
  if (pdf) return <PdfViewer bytes={pdf} titel={`Vertrag ${v.nummer}`} onClose={() => setPdf(null)} onSave={() => download(pdf, `${v.nummer}.pdf`, 'application/pdf')} />
  const drucken = () => run(async () => setPdf(await leihvertragPdf({ F: firma, v: v.status === 'reserviert' ? { ...v, ausgabe_schaeden: v.leihwagen?.schaeden, bedingungen: (await q(supabase.from('dokument_vorlage').select('text').eq('id', `bedingungen_${v.art}`).single())).text } : v, fotos: d.fotos, kosten: d.kosten })))
  const verlaengern = async () => {
    const t = await dialog.prompt('Neues Rückgabedatum', { label: 'TT.MM.JJJJ HH:MM', ok: 'Verlängern' })
    if (!t) return false
    run(async () => {
      const neu = rueckgabeLesen(t)
      if (new Date(neu) <= new Date(v.von)) throw new Error('Das neue Rückgabedatum muss nach der Ausgabe liegen.')
      await q(supabase.from('leihvertrag').update({ verlaengert_bis: neu }).eq('id', id)); state.reload()
    }, 'Verlängert')
  }
  const stornieren = async () => (await dialog.confirm('Reservierung stornieren?', { ok: 'Stornieren', danger: true, halten: true })) && run(async () => { await q(supabase.from('leihvertrag').update({ status: 'storniert' }).eq('id', id)); state.reload() })
  const berichtigen = async () => {
    const t = await dialog.prompt(`Rückgabe berichtigen. Bei der Ausgabe waren es ${num(v.ausgabe_km)} km, eingetragen sind ${num(v.rueckgabe_km)} km. Der alte Wert bleibt in der Notiz stehen.`, { label: 'Richtiger km-Stand', title: 'Rückgabe berichtigen', ok: 'Berichtigen' })
    if (!t) return false
    run(async () => {
      const km = kmLesen(t)
      if (km == null || km < v.ausgabe_km) throw new Error(`Der km-Stand muss mindestens ${num(v.ausgabe_km)} sein.`)
      const viel = kmAuffaellig(v.ausgabe_km, km, v.ausgabe_am, new Date(v.rueckgabe_am))
      if (viel && !(await dialog.confirm(`${num(km)} km: ${viel}. Stimmt das wirklich?`, { title: 'km-Stand prüfen', ok: 'Ja, stimmt', abbruch: 'Ändern' }))) return false
      await q(supabase.from('leihvertrag').update({ rueckgabe_km: km }).eq('id', id)); state.reload()
    }, 'Rückgabe berichtigt')
  }
  const berechnen = () => run(async () => { await rpc('leihvertrag_berechnen', { p_id: id }); state.reload() }, 'Als Position am Auftrag eingetragen')
  return <Modal title={`${v.art === 'miete' ? 'Mietvertrag' : 'Leihvertrag'} ${v.nummer}`} onClose={onClose} wide footer={<>
    <Btn onClick={drucken} disabled={busy}><Icon name="rechnung" /> {v.status === 'reserviert' ? 'Entwurf ansehen' : 'Vertrag'}</Btn>
    {v.status === 'reserviert' && <><Btn variant="danger" onClick={stornieren} disabled={busy}>Stornieren</Btn><Btn variant="primary" onClick={() => setSchritt('ausgabe')}>Ausgeben</Btn></>}
    {v.status === 'ausgegeben' && <><Btn onClick={verlaengern} disabled={busy}>Verlängern</Btn><Btn variant="primary" onClick={() => setSchritt('rueckgabe')}>Zurücknehmen</Btn></>}
    {v.status === 'zurueck' && !v.auftragsposition_id && <Btn onClick={berichtigen} disabled={busy}>Rückgabe berichtigen</Btn>}
    {v.status === 'zurueck' && v.art === 'miete' && v.auftrag_id && !v.auftragsposition_id && <Btn variant="primary" onClick={berechnen} disabled={busy}>Auf Auftrag übernehmen</Btn>}
  </>}>
    <dl className="kv">
      <dt>Status</dt><dd><StatusBadge v={v} /></dd>
      <dt>Wagen</dt><dd>{wagenText(v.leihwagen)}</dd>
      <dt>Kunde</dt><dd>{v.kunde?.anzeigename}{(v.kunde?.mobil || v.kunde?.telefon) && <> · <a href={`tel:${(v.kunde.mobil || v.kunde.telefon).replace(/[^\d+]/g, '')}`}>{v.kunde.mobil || v.kunde.telefon}</a></>}</dd>
      {v.auftrag && <><dt>Auftrag</dt><dd><button className="link" onClick={() => nav(`/auftraege/${v.auftrag.id}`)}>{v.auftrag.auftragsnr}</button></dd></>}
      <dt>Zeitraum</dt><dd>{datumZeit(v.ausgabe_am || v.von)} – {datumZeit(ende(v))}{v.verlaengert_bis && ' (verlängert)'}</dd>
      {v.fahrer_name && <><dt>Fahrer</dt><dd>{v.fahrer_name} · Führerschein geprüft {datumZeit(v.fuehrerschein_geprueft_am)}</dd></>}
      {v.ausgabe_km != null && <><dt>Ausgabe</dt><dd>{num(v.ausgabe_km)} km · Tank {TANK[v.ausgabe_tank]} · {v.ausgabe_schaeden || 'keine Schäden'}</dd></>}
      {v.status === 'zurueck' && <><dt>Rückgabe</dt><dd>{datumZeit(v.rueckgabe_am)} · {num(v.rueckgabe_km)} km · Tank {TANK[v.rueckgabe_tank]} · {v.rueckgabe_schaeden || 'keine Schäden'}</dd></>}
      {v.status === 'zurueck' && v.rueckgabe_tank < v.ausgabe_tank && <><dt>Tank</dt><dd><Badge color="gelb">weniger als bei Ausgabe</Badge></dd></>}
      {d.kosten && <><dt>Miete</dt><dd><b>{eur(d.kosten.gesamt_brutto)}</b> brutto: {d.kosten.tage} Tage{Number(d.kosten.mehr_km) > 0 && ` + ${num(d.kosten.mehr_km)} Mehrkilometer`}{v.auftragsposition_id ? ' · am Auftrag eingetragen ✔' : !v.auftrag_id ? ' · kein Auftrag, bitte als eigene Rechnung schreiben' : ''}</dd></>}
      {v.notiz && <><dt>Notiz</dt><dd>{v.notiz}</dd></>}
    </dl>
    {d.fotos.length > 0 && <div className="leih-fotos">{d.fotos.map((f) => <figure key={f.id}><img src={f.bild} alt={f.phase === 'ausgabe' ? 'Foto bei Ausgabe' : 'Foto bei Rückgabe'} /><figcaption>{f.phase === 'ausgabe' ? 'Ausgabe' : 'Rückgabe'}</figcaption></figure>)}</div>}
  </Modal>
}

/** Ausgabe bzw. Rücknahme: Zustand, Fotos, Unterschrift */
function Uebergabe({ phase, v, fotos, onFoto, onClose, onSaved }) {
  const aus = phase === 'ausgabe', w = v.leihwagen
  const [f, set] = useForm(aus ? { fahrer_name: v.kunde?.typ === 'gewerbe' ? '' : v.kunde?.anzeigename || '', fahrer_geburtsdatum: '', fuehrerschein_nr: '', geprueft: false, km: w.km_stand, tank: w.tank ?? 8, schaeden: w.schaeden || '' }
    : { km: '', tank: v.ausgabe_tank ?? 8, schaeden: v.ausgabe_schaeden || '' })
  const [sig, setSig] = useState(null)
  const dialog = useDialog()
  const [run, busy] = useAction()
  const vorlage = useLoad(() => q(supabase.from('dokument_vorlage').select('*').eq('id', `bedingungen_${v.art}`).single()), [])
  const hinweise = aus ? ausgabeHinweise(w, { ...v, fahrer_geburtsdatum: f.fahrer_geburtsdatum }) : []
  const foto = async (bild) => { await q(supabase.from('leihvertrag_foto').insert({ leihvertrag_id: v.id, phase, bild })); onFoto() }
  const huAb = aus && huVorbei(w.naechste_hu)
  const speichern = () => run(async () => {
    if (huAb) throw new Error('Die HU ist abgelaufen. Der Wagen darf so nicht vergeben werden.')
    const km = kmLesen(f.km); if (km == null) throw new Error('km-Stand eintragen')
    const zuletzt = aus ? w.km_stand || 0 : v.ausgabe_km
    if (km < zuletzt) throw new Error(`Der km-Stand muss mindestens ${num(zuletzt)} sein (${aus ? 'letzter Stand des Wagens' : 'Stand bei der Ausgabe'}).`)
    const viel = aus ? (km - zuletzt > 2000 ? `${num(km - zuletzt)} km mehr als beim letzten Mal` : '') : kmAuffaellig(v.ausgabe_km, km, v.ausgabe_am)
    if (viel && !(await dialog.confirm(`${num(km)} km eingetragen: ${viel}. Stimmt das wirklich?`, { title: 'km-Stand prüfen', ok: 'Ja, stimmt', abbruch: 'Ändern' }))) return false
    const jetzt = new Date().toISOString()
    if (aus) {
      if (f.fahrer_geburtsdatum && f.fahrer_geburtsdatum > isoDatum()) throw new Error('Das Geburtsdatum liegt in der Zukunft'); if (!f.fahrer_name.trim()) throw new Error('Fahrer eintragen'); if (!f.geprueft) throw new Error('Führerschein im Original prüfen und bestätigen'); if (!sig) throw new Error('Unterschrift fehlt')
      if (!vorlage.data) throw new Error('Bedingungen konnten nicht geladen werden')
      await q(supabase.from('leihvertrag').update({ status: 'ausgegeben', fahrer_name: f.fahrer_name.trim(), fahrer_geburtsdatum: f.fahrer_geburtsdatum || null, fuehrerschein_nr: f.fuehrerschein_nr.trim() || null, fuehrerschein_geprueft_am: jetzt,
        ausgabe_am: jetzt, ausgabe_km: km, ausgabe_tank: Number(f.tank), ausgabe_schaeden: f.schaeden.trim() || null, bedingungen: vorlage.data.text, unterschrift: sig, unterschrift_name: f.fahrer_name.trim(),
        stand: { kunde: v.kunde, wagen: { kennzeichen: w.kennzeichen, marke: w.marke, modell: w.modell, fin: w.fin, versicherung: w.versicherung } } }).eq('id', v.id))
    } else {
      await q(supabase.from('leihvertrag').update({ status: 'zurueck', rueckgabe_am: jetzt, rueckgabe_km: km, rueckgabe_tank: Number(f.tank), rueckgabe_schaeden: f.schaeden.trim() || null, rueckgabe_unterschrift: sig, rueckgabe_unterschrift_name: sig ? v.fahrer_name : null }).eq('id', v.id))
    }
    onSaved()
  }, aus ? 'Wagen ausgegeben' : 'Wagen zurückgenommen')
  return <Modal title={`${w.kennzeichen} ${aus ? 'ausgeben' : 'zurücknehmen'}`} onClose={onClose} eingaben={!!sig || undefined} wide footer={<><Btn onClick={onClose}>Zurück</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>{aus ? 'Ausgeben' : 'Zurücknehmen'}</Btn></>}>
    {huAb && <div className="fehler" role="alert">Die HU ist abgelaufen. Der Wagen darf so nicht vergeben werden.</div>}
    {hinweise.map((h) => <div key={h} className="hinweis">{h}</div>)}
    {aus && vorlage.data && !vorlage.data.geprueft_am && <div className="hinweis">Die Vertragsbedingungen sind ein ungeprüfter Entwurf. Bitte rechtlich prüfen lassen und unter „Bedingungen“ freigeben.</div>}
    <div className="form">
      {aus && <><In f={f} set={set} k="fahrer_name" label="Fahrer *" /><In f={f} set={set} k="fahrer_geburtsdatum" label="Geburtsdatum" type="date" max={isoDatum()} /><In f={f} set={set} k="fuehrerschein_nr" label="Führerschein-Nr." />
        <In f={f} set={set} k="geprueft" type="checkbox" label="Führerschein im Original gesehen und gültig *" /></>}
      <In f={f} set={set} k="km" label="km-Stand *" inputMode="numeric" pruefe={kmFehler} hint={aus ? '' : `bei Ausgabe ${num(v.ausgabe_km)} km`} />
      <Field label="Tank"><select value={f.tank} onChange={set('tank')}>{TANK.map((t, i) => <option key={t} value={i}>{t}</option>)}</select></Field>
      <Txt f={f} set={set} k="schaeden" label={aus ? 'Vorhandene Schäden' : 'Schäden bei Rückgabe (alte und neue)'} rows={2} />
    </div>
    <div className="actions" style={{ margin: '12px 0' }}><FotoKnopf onFoto={foto} multiple><Icon name="kamera" /> Fotos vom Zustand</FotoKnopf><span className="muted">{fotos.length} Fotos</span></div>
    {fotos.length > 0 && <div className="leih-fotos">{fotos.map((x) => <img key={x.id} src={x.bild} alt="Übergabefoto" />)}</div>}
    {aus && <details><summary>Bedingungen lesen</summary><p style={{ whiteSpace: 'pre-wrap' }}>{vorlage.data?.text}</p></details>}
    <h3>Unterschrift {aus ? '*' : '(empfohlen)'}</h3>
    <Unterschrift onChange={setSig} />
  </Modal>
}

/** Karte am Auftrag */
export function LeihwagenKarte({ auftrag }) {
  const [neu, setNeu] = useState(null)
  const [offen, setOffen] = useState(null)
  const state = useLoad(async () => {
    const [eigene, flotte, belegt] = await Promise.all([q(supabase.from('leihvertrag').select(VOLL).eq('auftrag_id', auftrag.id).order('von')), q(supabase.from('leihwagen').select('*').eq('aktiv', true).order('kennzeichen')),
      q(supabase.from('leihvertrag').select('*').in('status', ['reserviert', 'ausgegeben']))])
    return { eigene, flotte, belegt }
  }, [auftrag.id])
  const d = state.data
  return <Card title="Leihwagen" actions={d?.flotte.length > 0 && !['abgerechnet', 'storniert'].includes(auftrag.status) && <Btn onClick={() => setNeu({ kunde: auftrag.kunde, auftrag_id: auftrag.id })}>+ Leihwagen</Btn>}>
    <Loading state={state} />
    {d && !d.eigene.length && <p className="muted" style={{ margin: 0 }}>{d.flotte.length ? 'Kein Leihwagen zu diesem Auftrag.' : <>Noch keine Leihwagen angelegt – <a href="#/leihwagen">jetzt anlegen</a>.</>}</p>}
    {d?.eigene.map((v) => <button key={v.id} className="plan-zeile" onClick={() => setOffen(v)}><b>{v.leihwagen?.kennzeichen}</b> {datumZeit(v.ausgabe_am || v.von)} – {datumZeit(v.rueckgabe_am || ende(v))} <StatusBadge v={v} /></button>)}
    {neu && <NeuerVertrag vorgabe={neu} flotte={d.flotte} vertraege={d.belegt} onClose={() => setNeu(null)} onSaved={(v) => { setNeu(null); state.reload(); setOffen(v) }} />}
    {offen && <Vertrag id={offen.id} onClose={() => { setOffen(null); state.reload() }} />}
  </Card>
}
