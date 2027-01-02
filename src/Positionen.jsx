import TeilNr from './TeilNr'
import { preisFeld, zahlFeld, zahlLesen } from './lib/zahl'
import Waechter from './Waechter'
import { arbeitsVorschlaege } from './lib/waechter'
import ZahlSofort from './ZahlSofort'
import Icon from './Icon'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { useFirma } from './App'
import { Btn, Card, HaltBtn, SearchSelect, Table, useAction } from './ui'
import { useAendern } from './useAendern'
import Selbst from './Selbst'
import { eur, num } from './lib/format'
import { artikelText, sucheArtikel, vkPreis } from './lib/daten'
import { altteilPauschal, positionNetto as betrag, round2, steuerZeilen, summen, UST_ARTEN, ustSaetze } from './lib/steuer'
import { PaketWahl } from './PaketWahl'
import ZugSchild from './ZugSchild'
import { useZiehen } from './lib/ziehen'
import { ARTEN, artSummen, block, blockTausche, positionsArt, pruefePositionen, inklusive } from './lib/positionsart'
import Scanner, { artikelZuCode } from './Scanner'

const DiktatPositionen = lazy(() => import('./DiktatPositionen'))
/**
 * Positions-Editor für Aufträge und Rechnungsentwürfe.
 * table: 'auftragsposition' | 'rechnungsposition'
 */
export default function Positionen({ table, fk, parentId, kundeId, rows, locked, onChange, titel = 'Positionen', pruefen }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [key, setKey] = useState(0) // Suchfeld leeren
  const [paket, setPaket] = useState(false)
  const [diktat, setDiktat] = useState(false)
  const [scan, setScan] = useState(false)
  const [ek, setEk] = useState(() => { try { return localStorage.getItem('werkstatt.ek') !== 'aus' } catch { return true } })   // ausblenden, wenn der Kunde mitschaut
  const ekUmschalten = () => { setEk(!ek); try { localStorage.setItem('werkstatt.ek', ek ? 'aus' : 'an') } catch { /* nur Komfort */ } }
  const klein = firma?.kleinunternehmer
  const naechste = () => (rows.length ? Math.max(...rows.map((p) => p.pos)) + 1 : 1)

  // Neue Zeile: gleich im richtigen Feld weiterschreiben. Am Handy nicht, dort klappte sonst jedes Mal die Tastatur auf
  const neue = useRef(null)
  useEffect(() => {
    const n = neue.current
    if (!n || !rows.some((p) => p.id === n.id)) return
    neue.current = null
    if (!window.matchMedia('(pointer: coarse)').matches) document.querySelector(`[data-ziel="${n.id}"] input[aria-label="${n.feld}"]`)?.focus()
  }, [rows])

  const einfuegen = (daten) => run(async () => {
    const [p] = await q(supabase.from(table).insert({ [fk]: parentId, pos: naechste(), ust_satz: Number(firma.standard_ust), ...daten }).select('id'))
    neue.current = { id: p.id, feld: daten.einheit === 'Std' ? 'Menge' : 'Bezeichnung' }
    setKey((k) => k + 1)
    onChange()
  })

  const artikelHinzu = (a, { zaehlen } = {}) => run(async () => {
    const da = await q(supabase.from(table).select('id, pos, artikel_id, menge').eq(fk, parentId))
    const gleich = zaehlen && da.find((p) => p.artikel_id === a.id)
    if (gleich) {
      await rpc('menge_plus', { p_tabelle: table, p_id: gleich.id })
      onChange()
      return
    }
    const preis = await vkPreis(a.id, kundeId)
    await q(supabase.from(table).insert({
      [fk]: parentId, pos: da.length ? Math.max(...da.map((p) => p.pos)) + 1 : 1, artikel_id: a.id, bezeichnung: a.bezeichnung, menge: 1, einheit: a.einheit,
      einzelpreis_netto: preis, ek_netto: a.ek_netto, ust_satz: Number(a.ust_satz),
      ...(table === 'rechnungsposition' && a.austauschteil && !klein && preis > 0 && Number(a.ust_satz) > 0 ? { altteil_netto: round2(preis * 0.1) || null } : {}),
    }))
    setKey((k) => k + 1)
    onChange()
  })

  const sicher = useAendern()
  const aendern = (p, feld, wert, vorher) => run(async () => {
    let v = wert
    if (feld === 'ek_netto') {
      v = zahlLesen(wert) ?? null   // leer = Einkaufspreis unbekannt, nicht 0 €
      if (v < 0) throw new Error('Der Einkaufspreis darf nicht negativ sein')
    } else if (['menge', 'einzelpreis_netto', 'rabatt_prozent', 'ust_satz'].includes(feld)) {
      v = zahlLesen(wert) ?? 0
      if (feld === 'menge' && v === 0) throw new Error('Menge darf nicht 0 sein')
      if (feld === 'rabatt_prozent' && !(v >= 0 && v <= 100)) throw new Error('Der Rabatt muss zwischen 0 und 100 % liegen')
    }
    const gut = await sicher(table, { [feld]: v }, undefined, vorher === undefined ? p : { ...p, [feld]: vorher })
    onChange()
    return !!gut
  })

  const altteil = (p, wert) => run(async () => {
    const v = zahlLesen(wert)
    await q(supabase.from(table).update({ altteil_netto: v ? round2(Math.abs(v) * Math.sign(p.menge)) : null }).eq('id', p.id))
    onChange()
    return true
  })
  // Steuersatz oder Grund für „ohne Steuer“; Altteilsteuer gibt es nur mit Steuersatz
  const steuer = (p, wahl) => run(async () => {
    const art = UST_ARTEN[wahl] ? wahl : null, satz = art ? 0 : Number(wahl)
    await q(supabase.from(table).update({ ust_satz: satz, ust_art: art, ...(satz > 0 ? {} : { altteil_netto: null }) }).eq('id', p.id))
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
    await rpc('pos_tauschen', { p_tabelle: table, p_a: a.id, p_b: b.id })
    onChange()
  })

  // An eine andere Stelle ziehen: lauter Tausche mit dem Nachbarn, jeder für sich vollständig
  const [zug, ziehen] = useZiehen((id, z) => {
    const { reihe: neu, tausche } = blockTausche(sortiert.map((x) => x.id), block(sortiert, id), z.id, z.nach)
    if (!tausche.length) return
    setReihe({ rows, ids: neu })   // gleich zeigen, gespeichert wird dahinter
    run(async () => {
      try {
        await rpc('positionen_ordnen', { p_tabelle: table, p_eltern: parentId, p_ids: neu }).catch(async (e) => {
          if (!/PGRST202|schema cache|does not exist/i.test(`${e.code} ${e.message}`)) throw e
          for (const [a, b] of tausche) await rpc('pos_tauschen', { p_tabelle: table, p_a: a, p_b: b })   // Migration 109 fehlt noch
        })
      }
      catch (e) { setReihe(null); throw e }
      finally { onChange() }
    })
  })

  const FELD = { menge: 'Menge', einzelpreis_netto: 'Einzelpreis', ek_netto: 'Einkaufspreis', rabatt_prozent: 'Rabatt in Prozent' }
  const zahl = (p, feld, breite = 80) => locked
    ? null
    : <ZahlSofort key={`${p.id}-${feld}`} wert={p[feld]} zeigen={feld.endsWith('_netto') ? preisFeld : zahlFeld} aria-label={FELD[feld] || feld}
        style={{ width: breite, textAlign: 'right' }} speichern={(t, vorher) => aendern(p, feld, t, vorher)} />

  const [reihe, setReihe] = useState(null)   // gilt nur, bis neue Daten da sind
  const platz = reihe?.rows === rows ? new Map(reihe.ids.map((id, i) => [id, i])) : null
  const sortiert = [...rows].sort((a, b) => (platz ? platz.get(a.id) - platz.get(b.id) : a.pos - b.pos))
  const arten = artSummen(sortiert)
  const hinweise = pruefen && !locked ? pruefePositionen(sortiert, { ...pruefen, stundensatz: Number(firma?.stundensatz_netto) || null }) : { je: {}, allgemein: [] }
  // Was der Wächter zum Antippen anbietet, steht nicht noch einmal als Satz darüber
  const gedeckt = pruefen && !locked ? arbeitsVorschlaege(sortiert, { zeitMinuten: pruefen.zeitMinuten }).map((v) => v.deckt).filter(Boolean) : []
  const allgemein = hinweise.allgemein.filter((h) => !gedeckt.some((re) => re.test(h.text)))
  const auffaellig = Object.keys(hinweise.je).length
  const { gruppen, netto, ust } = summen(sortiert, { klein, standard: firma?.standard_ust })
  const saetze = ustSaetze(firma)
  const wareneinsatz = round2(sortiert.reduce((s, p) => s + (p.ek_netto ? p.menge * p.ek_netto : 0), 0))

  const ohneEk = sortiert.filter((p) => p.ek_netto == null && p.einheit !== 'Std' && Number(p.einzelpreis_netto) > 0 && p.artikel_id).length

  return (
    <Card title={titel} actions={<Btn className="small" aria-pressed={ek} onClick={ekUmschalten}>{ek ? 'EK ausblenden' : 'EK anzeigen'}</Btn>}>
      {!locked && (
        <div className="form" style={{ marginBottom: 12 }} key={key}>
          <SearchSelect kuerzel="t" label="Artikel / Teil hinzufügen" placeholder="Suchen: Name, Nr., EAN, Dimension …"
            search={sucheArtikel} render={(a) => artikelText(a) + (ek && Number(a.ek_netto) ? ` · EK ${eur(a.ek_netto)}` : '')} onSelect={artikelHinzu} />
          <div className="field"><span>&nbsp;</span>
            <div className="actions">
              <Btn onClick={() => einfuegen({ bezeichnung: 'Arbeitszeit', menge: 1, einheit: 'Std', einzelpreis_netto: Number(firma.stundensatz_netto || 0) })} disabled={busy}>+ Arbeitszeit</Btn>
              <Btn onClick={() => einfuegen({ bezeichnung: 'Position', menge: 1, einheit: 'Stk', einzelpreis_netto: 0 })} disabled={busy}>+ Freie Position</Btn>
              {table === 'auftragsposition' && <Btn onClick={() => setPaket(true)} disabled={busy}>+ Paket</Btn>}
              {table === 'auftragsposition' && <Btn onClick={() => setDiktat(true)} disabled={busy}><Icon name="mikro" /> Diktieren</Btn>}
              <Btn onClick={() => setScan(true)} disabled={busy}><Icon name="kamera" /> Scannen</Btn>
            </div>
          </div>
        </div>
      )}
      {arten.length > 0 && <div className="art-leiste">
        {arten.map((x) => <span key={x.art} className={`art-marke art-${x.art}`}>{ARTEN[x.art]} <b className="betrag">{eur(x.netto)}</b></span>)}
        {auffaellig > 0 && <span className="art-marke art-pruefen">⚠ {auffaellig} {auffaellig === 1 ? 'Position' : 'Positionen'} prüfen</span>}
      </div>}
      {allgemein.length > 0 && <ul className="plausi art-hinweise">{allgemein.map((h) => <li key={h.text} className={h.stufe}>{h.stufe === 'warn' ? '⚠' : 'ℹ'} {h.text}</li>)}</ul>}
      {pruefen && !locked && sortiert.length > 0 && <Waechter table={table} fk={fk} parentId={parentId} kundeId={kundeId} pos={sortiert} zeitMinuten={pruefen.zeitMinuten} onChange={onChange} />}
      <Table art={locked ? 'positionen-liste fest' : 'positionen-liste'} rows={sortiert} empty="Noch keine Positionen" zeile={(p) => ({ className: [`art-${positionsArt(p)}`, hinweise.je[p.id] && 'pruefen', !locked && (zug?.id === p.id ? 'weg' : zug?.ziel?.id === p.id && (zug.ziel.nach ? 'einf-nach' : 'einf-vor'))].filter(Boolean).join(' '),
        // Mit der Maus reicht jede freie Stelle der Zeile, mit dem Finger der Griff
        ...(locked ? {} : { 'data-ziel': p.id, onPointerDown: (e) => e.pointerType === 'mouse' && !busy && sortiert.length > 1 && ziehen(e, p.id, p.bezeichnung) }) })} cols={[
        { key: 'pos', label: '#', render: (p) => locked ? p.pos : (
          <span className="pos-griffe">
            {sortiert.length > 1 && <span className="griff" title="Ziehen zum Umsortieren" aria-hidden="true" onPointerDown={(e) => { e.stopPropagation(); if (!busy) ziehen(e, p.id, p.bezeichnung) }}><Icon name="griff" size={18} /></span>}
            <b className="pos-nr">{sortiert.indexOf(p) + 1}</b>
            <button className="link" disabled={busy} onClick={() => verschieben(p, -1)} title="nach oben" aria-label="Position nach oben">▲</button>
            <button className="link" disabled={busy} onClick={() => verschieben(p, 1)} title="nach unten" aria-label="Position nach unten">▼</button>
          </span>) },
        { key: 'bezeichnung', label: 'Bezeichnung', render: (p) => locked ? <><span style={{ whiteSpace: 'pre-wrap' }}>{p.bezeichnung}</span><TeilNr p={p} /></> : (<>
          <Selbst aria-label="Bezeichnung" data-ersetzen="" wert={p.bezeichnung || ''} key={`${p.id}-b`} className="pos-name"
            speichern={(t, alt) => (t.trim() ? aendern(p, 'bezeichnung', t.trim(), alt) : false)} />
          <div className="pos-neben"><small className={`art-marke art-${positionsArt(p)}`}>{ARTEN[positionsArt(p)]}</small><TeilNr p={p} />
            {!klein && !p.ust_art && Number(p.ust_satz ?? 19) > 0 && !p.altteil_netto && p.einheit !== 'Std' && altteilPauschal(p) !== 0 && <button className="link" title="Altteil zurückgenommen: Wert mit 10 % vorschlagen (danach änderbar)" onClick={() => altteil(p, altteilPauschal(p))}>+ Altteil</button>}</div>
          {(hinweise.je[p.id] || []).map((h) => <small key={h.text} className={`pos-hinweis ${h.stufe}`}>{h.stufe === 'warn' ? '⚠' : 'ℹ'} {h.text.replace(/^Pos\. \d+(: | „[^“]*“:? )/, '')}</small>)}</>) },
        { key: 'menge', label: 'Menge', align: 'r', render: (p) => zahl(p, 'menge', 70) ?? num(p.menge) },
        { key: 'einheit', label: 'Einh.', render: (p) => locked ? p.einheit : (
          <select aria-label="Einheit" value={p.einheit} onChange={(e) => aendern(p, 'einheit', e.target.value)} style={{ width: 80 }}>
            {['Stk', 'L', 'Std', 'Satz', 'Paar', 'kg', 'm', 'pausch.'].map((x) => <option key={x}>{x}</option>)}
          </select>) },
        ...(ek ? [{ key: 'ek', label: 'EK', align: 'r', render: (p) => zahl(p, 'ek_netto', 80) ?? (p.ek_netto == null ? '–' : eur(p.ek_netto)) }] : []),
        { key: 'preis', label: 'Preis', align: 'r', render: (p) => zahl(p, 'einzelpreis_netto', 90) ?? eur(p.einzelpreis_netto) },
        { key: 'rabatt', label: 'Rab. %', align: 'r', render: (p) => zahl(p, 'rabatt_prozent', 60) ?? (Number(p.rabatt_prozent) ? num(p.rabatt_prozent) : '') },
        { key: 'ust', label: 'USt', align: 'r', render: (p) => klein ? '0 %' : locked ? <>{p.ust_art ? UST_ARTEN[p.ust_art].label : `${num(p.ust_satz)} %`}{p.altteil_netto && <div className="muted" style={{ fontSize: '.8rem' }}>Altteil {eur(p.altteil_netto)}</div>}</> : (<div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
          <select aria-label="Umsatzsteuer" value={p.ust_art || String(Number(p.ust_satz ?? firma.standard_ust))} onChange={(e) => steuer(p, e.target.value)} style={{ width: p.ust_art ? 100 : 70 }}>
            {[...new Set([...saetze, Number(p.ust_satz ?? firma.standard_ust)])].map((x) => <option key={x} value={String(x)}>{num(x)} %</option>)}
            <optgroup label="0 % mit Grund">{Object.entries(UST_ARTEN).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</optgroup>
          </select>
          {!p.ust_art && Number(p.ust_satz ?? 19) > 0 && p.altteil_netto
            && <label className="muted" style={{ fontSize: '.76rem' }} title="Wert des zurückgenommenen Altteils in Euro. Darauf fällt nur die Umsatzsteuer an. Leeren = kein Altteil.">Altteil €{' '}
                <ZahlSofort aria-label="Altteilwert" key={`${p.id}-alt`} wert={p.altteil_netto} zeigen={preisFeld} style={{ width: 70, textAlign: 'right' }} speichern={(t) => altteil(p, t)} /></label>}
          </div>) },
        { key: 'betrag', label: 'Gesamt', align: 'r', render: (p) => <><b>{eur(betrag(p))}</b>{!locked && !Number(p.einzelpreis_netto) && !inklusive(p) && <small className="preis-fehlt">Preis fehlt</small>}{ek && p.ek_netto != null && <small className="ertrag">Ertrag {eur(round2(betrag(p) - p.menge * p.ek_netto))}</small>}</> },
        { key: 'x', label: '', align: 'r', render: (p) => !locked && <HaltBtn className="small danger" onHalten={() => loeschen(p)} disabled={busy} title="Position löschen: gedrückt halten">✕</HaltBtn> },
      ]} />
      <ZugSchild zug={zug} />
      {sortiert.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 12, flexWrap: 'wrap' }}>
          <div className="muted" style={{ fontSize: '.85rem' }}>
            {ek && <>Wareneinsatz (EK) {eur(wareneinsatz)} · Rohertrag <b style={{ color: 'var(--text)' }}>{eur(round2(netto - wareneinsatz))}</b></>}
            {ek && ohneEk > 0 && <div>{ohneEk} {ohneEk === 1 ? 'Teil' : 'Teile'} ohne Einkaufspreis, der Rohertrag ist deshalb zu hoch.</div>}
          </div>
          <div className="summen">
            <div><span>Netto</span><span>{eur(netto)}</span></div>
            {!klein && steuerZeilen(gruppen).map((z, i) => (
              <div key={i}><span>{z.art ? UST_ARTEN[z.art].label : `USt ${num(z.satz)} %${z.altteil ? ' auf Altteilwert' : ' auf'}`} {eur(z.basis)}</span><span>{eur(z.ust)}</span></div>
            ))}
            <div className="gesamt"><span>Brutto</span><span>{eur(netto + ust)}</span></div>
          </div>
        </div>
      )}
      {paket && <PaketWahl auftragId={parentId} onClose={() => setPaket(false)} onDone={onChange} />}
      {diktat && <Suspense fallback={null}><DiktatPositionen auftragId={parentId} kundeId={kundeId} onClose={() => setDiktat(false)} onDone={onChange} /></Suspense>}
      {scan && <Scanner titel="Teil scannen" hinweis="Barcode (EAN) auf der Verpackung scannen – der Artikel kommt direkt in die Positionen." bleibOffen onClose={() => setScan(false)}
        onCode={(c) => run(async () => { const a = await artikelZuCode(supabase, q, c); if (!a) throw new Error(`Kein Artikel mit Code ${c} – unter Artikel & Preise die EAN eintragen.`); await artikelHinzu(a, { zaehlen: true }) }, `${c} hinzugefügt`)} />}
    </Card>
  )
}
