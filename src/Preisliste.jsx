import { useFirma } from './App'
import { preisAuswirkung } from './lib/einkaufspreis'
import { useState } from 'react'
import { supabase, q } from './supabase'
import { Badge, Btn, Field, Modal, Table, useAction } from './ui'
import { eur, isoDatum } from './lib/format'
import { leseTabelle, deZahl } from './lib/datenuebernahme'
import { dateiLesen } from './lib/dateilesen'

const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[^a-z0-9]/g, '')
const finde = (kopf, woerter) => kopf.findIndex((k) => woerter.some((w) => norm(k).includes(w)))
const code = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '')

/** Preisliste (CSV) vom Händler einlesen → EK (und optional VK) aktualisieren */
export default function Preisliste({ onClose, onDone }) {
  const { firma } = useFirma()
  const aufschlag = Number(firma?.aufschlag_teile_prozent || 0)
  const [run, busy] = useAction()
  const [tab, setTab] = useState(null)
  const [sp, setSp] = useState({ code: -1, ek: -1, vk: -1 })
  const [vorschau, setVorschau] = useState(null)

  const datei = (f) => run(async () => {
    const t = leseTabelle(await dateiLesen(f, 'tabelle'))
    if (!t.zeilen.length) throw new Error('Die Datei enthält keine Datenzeilen.')
    setTab({ ...t, name: f.name })
    setSp({
      code: finde(t.kopf, ['herstellernr', 'artikelnr', 'artnr', 'bestellnr', 'ean', 'nummer', 'teilenr']),
      ek: finde(t.kopf, ['ek', 'einkauf', 'ihrpreis', 'nettopreis', 'netto', 'preis']),
      vk: finde(t.kopf, ['vk', 'verkauf', 'uvp', 'listenpreis']),
    })
    setVorschau(null)
  })

  const pruefen = () => run(async () => {
    if (sp.code < 0 || sp.ek < 0) throw new Error('Bitte Spalte für Artikelnummer und EK wählen')
    const artikel = await q(supabase.from('artikel').select('id, artikelnr, herstellernr, ean, bezeichnung, ek_netto, vk_netto').eq('aktiv', true))
    const idx = new Map()
    for (const a of artikel) for (const k of [a.artikelnr, a.herstellernr, a.ean]) if (k) idx.set(code(k), a)
    const treffer = []
    let unbekannt = 0
    for (const z of tab.zeilen) {
      const a = idx.get(code(z[sp.code]))
      const ek = deZahl(z[sp.ek])
      if (!a || ek == null || !Number.isFinite(ek) || ek < 0) { unbekannt++; continue }
      const vk = sp.vk >= 0 ? deZahl(z[sp.vk]) : null
      if (vk != null && (!Number.isFinite(vk) || vk < 0)) { unbekannt++; continue }
      if (Math.abs(Number(a.ek_netto) - ek) > 0.0001 || (vk != null && Math.abs(Number(a.vk_netto || 0) - vk) > 0.0001)) treffer.push({ a, ek, vk, an: true })
    }
    setVorschau({ treffer, unbekannt, gleich: tab.zeilen.length - unbekannt - treffer.length })
  })

  const uebernehmen = () => run(async () => {
    const liste = vorschau.treffer.filter((t) => t.an)
    for (const t of liste) {
      await q(supabase.from('artikel').update({ ek_netto: t.ek, ek_geaendert_am: isoDatum(), ...(t.vk != null ? { vk_netto: t.vk } : {}) }).eq('id', t.a.id))
    }
    onDone()
    onClose()
  }, 'Preise aktualisiert')

  const analyse = t => preisAuswirkung(t.a.ek_netto, t.ek, t.a.vk_netto, t.vk, aufschlag)
  return (
    <Modal title="Preisliste importieren" onClose={onClose} wide footer={<>
      <Btn onClick={onClose}>Abbrechen</Btn>
      {tab && !vorschau && <Btn variant="primary" onClick={pruefen} disabled={busy}>Prüfen →</Btn>}
      {vorschau && <Btn variant="primary" onClick={uebernehmen} disabled={busy || !vorschau.treffer.some((t) => t.an)}>{vorschau.treffer.filter((t) => t.an).length === 1 ? '1 Preis' : `${vorschau.treffer.filter((t) => t.an).length} Preise`} übernehmen</Btn>}
    </>}>
      <p className="muted" style={{ marginTop: 0 }}>CSV-Preisliste deines Händlers (aus Excel: „Speichern unter → CSV“). Zugeordnet wird über Artikelnummer, Herstellernummer oder EAN. Artikel mit festem VK: VK bleibt, außer du wählst eine VK-Spalte; sonst rechnet die App den VK aus dem neuen EK + Aufschlag.</p>
      <input type="file" accept=".csv,.txt,text/csv" aria-label="Preisliste" onChange={(e) => { const f = e.target.files[0]; if (f) { setTab(null); setVorschau(null); datei(f) } }} />
      {tab && (
        <div className="form" style={{ marginTop: 12 }}>
          {[['code', 'Artikel-/Hersteller-Nr. oder EAN *'], ['ek', 'Einkaufspreis netto *'], ['vk', 'Verkaufspreis (optional)']].map(([k, l]) => (
            <Field key={k} label={l}>
              <select value={sp[k]} onChange={(e) => { setSp({ ...sp, [k]: Number(e.target.value) }); setVorschau(null) }}>
                <option value={-1}>—</option>
                {tab.kopf.map((h, i) => <option key={i} value={i}>{h}</option>)}
              </select>
            </Field>
          ))}
        </div>
      )}
      {vorschau && (
        <>
          <p className="muted">Margenverlust je Einheit netto; negativer Wert bedeutet Verbesserung. VK-Vorschlag erhält den bisherigen absoluten Rohertrag und wird nicht automatisch übernommen.</p>
          <p><b>{vorschau.treffer.length}</b> Preise ändern sich · {vorschau.gleich} unverändert · {vorschau.unbekannt} Zeilen ohne passenden Artikel</p>
          <Table rows={vorschau.treffer} empty="Keine Änderungen" cols={[
            { key: 'an', label: '', render: (t) => <input type="checkbox" checked={t.an} onChange={() => setVorschau((v) => ({ ...v, treffer: v.treffer.map((x) => (x === t ? { ...x, an: !x.an } : x)) }))} style={{ width: 18 }} /> },
            { key: 'a', label: 'Artikel', render: (t) => <>{t.a.bezeichnung}<div className="muted" style={{ fontSize: '.8rem' }}>{t.a.artikelnr}</div></> },
            { key: 'alt', label: 'EK alt', align: 'r', render: (t) => eur(t.a.ek_netto) },
            { key: 'neu', label: 'EK neu', align: 'r', render: (t) => <b>{eur(t.ek)}</b> },
            { key: 'p', label: '', align: 'r', render: (t) => { const p = analyse(t)?.prozent; if (p == null) return "–"; return <Badge color={p > 5 ? 'rot' : p > 0 ? 'gelb' : 'gruen'}>{p > 0 ? '+' : ''}{p.toFixed(1).replace('.', ',')} %</Badge> } },
            { key: 'verlust', label: 'Margenverlust/Stk.', align: 'r', render: t => analyse(t) ? eur(analyse(t).margenverlust) : '–' },
            { key: 'ziel', label: 'VK für alten Rohertrag', align: 'r', render: t => analyse(t) ? eur(analyse(t).vorschlag) : '–' },
            { key: 'vk', label: 'VK neu', align: 'r', render: (t) => (t.vk != null ? eur(t.vk) : '') },
          ]} />
        </>
      )}
    </Modal>
  )
}
