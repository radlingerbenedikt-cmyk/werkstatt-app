import KundeWahl from '../KundeWahl'
import { useNeu } from '../useNeu'
import { dotFehler, pruefen, zwischen } from '../lib/gueltig'
import { PROFIL_ROT } from '../lib/durchsicht'
import { ReifenEtiketten } from '../Etiketten'
import { zahlOder } from '../lib/zahl'
import { useState } from 'react'
import { supabase, q } from '../supabase'
import { Badge, Btn, Card, Field, In, Loading, Modal, Page, Sel, Stat, Table, Txt, useAction, useDialog, useForm, useLoad } from '../ui'
import { clean, datum, eur, isoDatum, num, pick } from '../lib/format'
import { fahrzeugText } from '../lib/daten'
import ReifenAngebote from '../ReifenAngebote'
import { useAendern } from '../useAendern'
import { passt } from '../lib/suchtext'

const FELDER = ['kunde_id', 'fahrzeug_id', 'lagerplatz', 'saison', 'hersteller', 'profil', 'dimension', 'li_si', 'dot',
  'profil_vl', 'profil_vr', 'profil_hl', 'profil_hr', 'mit_felge', 'felgen_info', 'runflat', 'rdks', 'zustand_notiz',
  'eingelagert_am', 'preis_saison_netto']
const ZAHLEN = ['profil_vl', 'profil_vr', 'profil_hl', 'profil_hr', 'preis_saison_netto']

const PROFIL = zwischen(0, 20)

const minProfil = (e) => Math.min(...[e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr].filter((x) => x != null).map(Number))

export default function Reifenhotel() {
  const [nurEingelagert, setNur] = useState(true)
  const [term, setTerm] = useState('')
  const [form, setForm] = useState(null)
  const state = useLoad(async () => {
    let s = supabase.from('reifeneinlagerung').select('*, kunde(anzeigename, kundennr, telefon, mobil), fahrzeug(kennzeichen, marke, modell)')
      .order('lagerplatz')
    if (nurEingelagert) s = s.eq('status', 'eingelagert')
    return q(s)
  }, [nurEingelagert])

  const t = term.trim()
  const rows = (state.data || []).filter((e) => passt(t, [e.einlagerungsnr, e.lagerplatz, e.kunde?.anzeigename, e.kunde?.telefon, e.kunde?.mobil, e.fahrzeug?.kennzeichen, e.dimension]))
  const eingelagert = (state.data || []).filter((e) => e.status === 'eingelagert')
  const abgefahren = eingelagert.filter((e) => minProfil(e) < (e.saison === 'winter' ? 4 : 3)).length

  return (
    <Page title="Reifenhotel" actions={<Btn variant="primary" onClick={() => setForm('neu')}>+ Einlagern</Btn>}>
      <div className="stats">
        <Stat label="Eingelagerte Sätze" value={state.data ? eingelagert.length : '–'} />
        <Stat label="davon Sommer / Winter" value={state.data ? `${eingelagert.filter((e) => e.saison === 'sommer').length} / ${eingelagert.filter((e) => e.saison === 'winter').length}` : '–'} />
        <Stat label="Profil knapp (Verkaufschance)" value={state.data ? abgefahren : '–'} sub="< 3 mm Sommer / < 4 mm Winter" color={abgefahren ? 'warn' : ''} />
      </div>
      <ReifenAngebote stand={state.data} />
      <div className="toolbar">
        <input placeholder="Lagerplatz, Kunde, Kennzeichen, Dimension …" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus />
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={nurEingelagert} onChange={(e) => setNur(e.target.checked)} /><span>nur eingelagerte</span></label>
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data ? rows : null} empty={t ? 'Kein Satz passt zur Suche' : nurEingelagert ? 'Gerade sind keine Reifen eingelagert. Den nächsten Satz nimmst du oben mit „+ Einlagern“ auf.' : 'Noch keine Reifen eingelagert. Den ersten Satz nimmst du oben mit „+ Einlagern“ auf.'} onRow={setForm} cols={[
          { key: 'lagerplatz', handy: 'l1', label: 'Platz', render: (e) => <b>{e.lagerplatz}</b> },
          { key: 'einlagerungsnr', handy: 'weg', label: 'Nr.', render: (e) => <span className="mono">{e.einlagerungsnr}</span> },
          { key: 'kunde', handy: 'l2', label: 'Kunde', render: (e) => e.kunde?.anzeigename },
          { key: 'fz', handy: 'r2', label: 'Fahrzeug', render: (e) => e.fahrzeug?.kennzeichen },
          { key: 'saison', handy: 'r1', label: 'Saison', render: (e) => e.saison && <Badge color={e.saison === 'winter' ? 'blau' : e.saison === 'sommer' ? 'orange' : 'grau'}>{e.saison}</Badge> },
          { key: 'reifen', handy: 'l3', label: 'Reifen', render: (e) => [e.dimension, e.hersteller, e.profil].filter(Boolean).join(' · ') },
          { key: 'profil', handy: 'r3', label: 'Profil min.', align: 'r', render: (e) => { const m = minProfil(e); return Number.isFinite(m) ? <span style={{ color: m < PROFIL_ROT ? 'var(--rot)' : m < (e.saison === 'winter' ? 4 : 3) ? 'var(--warn-text)' : '' }}>{num(m)} mm</span> : '–' } },
          { key: 'felge', handy: 'weg', label: 'Felge', render: (e) => e.mit_felge ? '✔' : '' },
          { key: 'seit', handy: 'l4', label: 'Seit', render: (e) => e.status === 'eingelagert' ? <><span className="nur-handy">seit </span>{datum(e.eingelagert_am)}</> : <Badge>ausgelagert {datum(e.ausgelagert_am)}</Badge> },
        ]} />
      </Card>
      {form && <EinlagerungForm eintrag={form === 'neu' ? null : form} onClose={() => setForm(null)} onSaved={state.reload} />}
    </Page>
  )
}

function EinlagerungForm({ eintrag, onClose, onSaved }) {
  const aendern = useAendern(eintrag), anlegen = useNeu('reifeneinlagerung')
  const [f, set, setF] = useForm(eintrag || { eingelagert_am: isoDatum(), saison: 'sommer', mit_felge: false, runflat: false, rdks: false })
  const [kunde, setKunde] = useState(eintrag?.kunde ? { ...eintrag.kunde, id: eintrag.kunde_id } : null)
  const [etikett, setEtikett] = useState(null)
  const [run, busy] = useAction()
  const dialog = useDialog()
  const fahrzeuge = useLoad(() => kunde ? q(supabase.from('fahrzeug').select('*').eq('kunde_id', kunde.id)) : Promise.resolve([]), [kunde?.id])
  const ausgelagert = eintrag?.status === 'ausgelagert'

  const speichern = () => run(async () => {
    if (!kunde) throw new Error('Kunde wählen')
    if (!f.lagerplatz?.trim()) throw new Error('Lagerplatz angeben')
    pruefen([...['vl', 'vr', 'hl', 'hr'].map((x) => [`Profil ${x.toUpperCase()}`, f[`profil_${x}`], PROFIL, eintrag?.[`profil_${x}`]]), ['Preis', f.preis_saison_netto, zwischen(0, 10000), eintrag?.preis_saison_netto], ['DOT', f.dot, dotFehler, eintrag?.dot]])
    const d = clean(pick({ ...f, kunde_id: kunde.id }, FELDER), ZAHLEN)
    if (eintrag) { if (!(await aendern('reifeneinlagerung', d))) return false }
    else await anlegen(d)
    onSaved()
    onClose()
  }, 'Gespeichert')

  const auslagern = async () => {
    if (!(await dialog.confirm(`Reifen von Platz ${eintrag.lagerplatz} auslagern? Der Platz wird frei.`, { ok: 'Auslagern' }))) return false
    run(async () => {
      await q(supabase.from('reifeneinlagerung').update({ status: 'ausgelagert', ausgelagert_am: isoDatum() }).eq('id', eintrag.id))
      onSaved()
      onClose()
    }, 'Ausgelagert – Platz frei')
  }

  return (
    <Modal title={eintrag ? `Einlagerung ${eintrag.einlagerungsnr}` : 'Reifen einlagern'} onClose={onClose} wide
      footer={<>
        {eintrag && !ausgelagert && <Btn variant="danger" onClick={auslagern} disabled={busy} style={{ marginRight: 'auto' }}>Auslagern</Btn>}
        {eintrag && !ausgelagert && <Btn onClick={() => setEtikett(true)}>Etiketten</Btn>}
        <Btn onClick={onClose}>Abbrechen</Btn>
        {!ausgelagert && <Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}
      </>}>
      <div className="form">
        <KundeWahl value={kunde} onSelect={(k, auto) => { if (auto || k.id !== kunde?.id) setF((x) => ({ ...x, fahrzeug_id: auto?.id || '' })); setKunde(k) }} autoFocus={!eintrag} />
        <Field label="Fahrzeug">
          <select value={f.fahrzeug_id || ''} onChange={set('fahrzeug_id')} disabled={!kunde}>
            <option value="">—</option>
            {(fahrzeuge.data || []).filter((x) => x.aktiv || x.id === f.fahrzeug_id).map((x) => <option key={x.id} value={x.id}>{fahrzeugText(x)}</option>)}
          </select>
        </Field>
        <In f={f} set={set} k="lagerplatz" label="Lagerplatz *" placeholder="z. B. R2-03" />
        <Sel f={f} set={set} k="saison" label="Saison" options={[{ value: 'sommer', label: 'Sommer' }, { value: 'winter', label: 'Winter' }, { value: 'ganzjahr', label: 'Ganzjahr' }]} />
        <In f={f} set={set} k="dimension" label="Dimension" placeholder="225/45 R17" />
        <In f={f} set={set} k="li_si" label="LI/SI" placeholder="94W" />
        <In f={f} set={set} k="hersteller" label="Hersteller" />
        <In f={f} set={set} k="profil" label="Profil/Modell" />
        <In f={f} set={set} k="dot" label="DOT" placeholder="2423" pruefe={dotFehler} />
        <In f={f} set={set} k="profil_vl" label="Profil VL (mm)" inputMode="decimal" pruefe={PROFIL} />
        <In f={f} set={set} k="profil_vr" label="Profil VR (mm)" inputMode="decimal" pruefe={PROFIL} />
        <In f={f} set={set} k="profil_hl" label="Profil HL (mm)" inputMode="decimal" pruefe={PROFIL} />
        <In f={f} set={set} k="profil_hr" label="Profil HR (mm)" inputMode="decimal" pruefe={PROFIL} />
        <In f={f} set={set} k="mit_felge" type="checkbox" label="Mit Felge" />
        <In f={f} set={set} k="rdks" type="checkbox" label="RDKS-Sensoren" />
        <In f={f} set={set} k="runflat" type="checkbox" label="Runflat" />
        {f.mit_felge && <In f={f} set={set} k="felgen_info" label="Felge" placeholder="Alu 8x17 ET40" />}
        <In f={f} set={set} k="eingelagert_am" label="Eingelagert am" type="date" />
        <In f={f} set={set} k="preis_saison_netto" label="Preis/Saison netto (€)" inputMode="decimal" hint={zahlOder(f.preis_saison_netto) ? eur(zahlOder(f.preis_saison_netto) * 1.19) + ' brutto' : ''} />
        <Txt f={f} set={set} k="zustand_notiz" label="Zustand / Schäden" rows={2} />
      </div>
      {etikett && <ReifenEtiketten eintrag={eintrag} onClose={() => setEtikett(false)} />}
    </Modal>
  )
}
