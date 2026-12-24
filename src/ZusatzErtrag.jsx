import { useState } from 'react'
import { supabase, q } from './supabase'
import { Btn, Card, Loading, Table, useLoad } from './ui'
import { eur, isoDatum, monatsName, num } from './lib/format'
import { darf } from './lib/rechte'
import { kartenTexte, letzteMonate, zusatzErtrag } from './lib/zusatzertrag'

/** Die Datenbank liefert höchstens 1.000 Zeilen auf einmal */
async function alleZeilen(frage) {
  const l = []
  for (let von = 0; ; von += 1000) { const teil = await q(frage().range(von, von + 999)); l.push(...teil); if (teil.length < 1000) return l }
}
const text = (t) => `"${t.replace(/(["\\])/g, '\\$1')}"`

/** Nur lesend: Was Kleinigkeiten und Mehraufwand laut geschriebenen Rechnungen gebracht haben */
export default function ZusatzErtrag({ pakete }) {
  const [wahl, setWahl] = useState(null)
  const namen = [...kartenTexte(pakete).keys()], zeigen = darf('rechnungen') && namen.length > 0
  const state = useLoad(async () => {
    if (!zeigen) return null
    const monate = letzteMonate(isoDatum(), 6), ab = `${monate.at(-1)}-01`
    const rechnungen = await alleZeilen(() => supabase.from('rechnung').select('id, typ, rechnungsdatum').eq('status', 'festgeschrieben').gte('rechnungsdatum', ab).order('id'))
    // In Paketen, sonst wird die Adresse der Abfrage zu lang
    const pakete100 = Array.from({ length: Math.ceil(rechnungen.length / 100) }, (_, k) => rechnungen.slice(k * 100, k * 100 + 100).map((r) => r.id))
    const positionen = (await Promise.all(pakete100.map((ids) => alleZeilen(() => supabase.from('rechnungsposition').select('id, rechnung_id, bezeichnung, menge, einheit, betrag_netto')
      .in('rechnung_id', ids).filter('bezeichnung', 'in', `(${namen.map(text).join(',')})`).order('id'))))).flat()
    return zusatzErtrag(pakete, positionen, rechnungen, monate)
  }, [pakete])
  if (!zeigen) return null
  const d = state.data, m = d && (d.find((x) => x.monat === wahl) || d[0])
  const name = (x) => monatsName(`${x}-01`)
  return (
    <Card title="Was haben Kleinigkeiten und Mehraufwand gebracht?" className="zusatz-ertrag">
      <Loading state={state} />
      {m && <>
        <p><b className="gross-zahl">{eur(m.summe)}</b> netto im {name(m.monat)}, bei {m.mit} von {m.belege} Rechnungen{m.stunden > 0 && <> · {num(m.stunden)} Std</>}</p>
        <Table rows={d.map((x) => ({ ...x, id: x.monat }))} cols={[
          { key: 'monat', handy: 'l1', label: 'Monat', render: (x) => <Btn className="small" aria-pressed={x.monat === m.monat} onClick={() => setWahl(x.monat)}>{name(x.monat)}</Btn> },
          { key: 'kleinigkeit', handy: 'l2', label: 'Kleinigkeiten', align: 'r', render: (x) => <><span className="nur-handy">Kleinigkeiten </span>{eur(x.kleinigkeit)}</> },
          { key: 'erschwernis', handy: 'l3', label: 'Mehraufwand', align: 'r', render: (x) => <><span className="nur-handy">Mehraufwand </span>{eur(x.erschwernis)}</> },
          { key: 'summe', handy: 'r1', label: 'Zusammen', align: 'r', render: (x) => <b>{eur(x.summe)}</b> },
          { key: 'mit', handy: 'r2', label: 'Rechnungen', align: 'r', render: (x) => `${x.mit} von ${x.belege}` },
        ]} />
        <h3>Im Einzelnen, {name(m.monat)}</h3>
        <Table rows={m.karten} empty="In diesem Monat noch nichts abgerechnet" cols={[
          { key: 'name', handy: 'l1', label: 'Arbeit', render: (k) => <>{k.nr && <span className="muted">{k.nr} </span>}{k.name}</> },
          { key: 'gruppe', handy: 'l2', label: 'Art', render: (k) => (k.gruppe === 'erschwernis' ? 'Mehraufwand' : 'Kleinigkeit') },
          { key: 'belege', handy: 'r2', label: 'Rechnungen', align: 'r', render: (k) => `${k.belege}×` },
          { key: 'summe', handy: 'r1', label: 'Netto', align: 'r', render: (k) => eur(k.summe) },
        ]} />
        <p className="muted">Gezählt wird, was unter dem Namen der Karte auf geschriebenen Rechnungen steht, Stornos abgezogen. Umbenannte Zeilen fehlen hier.</p>
      </>}
    </Card>
  )
}
