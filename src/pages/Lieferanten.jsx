import SupplierPro from './SupplierPro'
import { useState } from 'react'
import { supabase, q } from '../supabase'
import { Badge, Btn, Card, In, Loading, Modal, Page, Table, Txt, useAction, useForm, useLoad } from '../ui'
import { clean, pick } from '../lib/format'
import { useAendern } from '../useAendern'

const FELDER = ['name', 'kundennr_bei_lieferant', 'strasse', 'plz', 'ort', 'telefon', 'email', 'ust_id', 'steuernummer', 'notiz', 'aktiv', 'skonto_prozent', 'skonto_tage', 'zahlungsziel_tage', 'shop_url']

export default function Lieferanten() {
  const [form, setForm] = useState(null)
  const state = useLoad(() => q(supabase.from('lieferant').select('*').order('name')))
  return (
    <Page title="Lieferanten" actions={<Btn variant="primary" onClick={() => setForm('neu')}>+ Neuer Lieferant</Btn>}>
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty="Noch keine Lieferanten. Leg sie oben mit „+ Neuer Lieferant“ an, dann stehen sie bei Artikeln, Bestellungen und im Wareneingang zur Auswahl." onRow={setForm} cols={[
          { key: 'name', label: 'Name', render: (l) => <>{l.name} {!l.aktiv && <Badge>inaktiv</Badge>}</> },
          { key: 'kundennr_bei_lieferant', label: 'Unsere Kd.-Nr.' },
          { key: 'ort', label: 'Ort' },
          { key: 'telefon', label: 'Telefon' },
          { key: 'email', label: 'E-Mail' },
        ]} />
      </Card>
      <Card><SupplierPro/></Card>
      {form && <LieferantForm lieferant={form === 'neu' ? null : form} onClose={() => setForm(null)} onSaved={state.reload} />}
    </Page>
  )
}

export function LieferantForm({ lieferant, onClose, onSaved }) {
  const aendern = useAendern(lieferant)
  const [f, set] = useForm(lieferant || { aktiv: true })
  const [run, busy] = useAction()
  const speichern = () => run(async () => {
    if (!f.name) throw new Error('Name fehlt')
    if (f.shop_url && !/^https:\/\/\S+$/i.test(f.shop_url.trim())) throw new Error('Die Shop-Adresse muss mit https:// beginnen')
    const d = clean(pick(f, FELDER), ['skonto_prozent', 'skonto_tage', 'zahlungsziel_tage'])
    const r = lieferant
      ? await aendern('lieferant', d)
      : await q(supabase.from('lieferant').insert(d).select().single())
    if (!r) return false
    onSaved?.(r)
    onClose()
  }, 'Lieferant gespeichert')
  return (
    <Modal title={lieferant ? 'Lieferant bearbeiten' : 'Neuer Lieferant'} onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
      <div className="form">
        <In f={f} set={set} k="name" label="Name *" autoFocus />
        <In f={f} set={set} k="kundennr_bei_lieferant" label="Unsere Kundennr." />
        <In f={f} set={set} k="strasse" label="Straße" />
        <In f={f} set={set} k="plz" label="PLZ" />
        <In f={f} set={set} k="ort" label="Ort" />
        <In f={f} set={set} k="telefon" label="Telefon" />
        <In f={f} set={set} k="email" label="E-Mail" />
        <In f={f} set={set} k="shop_url" label="Shop-Adresse" type="url" hint="https://… – öffnet sich aus dem Auftrag" />
        <In f={f} set={set} k="ust_id" label="USt-IdNr." />
        <In f={f} set={set} k="steuernummer" label="Steuernummer" />
        <In f={f} set={set} k="skonto_prozent" label="Skonto (%)" inputMode="decimal" hint="z. B. 2" />
        <In f={f} set={set} k="skonto_tage" label="Skonto innerhalb (Tage)" inputMode="numeric" hint="z. B. 10" />
        <In f={f} set={set} k="zahlungsziel_tage" label="Zahlungsziel (Tage)" inputMode="numeric" hint="z. B. 30" />
        <In f={f} set={set} k="aktiv" type="checkbox" label="Aktiv" />
        <Txt f={f} set={set} k="notiz" label="Notiz" />
      </div>
    </Modal>
  )
}
