import { useState } from 'react'
import { supabase, q, demoMode } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Modal, useAction } from './ui'
import { eur } from './lib/format'
import { erkennen, zuordnen } from './lib/diktat'
import { Diktat } from './Annahme'
import { pruefeDiktat } from './lib/diktat-pruefung'

/** „Bremsbeläge und Scheiben vorne, 1,5 Stunden“ → Positionen im Auftrag */
export default function DiktatPositionen({ auftragId, kundeId, onClose, onDone }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [text, setText] = useState('')
  const [liste, setListe] = useState(null)
  const [ki, setKi] = useState(false)
  const upd = (i, w) => setListe((l) => l.map((x, j) => (j === i ? { ...x, ...w } : x)))
  const checks = (liste || []).map(pruefeDiktat)
  const gueltig = checks.length > 0 && checks.every(p => !p.fehler.length)

  const los = () => run(async () => {
    if (!text.trim()) throw new Error('Erst sprechen oder tippen, was gemacht wurde.')
    const r = await erkennen(text)
    setKi(r.ki)
    setListe(await zuordnen(r.positionen, { kundeId, stundensatz: firma?.stundensatz_netto }))
  })
  const uebernehmen = () => run(async () => {
    if (!gueltig) throw new Error('Bitte alle Positionen prüfen.')
    const vorhanden = await q(supabase.from('auftragsposition').select('pos').eq('auftrag_id', auftragId))
    let pos = vorhanden.length ? Math.max(...vorhanden.map((p) => p.pos)) : 0
    await q(supabase.from('auftragsposition').insert(liste.map((p, i) => ({
      auftrag_id: auftragId, pos: ++pos, artikel_id: p.artikel?.id || null, bezeichnung: p.bezeichnung, menge: checks[i].menge, einheit: p.einheit || 'Stk',
      einzelpreis_netto: checks[i].preis, ek_netto: p.artikel?.ek_netto ?? null, ust_satz: Number(p.artikel?.ust_satz ?? firma?.standard_ust ?? 19),
    }))))
    onDone()
    onClose()
  }, 'Positionen übernommen')

  return (
    <Modal title="Positionen diktieren" onClose={onClose} eingaben={!!liste?.length || undefined} wide footer={liste
      ? <><Btn onClick={() => setListe(null)}>Zurück</Btn><Btn variant="primary" onClick={uebernehmen} disabled={busy || !gueltig}>{liste.length} {liste.length === 1 ? 'Position' : 'Positionen'} übernehmen</Btn></>
      : <><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={los} disabled={busy}>{busy ? 'Erkenne …' : 'Erkennen →'}</Btn></>}>
      {!liste ? (
        <>
          <p className="muted" style={{ marginTop: 0 }}>Einfach sagen oder tippen, was gemacht wurde – z. B. <i>„Bremsbeläge und Scheiben vorne, 1,5 Stunden, 5 Liter Öl 5W-30“</i>. Die App sucht passende Lagerartikel und Preise.</p>
          <textarea className="gross" rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Was wurde gemacht?" autoFocus />
          <div style={{ marginTop: 8 }}><Diktat onText={(t) => setText((x) => [x, t].filter(Boolean).join(', '))} /></div>
          <p className="muted">Spracherkennung kann über den Browseranbieter erfolgen. Im Live-Modus wird der Text zur KI-Auswertung übertragen. Keine unnötigen personenbezogenen Daten diktieren.</p>
          {demoMode && <p className="muted" style={{ fontSize: '.8rem' }}>Demo: einfache Erkennung im Browser. Mit Supabase versteht Claude auch freie Sätze.</p>}
        </>
      ) : (
        <>
          <div className="muted" style={{ marginBottom: 8 }}>{ki ? 'Von Claude erkannt' : 'Erkannt'} – bitte kurz prüfen, alles änderbar:</div>
          {liste.map((p, i) => (
            <div key={i}><div className="paket-zeile">
              <input aria-label={`Menge ${i + 1}`} value={p.menge} inputMode="decimal" onChange={(e) => upd(i, { menge: e.target.value })} style={{ width: 64 }} />
              <input aria-label={`Einheit ${i + 1}`} value={p.einheit} onChange={(e) => upd(i, { einheit: e.target.value, artikelBestaetigt: false })} style={{ width: 64 }} />
              <input aria-label={`Bezeichnung ${i + 1}`} value={p.bezeichnung} onChange={(e) => upd(i, { bezeichnung: e.target.value, artikelBestaetigt: false })} style={{ flex: 1 }} />
              <input aria-label={`Preis ${i + 1}`} value={p.preis} inputMode="decimal" onChange={(e) => upd(i, { preis: e.target.value, nullpreis: false })} style={{ width: 90, textAlign: 'right' }} />
              {p.artikel ? <Badge color="blau" title={p.artikel.artikelnr}>Lager</Badge> : p.einheit === 'Std' ? <Badge>Arbeit</Badge> : <Badge color="gelb">frei</Badge>}
              <button className="link" aria-label="entfernen" onClick={() => setListe((l) => l.filter((_, j) => j !== i))}>✕</button>
            </div>
            {p.artikel && <label><input type="checkbox" checked={!!p.artikelBestaetigt} onChange={e => upd(i, { artikelBestaetigt: e.target.checked })} /> Artikel und Einheit geprüft ({p.artikel.artikelnr})</label>}
            {checks[i].preis === 0 && <label><input type="checkbox" checked={!!p.nullpreis} onChange={e => upd(i, { nullpreis: e.target.checked })} /> Nullpreis beabsichtigt</label>}
            {checks[i].fehler.length > 0 && <p className="muted">{checks[i].fehler.join(' · ')}</p>}
            </div>
          ))}
          <div style={{ textAlign: 'right', marginTop: 8 }}>Summe netto: <b>{gueltig ? eur(checks.reduce((s, p) => s + p.menge * p.preis, 0)) : "Prüfung offen"}</b></div>
          {liste.some((p) => !p.artikel && p.einheit !== 'Std') && <p className="muted" style={{ fontSize: '.85rem' }}>„frei“ = kein Lagerartikel gefunden – Preis bitte eintragen.</p>}
        </>
      )}
    </Modal>
  )
}
