import { useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Loading, Modal, SearchSelect, Table, useAction, useLoad } from './ui'
import { datum, eur, num } from './lib/format'
import { KATEGORIEN, artikelText, sucheArtikel } from './lib/daten'
import { skontoAusXml } from './lib/erechnung-import'

const filterWert = (v) => `"${String(v).replace(/"/g, '')}"`

function rateKategorie(p) {
  const t = `${p.bezeichnung} ${p.artikelnr || ''}`.toLowerCase()
  if (p.einheit === 'Std') return 'fremdleistung'
  if (/fracht|versand|porto|pfand|maut|entsorgung|gebühr|gebuehr/.test(t)) return 'gebuehr'
  if (/reifen|\d{3}\/\d{2}\s?z?r\s?\d{2}/.test(t)) return 'reifen'
  if (/filter|dichtung|schraube|ablass/.test(t)) return 'teil'
  if (p.einheit === 'L' || /öl|oel|5w|0w|10w/.test(t)) return 'oel'
  return 'teil'
}

async function findeArtikel(p) {
  for (const k of [p.artikelnr, p.kaeufer_artikelnr, p.ean].filter(Boolean)) {
    const v = filterWert(k)
    const r = await q(supabase.from('artikel').select('*').or(`artikelnr.eq.${v},herstellernr.eq.${v},ean.eq.${v}`).limit(1))
    if (r.length) return r[0]
  }
  const r = await q(supabase.from('artikel').select('*').ilike('bezeichnung', p.bezeichnung.replace(/[%_]/g, '')).limit(1))
  return r[0] || null
}

async function findeLieferant(l) {
  if (l.ust_id) {
    const r = await q(supabase.from('lieferant').select('*').eq('ust_id', l.ust_id).limit(1))
    if (r.length) return r[0]
  }
  if (l.name) {
    const r = await q(supabase.from('lieferant').select('*').ilike('name', l.name.replace(/[%_]/g, '')).limit(1))
    if (r.length) return r[0]
  }
  return null
}

const norm = (s) => (s || '').toLowerCase().replace(/gmbh|kg|ug|e\.k\.|&|co\.?|[^a-zäöüß0-9]/g, '')

/** Dialog: E-Rechnung prüfen, zuordnen und als Wareneingang anlegen */
export default function ERechnungImport({ daten, onClose, onSaved }) {
  const { firma } = useFirma()
  const [zeilen, setZeilen] = useState(null)
  const [run, busy] = useAction()

  const state = useLoad(async () => {
    const lieferant = await findeLieferant(daten.lieferant)
    const dublette = lieferant
      ? (await q(supabase.from('wareneingang').select('id, nummer').eq('lieferant_id', lieferant.id).eq('rechnung_lieferant_nr', daten.nr).limit(1)))[0]
      : null
    const z = []
    for (const p of daten.positionen) {
      const artikel = await findeArtikel(p)
      z.push({ ...p, artikel, kategorie: artikel?.kategorie || rateKategorie(p), uebernehmen: true })
    }
    setZeilen(z)
    return { lieferant, dublette }
  })

  const upd = (i, werte) => setZeilen((z) => z.map((x, j) => (j === i ? { ...x, ...werte } : x)))
  const info = state.data
  const gutschrift = daten.typ === 'gutschrift'
  const fremderKaeufer = daten.kaeufer?.name && firma?.name && !norm(daten.kaeufer.name).includes(norm(firma.name).slice(0, 8)) && !norm(firma.name).includes(norm(daten.kaeufer.name).slice(0, 8))
  const gewaehlt = (zeilen || []).filter((z) => z.uebernehmen)
  const summeGewaehlt = gewaehlt.reduce((s, z) => s + z.betrag, 0)

  const anlegen = () => run(async () => {
    if (gutschrift) throw new Error('Gutschriften bitte als Retoure im Lager buchen.')
    if (!gewaehlt.length) throw new Error('Keine Position ausgewählt')
    // 1. Lieferant
    let lieferant = info.lieferant
    if (!lieferant) {
      const L = daten.lieferant
      lieferant = await q(supabase.from('lieferant').insert({
        name: L.name || 'Unbekannter Lieferant', ust_id: L.ust_id, steuernummer: L.steuernummer,
        strasse: L.strasse, plz: L.plz, ort: L.ort, email: L.email, telefon: L.telefon,
        notiz: 'Automatisch aus E-Rechnung angelegt',
      }).select().single())
    }
    // 2. Fehlende Artikel anlegen
    const artikelIds = []
    for (const z of gewaehlt) {
      if (z.artikel) { artikelIds.push(z.artikel.id); continue }
      let nr = z.artikelnr || z.ean || `${(lieferant.name || 'LF').slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}${artikelIds.length}`
      const existiert = await q(supabase.from('artikel').select('id').eq('artikelnr', nr).limit(1))
      if (existiert.length) nr = `${nr}-${lieferant.name.slice(0, 3).toUpperCase()}`
      const a = await q(supabase.from('artikel').insert({
        artikelnr: nr, bezeichnung: z.bezeichnung, kategorie: z.kategorie, einheit: z.einheit,
        ean: z.ean, herstellernr: z.kaeufer_artikelnr, lieferant_id: lieferant.id, ek_netto: z.ek_netto,
        ust_satz: z.ust_satz ?? 19,
      }).select().single())
      artikelIds.push(a.id)
    }
    // 3. Wareneingang mit Original-Beleg
    let w
    try {
      w = await q(supabase.from('wareneingang').insert({
        lieferant_id: lieferant.id,
        rechnung_lieferant_nr: daten.nr,
        datum: daten.lieferdatum || daten.datum,
        beleg_xml: daten.xml,
        beleg_format: daten.format,
        beleg_netto: daten.netto,
        beleg_ust: daten.ust,
        beleg_brutto: daten.brutto,
        faellig_am: daten.faellig,
        skonto_prozent: skontoAusXml(daten.xml, daten.datum)?.skonto_prozent ?? null,
        skonto_bis: skontoAusXml(daten.xml, daten.datum)?.skonto_bis ?? null,
        notiz: `Import aus E-Rechnung (${daten.quelle})`,
      }).select().single())
    } catch (e) {
      if (/duplicate|unique|lieferantenrechnung/i.test(e.message)) throw new Error(`Rechnung ${daten.nr} von ${lieferant.name} wurde bereits importiert.`)
      throw e
    }
    // 4. Positionen
    await q(supabase.from('wareneingang_position').insert(gewaehlt.map((z, i) => ({
      wareneingang_id: w.id, pos: i + 1, artikel_id: artikelIds[i], menge: z.menge, ek_netto: z.ek_netto,
      bemerkung: z.artikelnr ? `Lief.-Nr. ${z.artikelnr}` : null,
    }))))
    onSaved(w)
  }, 'E-Rechnung importiert – bitte prüfen und ins Lager buchen')

  return (
    <Modal title={`E-Rechnung ${daten.nr} importieren`} onClose={onClose} wide
      footer={<>
        <Btn onClick={onClose}>Abbrechen</Btn>
        <Btn variant="primary" onClick={anlegen} disabled={busy || !zeilen || gutschrift || !!info?.dublette}>
          Als Wareneingang anlegen ({gewaehlt.length} Pos.)
        </Btn>
      </>}>
      <Loading state={state} />
      {info && <>
        {info.dublette && <div className="fehler">Diese Rechnung ist bereits als Wareneingang <a href={`#/wareneingang/${info.dublette.id}`}>{info.dublette.nummer || 'Entwurf'}</a> erfasst.</div>}
        {gutschrift && <div className="hinweis">Das ist eine Gutschrift. Gutschriften (z. B. Rückgaben) bitte im Lager als „Retoure an Lieferant“ buchen.</div>}
        {fremderKaeufer && <div className="hinweis">Achtung: Die Rechnung ist an <b>{daten.kaeufer.name}</b> adressiert, nicht an {firma.name}.</div>}
        {daten.warnungen.map((w) => <div key={w} className="hinweis">{w}</div>)}

        <div className="grid2" style={{ marginBottom: 12 }}>
          <dl className="kv">
            <dt>Lieferant</dt>
            <dd>{daten.lieferant.name} {info.lieferant ? <Badge color="gruen">bekannt</Badge> : <Badge color="orange">wird angelegt</Badge>}</dd>
            {daten.lieferant.ust_id && <><dt>USt-IdNr.</dt><dd>{daten.lieferant.ust_id}</dd></>}
            <dt>Rechnung</dt><dd>{daten.nr} vom {datum(daten.datum)}</dd>
            {daten.faellig && <><dt>Fällig</dt><dd>{datum(daten.faellig)}</dd></>}
            {skontoAusXml(daten.xml, daten.datum) && <><dt>Skonto</dt><dd><Badge color="gruen">{String(skontoAusXml(daten.xml, daten.datum).skonto_prozent).replace('.', ',')} % bis {datum(skontoAusXml(daten.xml, daten.datum).skonto_bis)}</Badge></dd></>}
          </dl>
          <dl className="kv">
            <dt>Format</dt><dd>{daten.format === 'CII' ? 'XRechnung / ZUGFeRD (CII)' : 'XRechnung (UBL)'}</dd>
            <dt>Netto</dt><dd>{eur(daten.netto)}</dd>
            <dt>USt</dt><dd>{eur(daten.ust)}</dd>
            <dt>Brutto</dt><dd><b>{eur(daten.brutto)}</b></dd>
          </dl>
        </div>

        {zeilen && (
          <Table rows={zeilen.map((z, i) => ({ ...z, i }))} cols={[
            { key: 'u', label: '', render: (z) => <input type="checkbox" aria-label={`Position ${z.pos} übernehmen`} checked={z.uebernehmen} onChange={(e) => upd(z.i, { uebernehmen: e.target.checked })} style={{ width: 18 }} /> },
            { key: 'b', label: 'Laut Rechnung', render: (z) => <>{z.bezeichnung}<div className="muted mono">{[z.artikelnr, z.ean].filter(Boolean).join(' · ')}</div></> },
            { key: 'm', label: 'Menge', align: 'r', render: (z) => `${num(z.menge)} ${z.einheit}` },
            { key: 'ek', label: 'EK netto', align: 'r', render: (z) => eur(z.ek_netto) },
            { key: 's', label: 'Summe', align: 'r', render: (z) => eur(z.betrag) },
            { key: 'a', label: 'Artikel in deinem Lager', render: (z) => (
              <div style={{ minWidth: 240 }}>
                {z.artikel
                  ? <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Badge color="gruen">{z.artikel.artikelnr}</Badge><button className="link" onClick={() => upd(z.i, { artikel: null })}>ändern</button></div>
                  : <>
                      <select aria-label={`Kategorie neuer Artikel ${z.pos}`} value={z.kategorie} onChange={(e) => upd(z.i, { kategorie: e.target.value })} style={{ marginBottom: 4 }}>
                        {KATEGORIEN.map((k) => <option key={k.value} value={k.value}>Neu anlegen: {k.label}</option>)}
                      </select>
                      <SearchSelect label="" placeholder="… oder vorhandenen Artikel wählen" search={sucheArtikel} render={artikelText}
                        onSelect={(a) => upd(z.i, { artikel: a, kategorie: a.kategorie })} />
                    </>}
              </div>) },
          ]} foot={<tr><td colSpan={4} className="r">Übernommen</td><td className="r">{eur(summeGewaehlt)}</td><td /></tr>} />
        )}
        <p className="muted" style={{ marginBottom: 0 }}>
          Fracht und Gebühren werden als Artikel ohne Lagerbestand geführt. Die Original-XML wird unveränderbar beim Wareneingang gespeichert (GoBD).
        </p>
      </>}
    </Modal>
  )
}
