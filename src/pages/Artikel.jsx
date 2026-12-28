import { zahlLesen, zahlOder } from '../lib/zahl'
import { eanFehler, pruefen, zwischen } from '../lib/gueltig'
import LoeschKnopf from '../LoeschKnopf'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, In, Loading, Modal, Page, Sel, Stat, Table, useAction, useForm, useLoad } from '../ui'
import { clean, datumZeit, eur, num, pick } from '../lib/format'
import { KATEGORIEN, katLabel } from '../lib/daten'
import { ustSaetze } from '../lib/steuer'
import Preisliste from '../Preisliste'
import Etiketten from '../Etiketten'
import { bestandJetzt } from '../bestand'
import { lagerMenge } from '../lib/lager'
import { useRechte } from '../Rechte'
import { useAendern } from '../useAendern'
import { passt } from '../lib/suchtext'

const FELDER = ['artikelnr', 'bezeichnung', 'kategorie', 'einheit', 'hersteller', 'herstellernr', 'ean', 'lieferant_id',
  'ek_netto', 'vk_netto', 'ust_satz', 'austauschteil', 'pfand_netto', 'mindestbestand', 'lagerplatz', 'reifen_dimension', 'reifen_saison', 'reifen_li_si',
  'oel_spezifikation', 'aktiv']
const ZAHLEN = ['ek_netto', 'vk_netto', 'pfand_netto', 'ust_satz', 'mindestbestand']

async function ladeArtikel() {
  const [artikel, bestand] = await Promise.all([
    q(supabase.from('artikel').select('*, lieferant(name)').order('bezeichnung')),
    q(supabase.from('v_lagerbestand').select('id, bestand, lagerwert_ek, nachbestellen')),
  ])
  const map = Object.fromEntries(bestand.map((b) => [b.id, b]))
  return artikel.map((a) => ({ ...a, ...(map[a.id] || {}) }))
}

export default function Artikel() {
  const { firma } = useFirma()
  const [params] = useSearchParams(), nav = useNavigate()
  const [term, setTerm] = useState(params.get('suche') || '')
  const [kat, setKat] = useState('')
  const [nurNach, setNurNach] = useState(false)
  const [nurAktiv, setNurAktiv] = useState(true)
  const [form, setForm] = useState(null)
  const [lager, setLager] = useState(null)
  const state = useLoad(ladeArtikel)
  const [preise, setPreise] = useState(false), [etikett, setEtikett] = useState(false)

  const rows = (state.data || []).filter((a) =>
    (!kat || a.kategorie === kat) && (!nurNach || a.nachbestellen) && (!nurAktiv || a.aktiv) &&
    passt(term, [a.bezeichnung, a.artikelnr, a.herstellernr, a.ean, a.reifen_dimension, a.lagerplatz]))

  const lagerwert = (state.data || []).reduce((s, a) => s + Number(a.lagerwert_ek || 0), 0)
  const nachbestellen = (state.data || []).filter((a) => a.nachbestellen).length
  const aufschlag = Number(firma?.aufschlag_teile_prozent || 0)

  return (
    <Page title="Artikel & Preise" actions={<><Btn onClick={() => nav('/lager')}>Zum Lager</Btn><Btn onClick={() => setEtikett(true)}>Etiketten</Btn><Btn onClick={() => setPreise(true)}>Preisliste importieren</Btn><Btn variant="primary" onClick={() => setForm('neu')}>+ Neuer Artikel</Btn></>}>
      <div className="stats">
        <Stat label="Lagerwert (EK)" value={state.data ? eur(lagerwert) : '–'} sub={state.data?.some((a) => !a.aktiv) ? 'ohne inaktive Artikel' : ''} />
        <Stat label="Artikel" value={state.data ? state.data.filter((a) => a.aktiv).length : '–'} />
        <Stat label="Nachbestellen" value={state.data ? nachbestellen : '–'} color={nachbestellen ? 'warn' : ''} />
      </div>
      <div className="toolbar">
        <input placeholder="Bezeichnung, Nr., EAN, Dimension, Lagerplatz …" value={term} onChange={(e) => setTerm(e.target.value)} />
        <select aria-label="Kategorie" value={kat} onChange={(e) => setKat(e.target.value)} style={{ minWidth: 160 }}>
          <option value="">Alle Kategorien</option>
          {KATEGORIEN.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={nurNach} onChange={(e) => setNurNach(e.target.checked)} /><span>nur nachbestellen</span></label>
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={nurAktiv} onChange={(e) => setNurAktiv(e.target.checked)} /><span>nur aktive</span></label>
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data ? rows : null} empty={state.data?.length ? 'Kein Artikel passt zu dieser Auswahl' : 'Noch keine Artikel. Einzeln anlegen mit „+ Neuer Artikel“, viele auf einmal mit „Preisliste importieren“. Beim Einlesen einer E-Rechnung im Wareneingang kannst du sie auch gleich mit anlegen.'} onRow={(a) => setForm(a)} cols={[
          { key: 'artikelnr', handy: 'l2', label: 'Nr.', render: (a) => <><span className="mono">{a.artikelnr}</span><span className="nur-handy">{a.lagerplatz ? ` · ${a.lagerplatz}` : ''} · {katLabel(a.kategorie)}</span></> },
          { key: 'bezeichnung', handy: 'l1', label: 'Bezeichnung', render: (a) => <>{a.bezeichnung}{!a.aktiv && <> <Badge>inaktiv</Badge></>}</> },
          { key: 'kategorie', handy: 'weg', label: 'Kategorie', render: (a) => katLabel(a.kategorie) },
          { key: 'lagerplatz', handy: 'weg', label: 'Platz' },
          { key: 'ek', handy: 'weg', label: 'EK netto', align: 'r', render: (a) => eur(a.ek_netto) },
          { key: 'vk', handy: 'l3', label: 'VK netto', align: 'r', render: (a) => <><span className="nur-handy">EK {eur(a.ek_netto)} · VK </span>{a.vk_netto != null ? eur(a.vk_netto) : <span className="muted">{eur(a.ek_netto * (1 + aufschlag / 100))}</span>}</> },
          { key: 'bestand', handy: 'r1', label: 'Bestand', align: 'r', render: (a) => a.bestandsgefuehrt
            ? <span style={{ color: a.nachbestellen ? 'var(--rot)' : '', fontWeight: 600 }}>{num(a.bestand)} {a.einheit}</span>
            : <span className="muted">–</span> },
          { key: 'x', handy: 'r23', label: '', align: 'r', render: (a) => a.bestandsgefuehrt && <Btn className="small" onClick={(e) => { e.stopPropagation(); setLager(a) }}>Lager</Btn> },
        ]} />
      </Card>
      <p className="muted">VK in Grau = berechnet aus EK + {num(aufschlag)} % Standardaufschlag.</p>
      {etikett && <Etiketten onClose={() => setEtikett(false)} />}
      {preise && <Preisliste onClose={() => setPreise(false)} onDone={state.reload} />}
      {form && <ArtikelForm artikel={form === 'neu' ? null : form} onClose={() => setForm(null)} onSaved={state.reload} />}
      {lager && <LagerModal artikel={lager} onClose={() => setLager(null)} onSaved={state.reload} />}
    </Page>
  )
}

export function ArtikelForm({ artikel, vorgabe, onClose, onSaved }) {
  const aendern = useAendern(artikel)
  const [f, set] = useForm(artikel || { kategorie: 'teil', einheit: 'Stk', ust_satz: 19, ek_netto: 0, mindestbestand: 0, aktiv: true, ...vorgabe })
  const { firma } = useFirma()
  const lieferanten = useLoad(() => q(supabase.from('lieferant').select('id, name').eq('aktiv', true).order('name')))
  const [run, busy] = useAction()
  const speichern = () => run(async () => {
    if (!f.artikelnr || !f.bezeichnung) throw new Error('Artikelnummer und Bezeichnung sind Pflicht')
    pruefen([['EAN', f.ean, eanFehler, artikel?.ean], ['EK netto', f.ek_netto, zwischen(0, 1000000), artikel?.ek_netto], ['Fester VK', f.vk_netto, zwischen(0, 1000000), artikel?.vk_netto], ['USt-Satz', f.ust_satz, zwischen(0, 30), artikel?.ust_satz], ['Mindestbestand', f.mindestbestand, zwischen(0, 1000000), artikel?.mindestbestand]])
    const d = clean(pick(f, FELDER), ZAHLEN)
    const r = artikel
      ? await aendern('artikel', d)
      : await q(supabase.from('artikel').insert(d).select().single())
    if (!r) return false
    onSaved?.(r)
    onClose()
  }, 'Artikel gespeichert')
  return (
    <Modal title={artikel ? 'Artikel bearbeiten' : 'Neuer Artikel'} onClose={onClose} wide
      footer={<>{artikel && <LoeschKnopf art="artikel" id={artikel.id} name={artikel.bezeichnung} onWeg={() => { onSaved?.(null); onClose() }} />}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
      <div className="form">
        <In f={f} set={set} k="artikelnr" label="Artikelnummer *" autoFocus />
        <In f={f} set={set} k="bezeichnung" label="Bezeichnung *" />
        <Sel f={f} set={set} k="kategorie" label="Kategorie" options={KATEGORIEN} />
        <Sel f={f} set={set} k="einheit" label="Einheit" options={['Stk', 'L', 'Std', 'Satz', 'Paar', 'kg', 'm', 'pausch.']} />
        <In f={f} set={set} k="ek_netto" label="EK netto (€)" inputMode="decimal" />
        <In f={f} set={set} k="vk_netto" label="Fester VK netto (€)" inputMode="decimal" hint={zahlOder(f.vk_netto) != null && zahlOder(f.vk_netto) < zahlOder(f.ek_netto, 0) ? '⚠ Der VK liegt unter dem EK' : 'Leer = EK + Aufschlag'} />
        <Sel f={f} set={set} k="ust_satz" label="USt" options={ustSaetze(firma).map((s) => ({ value: s, label: `${num(s)} %` }))} />
        <In f={f} set={set} k="hersteller" label="Hersteller" />
        <In f={f} set={set} k="herstellernr" label="Hersteller-Nr." />
        <In f={f} set={set} k="ean" label="EAN" pruefe={eanFehler} />
        <Sel f={f} set={set} k="lieferant_id" label="Lieferant" leer="—" options={(lieferanten.data || []).map((l) => ({ value: l.id, label: l.name }))} />
        <In f={f} set={set} k="lagerplatz" label="Lagerplatz" />
        <In f={f} set={set} k="mindestbestand" label="Mindestbestand" inputMode="decimal" />
        {f.kategorie === 'reifen' && <>
          <In f={f} set={set} k="reifen_dimension" label="Dimension" placeholder="225/45 R17" />
          <Sel f={f} set={set} k="reifen_saison" label="Saison" leer="—" options={['Sommer', 'Winter', 'Ganzjahr']} />
          <In f={f} set={set} k="reifen_li_si" label="LI/SI" placeholder="94W" />
        </>}
        {f.kategorie === 'oel' && <In f={f} set={set} k="oel_spezifikation" label="Spezifikation" placeholder="5W-30 LL-04" />}
        <In f={f} set={set} k="austauschteil" type="checkbox" label="Austauschteil (Altteilsteuer auf 10 % und Rückgabe automatisch)" />
        {f.austauschteil && <In f={f} set={set} k="pfand_netto" label="Altteilpfand netto je Stück (€)" inputMode="decimal" hint="Leer = beim ersten Mal unter Rückgabe eintragen" />}
        <In f={f} set={set} k="aktiv" type="checkbox" label="Aktiv" />
      </div>
    </Modal>
  )
}

export const ART_LABEL = { wareneingang: 'Wareneingang', verkauf: 'Verkauf', storno: 'Storno', inventur: 'Inventur', korrektur: 'Korrektur', eigenverbrauch: 'Eigenverbrauch', retoure_lieferant: 'Retoure Lieferant' }

export function LagerModal({ artikel, onClose, onSaved }) {
  const darf = useRechte(), stand = useLoad(() => bestandJetzt(artikel.id), [artikel.id])
  const state = useLoad(() => q(supabase.from('lagerbewegung').select('*, rechnung(rechnungsnr), wareneingang(nummer)')
    .eq('artikel_id', artikel.id).order('id', { ascending: false }).limit(100)))
  const [ist, setIst] = useState('')
  const [art, setArt] = useState('inventur')
  const [bemerkung, setBemerkung] = useState('')
  const [run, busy] = useAction()
  const bestand = stand.data ?? Number(artikel.bestand || 0)
  const buchen = () => run(async () => {
    // Bestand frisch lesen: Seit dem Öffnen kann etwas verbaut worden sein, sonst wäre die Differenz falsch
    const menge = lagerMenge(art, zahlLesen(ist), art === 'inventur' ? await bestandJetzt(artikel.id) : 0)
    await q(supabase.from('lagerbewegung').insert({ artikel_id: artikel.id, menge, art, ek_netto: artikel.ek_netto, bemerkung: bemerkung || null }))
    onSaved()
    onClose()
  }, 'Lagerbewegung gebucht')
  return (
    <Modal title={`Lager: ${artikel.bezeichnung}`} onClose={onClose} wide>
      <div className="stats">
        <Stat label="Bestand" value={`${num(bestand)} ${artikel.einheit}`} />
        <Stat label="Lagerwert EK" value={eur(bestand * Number(artikel.ek_netto || 0))} />
        <Stat label="Mindestbestand" value={num(artikel.mindestbestand)} />
      </div>
      {darf('lager') && <Card title="Bestand anpassen">
        <div className="form">
          <Field label="Art">
            <select value={art} onChange={(e) => setArt(e.target.value)}>
              <option value="inventur">Inventur (gezählter Ist-Bestand)</option>
              <option value="korrektur">Korrektur (+/− Menge)</option>
              <option value="eigenverbrauch">Eigenverbrauch (Abgang)</option>
              <option value="retoure_lieferant">Retoure an Lieferant (Abgang)</option>
            </select>
          </Field>
          <Field label={art === 'inventur' ? 'Gezählter Bestand' : 'Menge'}><input value={ist} onChange={(e) => setIst(e.target.value)} inputMode="decimal" /></Field>
          <Field label="Bemerkung"><input value={bemerkung} onChange={(e) => setBemerkung(e.target.value)} /></Field>
          <Field label=" "><Btn variant="primary" aria-label="Buchen" onClick={buchen} disabled={busy}>Buchen</Btn></Field>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>Lagerbewegungen sind unveränderbar. Fehler werden durch eine Gegenbuchung korrigiert.</p>
      </Card>}
      <Loading state={state} />
      <Table rows={state.data} cols={[
        { key: 'erstellt_am', label: 'Zeit', render: (b) => datumZeit(b.erstellt_am) },
        { key: 'art', label: 'Art', render: (b) => ART_LABEL[b.art] },
        { key: 'menge', label: 'Menge', align: 'r', render: (b) => <b style={{ color: b.menge > 0 ? 'var(--gruen)' : 'var(--rot)' }}>{b.menge > 0 ? '+' : ''}{num(b.menge)}</b> },
        { key: 'beleg', label: 'Beleg', render: (b) => b.rechnung?.rechnungsnr || b.wareneingang?.nummer || b.bemerkung },
        { key: 'erstellt_von', label: 'Benutzer' },
      ]} />
    </Modal>
  )
}
