import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Loading, Modal, useAction, useLoad } from './ui'
import { bruttoAus } from './lib/durchsicht'
import { eur } from './lib/format'
import { preisOffen } from './lib/speisekarte'
import Auswahl, { useAuswahl } from './Auswahl'
import { passt } from './lib/suchtext'

/** Auswahl eines Pakets → in den Auftrag übernehmen */
export function PaketWahl({ auftragId, onClose, onDone }) {
  const [run, busy] = useAction(), [suche, setSuche] = useState(''), a = useAuswahl()
  const state = useLoad(() => q(supabase.from('paket').select('*').eq('aktiv', true).order('sort').order('name')), [])
  const nehmen = () => run(async () => {
    try { await a.los(async (p) => { await rpc('paket_einfuegen', { p_auftrag: auftragId, p_paket: p.id }); return true }) } finally { onDone() }
    onClose()
  }, a.wahl.length === 1 ? `${a.wahl[0].name} übernommen` : `${a.wahl.length} Pakete übernommen`)
  return (
    <Modal title="Paket hinzufügen" onClose={onClose}>
      <Loading state={state} />
      {state.data && !state.data.length && <p className="muted">Noch keine Pakete – unter „Speisekarte & Pakete“ anlegen.</p>}
      {state.data?.length > 12 && <input type="search" aria-label="Paket suchen" placeholder="Nummer oder Arbeit suchen" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ marginBottom: 10 }} />}
      <div className="paket-wahl">
        {(state.data || []).filter((p) => !suche.trim() || String(p.nr) === suche.trim() || passt(suche, [p.name, p.beschreibung])).map((p) => (
          <button key={p.id} type="button" disabled={busy} aria-pressed={a.an(p)} onClick={() => a.um(p)}>
            <b>{p.nr && `${p.nr} · `}{p.name}</b>
            <span>{preisOffen(p) ? 'Preis offen' : p.festpreis_netto != null ? `${eur(bruttoAus(p.festpreis_netto, p.ust_satz))} brutto` : 'Einzelpreise'}</span>
            {p.beschreibung && <small className="muted">{p.beschreibung}</small>}
          </button>
        ))}
      </div>
      <Auswahl a={a} knopf="übernehmen" onLos={nehmen} />
    </Modal>
  )
}
