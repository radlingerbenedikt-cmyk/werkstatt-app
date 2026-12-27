import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Loading, Modal, useAction, useLoad } from './ui'
import { bruttoAus } from './lib/durchsicht'
import { eur } from './lib/format'
import { preisOffen } from './lib/speisekarte'
import Auswahl, { useAuswahl } from './Auswahl'
import { passt } from './lib/suchtext'
import { useFavoriten } from './useFavoriten'

/** Auswahl eines Pakets → in den Auftrag übernehmen */
export function PaketWahl({ auftragId, onClose, onDone }) {
  const [run, busy] = useAction(), [suche, setSuche] = useState(''), a = useAuswahl(), fav = useFavoriten(), [stern, setStern] = useState(false)
  const state = useLoad(() => q(supabase.from('paket').select('*').eq('aktiv', true).order('sort').order('name')), [])
  const nehmen = () => run(async () => {
    try { await a.los(async (p) => { await rpc('paket_einfuegen', { p_auftrag: auftragId, p_paket: p.id }); return true }) } finally { onDone() }
    onClose()
  }, (a.wahl.length === 1 ? `${a.wahl[0].name} übernommen` : `${a.wahl.length} Pakete übernommen`) + (a.wahl.some(preisOffen) ? '. Achtung: Bei „Preis offen“ steht noch 0 €, bitte den Preis eintragen' : ''))
  return (
    <Modal title="Paket hinzufügen" onClose={onClose}>
      <Loading state={state} />
      {state.data && !state.data.length && <p className="muted">Noch keine Pakete – unter „Speisekarte & Pakete“ anlegen.</p>}
      {state.data?.length > 12 && <input type="search" aria-label="Paket suchen" placeholder="Nummer oder Arbeit suchen" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ marginBottom: 10 }} />}
      {state.data?.length > 0 && <div className="actions" style={{ marginBottom: 10 }}><button type="button" className="btn small" aria-pressed={stern} onClick={() => setStern(!stern)}>{stern ? '★ Favoriten fertig' : '☆ Favoriten festlegen'}</button>{stern && <span className="muted">Antippen, was oben stehen soll.</span>}</div>}
      <div className="paket-wahl">
        {(state.data || []).filter((p) => !suche.trim() || String(p.nr) === suche.trim() || passt(suche, [p.name, p.beschreibung])).sort((x, y) => (stern ? 0 : fav.hat(y.id) - fav.hat(x.id))).map((p) => (
          <button key={p.id} type="button" disabled={busy} aria-pressed={stern ? fav.hat(p.id) : a.an(p)} onClick={() => (stern ? fav.um(p.id) : a.um(p))}>
            <b>{fav.hat(p.id) ? '★ ' : stern ? '☆ ' : ''}{p.nr && `${p.nr} · `}{p.name}</b>
            <span>{preisOffen(p) ? 'Preis offen' : p.festpreis_netto != null ? `${eur(bruttoAus(p.festpreis_netto, p.ust_satz))} brutto` : 'Einzelpreise'}</span>
            {p.beschreibung && <small className="muted">{p.beschreibung}</small>}
          </button>
        ))}
      </div>
      <Auswahl a={a} knopf="übernehmen" onLos={nehmen} />
    </Modal>
  )
}
