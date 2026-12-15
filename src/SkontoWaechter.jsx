import { useNavigate } from 'react-router-dom'
import { supabase, q } from './supabase'
import { Badge, Card, Table, useLoad } from './ui'
import { datum, eur } from './lib/format'

/** Lieferantenrechnungen, bei denen du mit pünktlicher Zahlung Skonto ziehen kannst */
export function useSkonto() {
  return useLoad(() => q(supabase.from('v_skonto').select('*').gte('tage_rest', -14).order('skonto_bis')), [])
}

export default function SkontoWaechter({ state: aussen, kompakt }) {
  const nav = useNavigate()
  const eigen = useSkonto()
  const state = aussen || eigen
  const liste = state.data || []
  const moeglich = liste.filter((s) => s.tage_rest >= 0)
  if (kompakt && !liste.length) return null
  return (
    <Card title={`Skonto-Wächter${moeglich.length ? ` – ${eur(moeglich.reduce((s, x) => s + Number(x.skonto_betrag), 0))} sparen` : ''}`}>
      <Table rows={state.data ? liste.slice(0, kompakt ? 6 : 100) : null} empty="Keine Lieferantenrechnung mit offenem Skonto" onRow={(s) => nav(`/wareneingang/${s.id}`)} cols={[
        { key: 'bis', label: 'Skonto bis', render: (s) => s.tage_rest < 0
          ? <Badge>verpasst</Badge>
          : <Badge color={s.tage_rest <= 2 ? 'rot' : s.tage_rest <= 5 ? 'gelb' : 'gruen'}>{s.tage_rest === 0 ? 'heute!' : s.tage_rest === 1 ? 'morgen' : `${datum(s.skonto_bis)} (${s.tage_rest} T.)`}</Badge> },
        { key: 'lieferant', label: 'Lieferant', render: (s) => <>{s.lieferant}<div className="muted" style={{ fontSize: '.8rem' }}>{s.rechnung_lieferant_nr || s.nummer}</div></> },
        { key: 'brutto', label: 'Rechnung', align: 'r', render: (s) => eur(s.beleg_brutto) },
        { key: 'skonto', label: 'Skonto', align: 'r', render: (s) => <span style={{ color: s.tage_rest >= 0 ? 'var(--gruen)' : '' }}>{eur(s.skonto_betrag)} ({String(Number(s.skonto_prozent)).replace('.', ',')} %)</span> },
        { key: 'zahl', label: 'Überweisen', align: 'r', render: (s) => <b>{eur(s.zahlbetrag)}</b> },
      ]} />
    </Card>
  )
}
