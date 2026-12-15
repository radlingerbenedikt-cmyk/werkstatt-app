import { useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Btn, Card, SearchSelect, Table, useAction } from './ui'
import { eur, num } from './lib/format'
import { artikelText, sucheArtikel, vkPreis } from './lib/daten'
import { round2 } from './lib/rechnungsdaten'
import { PaketWahl } from './pages/Pakete'
import DiktatPositionen from './DiktatPositionen'
import Scanner, { artikelZuCode } from './Scanner'

/**
 * Positions-Editor für Aufträge und Rechnungsentwürfe.
 * table: 'auftragsposition' | 'rechnungsposition'
 */
export default function Positionen({ table, fk, parentId, kundeId, rows, locked, onChange, titel = 'Positionen' }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [key, setKey] = useState(0) // Suchfeld leeren
  const [paket, setPaket] = useState(false)
  const [diktat, setDiktat] = useState(false)
  const [scan, setScan] = useState(false)
  const klein = firma?.kleinunternehmer
  const naechste = () => (rows.length ? Math.max(...rows.map((p) => p.pos)) + 1 : 1)

  const einfuegen = (daten) => run(async () => {
    await q(supabase.from(table).insert({ [fk]: parentId, pos: naechste(), ust_satz: Number(firma.standard_ust), ...daten }))
    setKey((k) => k + 1)
    onChange()
  })

  const artikelHinzu = (a, { zaehlen } = {}) => run(async () => {
    const da = await q(supabase.from(table).select('id, pos, artikel_id, menge').eq(fk, parentId))
    const gleich = zaehlen && da.find((p) => p.artikel_id === a.id)
    if (gleich) {
      await q(supabase.from(table).update({ menge: Number(gleich.menge) + 1 }).eq('id', gleich.id))
      onChange()
      return
    }
    const preis = await vkPreis(a.id, kundeId)
    await q(supabase.from(table).insert({
      [fk]: parentId, pos: da.length ? Math.max(...da.map((p) => p.pos)) + 1 : 1, artikel_id: a.id, bezeichnung: a.bezeichnung, menge: 1, einheit: a.einheit,
      einzelpreis_netto: preis, ek_netto: a.ek_netto, ust_satz: Number(a.ust_satz),
    }))
    setKey((k) => k + 1)
    onChange()
  })

  const aendern = (p, feld, wert) => run(async () => {
    let v = wert
    if (['menge', 'einzelpreis_netto', 'rabatt_prozent', 'ust_satz'].includes(feld)) {
      v = Number(String(wert).replace(',', '.'))
      if (Number.isNaN(v)) throw new Error('Ungültige Zahl')
      if (feld === 'menge' && v === 0) throw new Error('Menge darf nicht 0 sein')
    }
    await q(supabase.from(table).update({ [feld]: v }).eq('id', p.id))
    onChange()
  })

  const loeschen = (p) => run(async () => {
    await q(supabase.from(table).delete().eq('id', p.id))
    onChange()
  })

  const verschieben = (p, richtung) => run(async () => {
    const sortiert = [...rows].sort((a, b) => a.pos - b.pos)
    const i = sortiert.findIndex((x) => x.id === p.id)
    const j = i + richtung
    if (j < 0 || j >= sortiert.length) return
    const a = sortiert[i]
    const b = sortiert[j]
    // über temporäre Nummer tauschen (unique constraint)
    await q(supabase.from(table).update({ pos: 9999 }).eq('id', a.id))
    await q(supabase.from(table).update({ pos: a.pos }).eq('id', b.id))
    await q(supabase.from(table).update({ pos: b.pos }).eq('id', a.id))
    onChange()
  })

  const zahl = (p, feld, breite = 80) => locked
    ? null
    : <input defaultValue={p[feld] ?? ''} key={`${p.id}-${feld}-${p[feld]}`} inputMode="decimal"
        style={{ width: breite, textAlign: 'right' }}
        onBlur={(e) => Number(String(e.target.value).replace(',', '.')) !== Number(p[feld]) && aendern(p, feld, e.target.value)} />

  const sortiert = [...rows].sort((a, b) => a.pos - b.pos)
  const betrag = (p) => p.betrag_netto != null ? Number(p.betrag_netto) : round2(p.menge * p.einzelpreis_netto * (1 - (p.rabatt_prozent || 0) / 100))
  const netto = round2(sortiert.reduce((s, p) => s + betrag(p), 0))
  const gruppen = {}
  for (const p of sortiert) {
    const satz = klein ? 0 : Number(p.ust_satz ?? firma.standard_ust)
    gruppen[satz] = round2((gruppen[satz] || 0) + betrag(p))
  }
  const ust = round2(Object.entries(gruppen).reduce((s, [satz, n]) => s + round2((n * satz) / 100), 0))
  const wareneinsatz = round2(sortiert.reduce((s, p) => s + (p.ek_netto ? p.menge * p.ek_netto : 0), 0))

  return (
    <Card title={titel}>
      {!locked && (
        <div className="form" style={{ marginBottom: 12 }} key={key}>
          <SearchSelect label="Artikel / Teil hinzufügen" placeholder="Suchen: Name, Nr., EAN, Dimension …"
            search={sucheArtikel} render={artikelText} onSelect={artikelHinzu} />
          <div className="field"><span>&nbsp;</span>
            <div className="actions">
              <Btn onClick={() => einfuegen({ bezeichnung: 'Arbeitszeit', menge: 1, einheit: 'Std', einzelpreis_netto: Number(firma.stundensatz_netto || 0) })} disabled={busy}>+ Arbeitszeit</Btn>
              <Btn onClick={() => einfuegen({ bezeichnung: 'Position', menge: 1, einheit: 'Stk', einzelpreis_netto: 0 })} disabled={busy}>+ Freie Position</Btn>
              {table === 'auftragsposition' && <Btn onClick={() => setPaket(true)} disabled={busy}>+ Paket</Btn>}
              {table === 'auftragsposition' && <Btn onClick={() => setDiktat(true)} disabled={busy}>🎤 Diktieren</Btn>}
              <Btn onClick={() => setScan(true)} disabled={busy}>📷 Scannen</Btn>
            </div>
          </div>
        </div>
      )}
      <Table rows={sortiert} empty="Noch keine Positionen" cols={[
        { key: 'pos', label: '#', render: (p) => locked ? p.pos : (
          <span style={{ whiteSpace: 'nowrap' }}>
            <button className="link" onClick={() => verschieben(p, -1)} title="nach oben">▲</button>
            <button className="link" onClick={() => verschieben(p, 1)} title="nach unten">▼</button>
          </span>) },
        { key: 'bezeichnung', label: 'Bezeichnung', render: (p) => locked ? <span style={{ whiteSpace: 'pre-wrap' }}>{p.bezeichnung}</span> : (
          <input defaultValue={p.bezeichnung} key={`${p.id}-b-${p.bezeichnung}`} style={{ minWidth: 220 }}
            onBlur={(e) => e.target.value.trim() && e.target.value !== p.bezeichnung && aendern(p, 'bezeichnung', e.target.value.trim())} />) },
        { key: 'menge', label: 'Menge', align: 'r', render: (p) => zahl(p, 'menge', 70) ?? num(p.menge) },
        { key: 'einheit', label: 'Einh.', render: (p) => locked ? p.einheit : (
          <select value={p.einheit} onChange={(e) => aendern(p, 'einheit', e.target.value)} style={{ width: 80 }}>
            {['Stk', 'L', 'Std', 'Satz', 'Paar', 'kg', 'm', 'pausch.'].map((x) => <option key={x}>{x}</option>)}
          </select>) },
        { key: 'preis', label: 'Einzelpreis', align: 'r', render: (p) => zahl(p, 'einzelpreis_netto', 90) ?? eur(p.einzelpreis_netto) },
        { key: 'rabatt', label: 'Rabatt %', align: 'r', render: (p) => zahl(p, 'rabatt_prozent', 60) ?? (Number(p.rabatt_prozent) ? num(p.rabatt_prozent) : '') },
        { key: 'ust', label: 'USt', align: 'r', render: (p) => klein ? '0 %' : locked ? `${num(p.ust_satz)} %` : (
          <select value={Number(p.ust_satz ?? firma.standard_ust)} onChange={(e) => aendern(p, 'ust_satz', e.target.value)} style={{ width: 70 }}>
            {[19, 7, 0].map((x) => <option key={x} value={x}>{x} %</option>)}
          </select>) },
        { key: 'betrag', label: 'Gesamt', align: 'r', render: (p) => <b>{eur(betrag(p))}</b> },
        { key: 'x', label: '', align: 'r', render: (p) => !locked && <Btn className="small danger" onClick={() => loeschen(p)} title="Position löschen">✕</Btn> },
      ]} />
      {sortiert.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 12, flexWrap: 'wrap' }}>
          <div className="muted" style={{ fontSize: '.85rem' }}>
            Wareneinsatz {eur(wareneinsatz)} · Rohertrag <b style={{ color: 'var(--text)' }}>{eur(netto - wareneinsatz)}</b>
          </div>
          <div className="summen">
            <div><span>Netto</span><span>{eur(netto)}</span></div>
            {!klein && Object.entries(gruppen).map(([satz, n]) => (
              <div key={satz}><span>USt {satz} % auf {eur(n)}</span><span>{eur(round2((n * satz) / 100))}</span></div>
            ))}
            <div className="gesamt"><span>Brutto</span><span>{eur(netto + ust)}</span></div>
          </div>
        </div>
      )}
      {paket && <PaketWahl auftragId={parentId} onClose={() => setPaket(false)} onDone={onChange} />}
      {diktat && <DiktatPositionen auftragId={parentId} kundeId={kundeId} onClose={() => setDiktat(false)} onDone={onChange} />}
      {scan && <Scanner titel="Teil scannen" hinweis="Barcode (EAN) auf der Verpackung scannen – der Artikel kommt direkt in die Positionen." bleibOffen onClose={() => setScan(false)}
        onCode={(c) => run(async () => { const a = await artikelZuCode(supabase, q, c); if (!a) throw new Error(`Kein Artikel mit Code ${c} – unter Artikel & Lager die EAN eintragen.`); await artikelHinzu(a, { zaehlen: true }) }, `${c} hinzugefügt`)} />}
    </Card>
  )
}
