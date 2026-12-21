import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Btn, Card, Loading, Page, Stat, Table, useAction, useDialog, useLoad } from '../ui'
import { eur, isoDatum, monatsName, num } from '../lib/format'
import { katLabel } from '../lib/daten'
import Positionen from '../Positionen'
import KooperationVorschau from './KooperationVorschau'
import StandortPlan from './StandortPlan'

const monatsText = (m) => `Lieferungen ${m.slice(5, 7)}/${m.slice(0, 4)}`

export default function Kooperation() {
  const nav = useNavigate()
  const { firma } = useFirma()
  const heute = isoDatum()
  const [monat, setMonat] = useState(heute.slice(0, 7))
  const [partnerId, setPartnerId] = useState('')
  const [run, busy] = useAction()
  const dialog = useDialog()

  const partner = useLoad(async () => {
    const p = await q(supabase.from('kunde').select('*').eq('ist_kooperationspartner', true).eq('aktiv', true).order('anzeigename'))
    if (p.length && !partnerId) setPartnerId(p[0].id)
    return p
  })

  const state = useLoad(async () => {
    if (!partnerId) return null
    const [auftraege, abgerechnet, verlauf] = await Promise.all([
      q(supabase.from('auftrag').select('*').eq('kunde_id', partnerId).eq('kundenwunsch', monatsText(monat)).in('status', ['angenommen', 'in_arbeit', 'fertig'])),
      q(supabase.from('v_kooperation_monat').select('*').eq('monat', `${monat}-01`)),
      q(supabase.from('v_kooperation_monat').select('*').order('monat', { ascending: false }).limit(60)),
    ])
    const sammel = auftraege[0] || null
    const pos = sammel ? await q(supabase.from('auftragsposition').select('*, artikel(kategorie)').eq('auftrag_id', sammel.id).order('pos')) : []
    return { sammel, pos, abgerechnet, verlauf }
  }, [partnerId, monat])

  if (partner.data && !partner.data.length) {
    return (
      <Page title="Kooperation">
        <div className="hinweis">Noch kein Kooperationspartner angelegt. Lege den Partner unter <a href="#/kunden">Kunden</a> an und setze den Haken „Kooperationspartner“.</div>
      </Page>
    )
  }

  const p = (partner.data || []).find((x) => x.id === partnerId)
  const d = state.data

  const laufendUmsatz = (d?.pos || []).reduce((s, x) => s + x.menge * x.einzelpreis_netto * (1 - (x.rabatt_prozent || 0) / 100), 0)
  const laufendEinsatz = (d?.pos || []).reduce((s, x) => s + x.menge * (x.ek_netto || 0), 0)
  const abgerechnetVerdienst = (d?.abgerechnet || []).reduce((s, x) => s + Number(x.verdienst), 0)

  // Verlauf je Monat summieren
  const proMonat = {}
  for (const v of d?.verlauf || []) {
    proMonat[v.monat] ??= { monat: v.monat, umsatz: 0, verdienst: 0 }
    proMonat[v.monat].umsatz += Number(v.umsatz_netto)
    proMonat[v.monat].verdienst += Number(v.verdienst)
  }

  const sammelAnlegen = () => run(async () => {
    await q(supabase.from('auftrag').insert({ kunde_id: partnerId, kundenwunsch: monatsText(monat), status: 'in_arbeit' }))
    state.reload()
  })

  const abrechnen = async () => {
    if (!d.pos.length) return
    if (!await dialog.confirm(`Alle ${d.pos.length} Positionen (${eur(laufendUmsatz)} netto) für ${monatsName(monat + '-01')} an ${p.anzeigename} abrechnen?\nEs wird ein Rechnungsentwurf erstellt.`, { ok: 'Abrechnen' })) return false
    run(async () => {
      const [y, m] = monat.split('-').map(Number)
      const letzter = isoDatum(new Date(y, m, 0))
      await q(supabase.from('auftrag').update({ status: 'fertig', fertig_am: new Date().toISOString() }).eq('id', d.sammel.id))
      const rid = await rpc('rechnung_aus_auftrag', { p_auftrag: d.sammel.id })
      await q(supabase.from('rechnung').update({
        leistungsdatum: `${monat}-01`,
        leistungszeitraum_bis: letzter < heute ? letzter : heute,
        kopftext: `Sammelrechnung ${monatsName(monat + '-01')}: Lieferungen und Leistungen gemäß Kooperationsvereinbarung.`,
      }).eq('id', rid))
      nav(`/rechnungen/${rid}`)
    }, 'Rechnungsentwurf erstellt – bitte prüfen und festschreiben')
  }

  return (
    <Page title="Kooperation" sub={`Verkäufe an den Partner zu EK + ${num(p?.aufschlag_prozent ?? firma.aufschlag_kooperation_prozent)} %`}
      actions={<>
        <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)} style={{ width: 'auto' }}>
          {(partner.data || []).map((x) => <option key={x.id} value={x.id}>{x.anzeigename}</option>)}
        </select>
        <input type="month" value={monat} onChange={(e) => setMonat(e.target.value)} style={{ width: 'auto' }} />
      </>}>
      <Loading state={state} />
      {d && <>
        <div className="stats">
          <Stat label={`Verdienst ${monatsName(monat + '-01')} – abgerechnet`} value={eur(abgerechnetVerdienst)} color="gut" />
          <Stat label="Verdienst – noch nicht abgerechnet" value={eur(laufendUmsatz - laufendEinsatz)} sub={`${eur(laufendUmsatz)} Umsatz offen`} />
          <Stat label="Verdienst gesamt im Monat" value={eur(abgerechnetVerdienst + laufendUmsatz - laufendEinsatz)} />
        </div>

        {!d.sammel ? (
          <Card title={`Lieferungen ${monatsName(monat + '-01')}`}>
            <p className="muted" style={{ marginTop: 0 }}>Alles, was der Partner im Monat bekommt (Öl, Reifen, Teile, deine Mitarbeit), wird auf einem Sammelauftrag gesammelt und am Monatsende in einer Rechnung abgerechnet.</p>
            <Btn variant="primary" onClick={sammelAnlegen} disabled={busy}>Sammelauftrag für {monatsName(monat + '-01')} starten</Btn>
          </Card>
        ) : (
          <>
            <Positionen titel={`Lieferungen an ${p.anzeigename} – ${monatsName(monat + '-01')} (noch nicht abgerechnet)`}
              table="auftragsposition" fk="auftrag_id" parentId={d.sammel.id} kundeId={partnerId} rows={d.pos} onChange={state.reload} />
            <div className="actions" style={{ justifyContent: 'flex-end', marginBottom: 16 }}>
              <Btn onClick={() => nav(`/auftraege/${d.sammel.id}`)}>Als Auftrag öffnen</Btn>
              <Btn variant="primary" onClick={abrechnen} disabled={busy || !d.pos.length}>Monat abrechnen</Btn>
            </div>
          </>
        )}

        <div className="grid2">
          <Card title={`Abgerechnet ${monatsName(monat + '-01')} nach Kategorie`}>
            <Table rows={d.abgerechnet} empty="Noch nichts abgerechnet" cols={[
              { key: 'kategorie', label: 'Kategorie', render: (x) => katLabel(x.kategorie) },
              { key: 'umsatz_netto', label: 'Umsatz', align: 'r', render: (x) => eur(x.umsatz_netto) },
              { key: 'wareneinsatz', label: 'Einsatz', align: 'r', render: (x) => eur(x.wareneinsatz) },
              { key: 'verdienst', label: 'Verdienst', align: 'r', render: (x) => <b>{eur(x.verdienst)}</b> },
            ]} />
          </Card>
          <Card title="Verlauf (alle Partner)">
            <Table rows={Object.values(proMonat)} empty="Noch keine Abrechnungen" cols={[
              { key: 'monat', label: 'Monat', render: (x) => monatsName(x.monat) },
              { key: 'umsatz', label: 'Umsatz', align: 'r', render: (x) => eur(x.umsatz) },
              { key: 'verdienst', label: 'Verdienst', align: 'r', render: (x) => <b>{eur(x.verdienst)}</b> },
            ]} />
          </Card>
        </div>
        <p className="muted">Hinweis: Der Lagerbestand wird erst beim Festschreiben der Monatsrechnung abgebucht. Bis dahin siehst du die Mengen hier als „noch nicht abgerechnet“.</p>
      </>}
      <details className="karte-aufklapp">
        <summary>Gegenrechnung durchspielen (Pauschale, Leistungen hin und her)</summary>
        <div className="karte-aufklapp-inhalt"><KooperationVorschau /></div>
      </details>
      <details className="karte-aufklapp">
        <summary>Standort & Betriebskosten mit dem Partnerbetrieb planen</summary>
        <div className="karte-aufklapp-inhalt"><StandortPlan /></div>
      </details>
    </Page>
  )
}
