import { useEffect, useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Btn, useAction, useLoad } from './ui'
import { vkPreis } from './lib/daten'
import { eur, num } from './lib/format'
import { bruttoAus } from './lib/durchsicht'
import { arbeitsVorschlaege, zeilenAus } from './lib/waechter'

const merk = (id) => `waechter-${id}`
const wegLesen = (id) => { try { return JSON.parse(localStorage.getItem(merk(id)) || '[]') } catch { return [] } }

/** Arbeiten und Gebühren, die zu den Teilen passen: antippen, übernehmen. Trägt nichts von allein ein. */
export default function Waechter({ table, fk, parentId, kundeId, pos, zeitMinuten, auftragPos, onChange }) {
  const { firma } = useFirma(), [run, busy] = useAction()
  const [weg, setWeg] = useState(() => wegLesen(parentId)), [um, setUm] = useState({})
  useEffect(() => { setWeg(wegLesen(parentId)); setUm({}) }, [parentId])
  const stamm = useLoad(() => q(supabase.from('artikel').select('id, artikelnr, bezeichnung, kategorie, einheit, ek_netto, ust_satz, aktiv').eq('aktiv', true).in('kategorie', ['arbeit', 'gebuehr', 'fremdleistung']).order('artikelnr').limit(500)), [])
  const was = { artikel: stamm.data || [], zeitMinuten, stundensatz: firma?.stundensatz_netto, auftragPos }
  const alle = stamm.data ? arbeitsVorschlaege(pos, was) : [], l = alle.filter((v) => !weg.includes(v.id))
  const ids = [...new Set(l.filter((v) => v.artikel).map((v) => v.artikel.id))].sort().join()
  const preise = useLoad(async () => new Map(await Promise.all(ids.split(',').filter(Boolean).map(async (id) => [id, Number(await vkPreis(id, kundeId)) || 0]))), [ids, kundeId])
  if (!l.length || !firma) return null

  const an = (v) => um[v.id] ?? v.vor, wahl = l.filter(an)
  const preis = (v) => (v.artikel ? preise.data?.get(v.artikel.id) : v.preis)
  const merken = (liste) => { setWeg(liste); try { localStorage.setItem(merk(parentId), JSON.stringify(liste)) } catch { /* dann nur bis zum Neuladen */ } }
  const nehmen = () => run(async () => {
    // Frisch nachsehen: Auf einem anderen Gerät kann es inzwischen jemand eingetragen haben
    const jetzt = await q(supabase.from(table).select('*, artikel(artikelnr, kategorie)').eq(fk, parentId).order('pos'))
    const noch = new Set(arbeitsVorschlaege(jetzt, was).map((v) => v.id)), neu = wahl.filter((v) => noch.has(v.id))
    if (neu.length) await q(supabase.from(table).insert(zeilenAus(neu, { ab: jetzt.length ? Math.max(...jetzt.map((p) => p.pos)) + 1 : 1, preise: preise.data, ust: Number(firma.standard_ust) }).map((z) => ({ [fk]: parentId, ...z }))))
    setUm({}); onChange()
    if (!neu.length) throw new Error('Das steht inzwischen schon in der Liste.')
  }, wahl.length === 1 ? `${wahl[0].name} übernommen` : `${wahl.length} Positionen übernommen`)

  return (
    <section className="waechter" aria-label="Vorschläge vom Plausi-Wächter">
      <div className="zeile-zwischen"><b>Fehlt hier noch etwas?</b><small className="muted">Plausi-Wächter</small></div>
      <div className="waechter-liste">
        {l.map((v) => {
          const p = preis(v)
          return <button key={v.id} type="button" aria-pressed={an(v)} disabled={busy} onClick={() => setUm({ ...um, [v.id]: !an(v) })}>
            <i aria-hidden="true">{an(v) ? '✓' : ''}</i>
            <span><b>{v.menge !== 1 || v.einheit === 'Std' ? `${num(v.menge)} ${v.einheit === 'Std' ? 'Std.' : '×'} ` : ''}{v.name}</b><small className="muted">{v.grund}{v.zeit ? '. Zeit danach anpassen' : ''}</small></span>
            <em>{p == null ? '…' : p > 0 ? <>{eur(bruttoAus(p * v.menge * (1 - (v.rabatt || 0) / 100), firma.kleinunternehmer ? 0 : v.vorlage?.ust_satz ?? v.artikel?.ust_satz ?? firma.standard_ust))}</> : 'Preis offen'}</em>
          </button>
        })}
      </div>
      <div className="actions">
        <Btn variant="primary" disabled={busy || !wahl.length || !preise.data} onClick={nehmen}>{wahl.length ? `${wahl.length} übernehmen` : 'Übernehmen'}</Btn>
        <Btn disabled={busy} onClick={() => merken([...new Set([...weg, ...l.map((v) => v.id)])])}>Passt so</Btn>
        {table === 'auftragsposition' && <small className="muted">Preise brutto. Wird es teurer als abgemacht, vorher den Kunden fragen.</small>}
      </div>
    </section>
  )
}
