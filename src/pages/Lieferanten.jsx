import LoeschKnopf from '../LoeschKnopf'
import { bicFehler, emailFehler, ibanFehler, plzFehler, pruefen, telefonFehler, ustIdFehler, zwischen } from '../lib/gueltig'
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
    if (!f.name?.trim()) throw new Error('Name fehlt')
    pruefen([['PLZ', f.plz, plzFehler, lieferant?.plz], ['Telefon', f.telefon, telefonFehler, lieferant?.telefon], ['E-Mail', f.email, emailFehler, lieferant?.email], ['IBAN', f.iban, ibanFehler, lieferant?.iban], ['BIC', f.bic, bicFehler, lieferant?.bic], ['USt-IdNr.', f.ust_id, ustIdFehler, lieferant?.ust_id],
      ['Skonto', f.skonto_prozent, zwischen(0, 50), lieferant?.skonto_prozent], ['Skonto innerhalb', f.skonto_tage, zwischen(0, 365), lieferant?.skonto_tage], ['Zahlungsziel', f.zahlungsziel_tage, zwischen(0, 365), lieferant?.zahlungsziel_tage]])
    if (f.shop_url && !/^https:\/\/\S+$/i.test(f.shop_url.trim())) throw new Error('Die Shop-Adresse muss mit https:// beginnen')
    const d = clean(pick(f, FELDER), ['skonto_prozent', 'skonto_tage', 'zahlungsziel_tage'])
    for (const k of ['iban', 'bic']) {
      const v = String(f[k] || '').replace(/\s/g, '').toUpperCase() || null
      if (v || lieferant?.[k]) d[k] = v   // leer nicht mitschicken: Vor Migration 114 fehlt die Spalte
    }
    const r = lieferant
      ? await aendern('lieferant', d)
      : await q(supabase.from('lieferant').insert(d).select().single())
    if (!r) return false
    onSaved?.(r)
    onClose()
  }, 'Lieferant gespeichert')
  return (
    <Modal title={lieferant ? 'Lieferant bearbeiten' : 'Neuer Lieferant'} onClose={onClose}
      footer={<>{lieferant && <LoeschKnopf art="lieferant" id={lieferant.id} name={lieferant.name} onWeg={() => { onSaved?.(null); onClose() }} />}<Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
      <div className="form">
        <In f={f} set={set} k="name" label="Name *" autoFocus />
        <In f={f} set={set} k="kundennr_bei_lieferant" label="Unsere Kundennr." />
        <In f={f} set={set} k="strasse" label="Straße" />
        <In f={f} set={set} k="plz" label="PLZ" pruefe={plzFehler} />
        <In f={f} set={set} k="ort" label="Ort" />
        <In f={f} set={set} k="telefon" label="Telefon" pruefe={telefonFehler} />
        <In f={f} set={set} k="email" label="E-Mail" pruefe={emailFehler} />
        <In f={f} set={set} k="shop_url" label="Shop-Adresse" type="url" hint="https://… – öffnet sich aus dem Auftrag" />
        <In f={f} set={set} k="ust_id" label="USt-IdNr." pruefe={ustIdFehler} />
        <In f={f} set={set} k="iban" label="IBAN" pruefe={ibanFehler} hint="Für Überweisungen an diesen Lieferanten" />
        <In f={f} set={set} k="bic" label="BIC" pruefe={bicFehler} />
        <In f={f} set={set} k="steuernummer" label="Steuernummer" />
        <In f={f} set={set} k="skonto_prozent" label="Skonto (%)" pruefe={zwischen(0, 50)} inputMode="decimal" hint="z. B. 2" />
        <In f={f} set={set} k="skonto_tage" label="Skonto innerhalb (Tage)" pruefe={zwischen(0, 365)} inputMode="numeric" hint="z. B. 10" />
        <In f={f} set={set} k="zahlungsziel_tage" label="Zahlungsziel (Tage)" pruefe={zwischen(0, 365)} inputMode="numeric" hint="z. B. 30" />
        <In f={f} set={set} k="aktiv" type="checkbox" label="Aktiv" />
        <Txt f={f} set={set} k="notiz" label="Notiz" />
      </div>
    </Modal>
  )
}
