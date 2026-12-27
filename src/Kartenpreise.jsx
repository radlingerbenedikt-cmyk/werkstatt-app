import { useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Btn, Modal, useAction, useDialog } from './ui'
import { bruttoAus, nettoAus } from './lib/durchsicht'
import { eur, num } from './lib/format'
import { grosseKarte, kapitelListe, karteUebernehmen, preisOffen, umzugsfolge } from './lib/speisekarte-liste'
import { passt } from './lib/suchtext'
import { zahlLesen } from './lib/zahl'

/** Mehrere Speichervorgänge, höchstens acht zugleich */
async function reihum(liste, fn) { for (let i = 0; i < liste.length; i += 8) await Promise.all(liste.slice(i, i + 8).map(fn)) }

/** Karte 1–200 anlegen. Bricht das Netz ab, macht ein zweiter Druck an derselben Stelle weiter */
export function KarteUebernehmen({ pakete, onClose, onSaved }) {
  const { firma } = useFirma(), [run, busy] = useAction()
  const plan = karteUebernehmen(pakete), umziehen = plan.aendern.filter((x) => 'nr' in x)
  const speichern = () => run(async () => {
    const da = await q(supabase.from('paket').select('id, nr, name, beschreibung, gruppe, festpreis_netto')), stand = karteUebernehmen(da)
    for (const { id, ...w } of umzugsfolge(da, stand.aendern)) await q(supabase.from('paket').update(w).eq('id', id))
    // Erst die Zusatzarbeiten mit Zeit, zuletzt die Karte: An ihr erkennt die Seite, dass alles da ist
    const zusatz = stand.neu.filter((x) => x.std), satz = firma?.kleinunternehmer ? {} : { ust_satz: Number(firma?.standard_ust ?? 19) }
    if (zusatz.length) {
      const neu = await q(supabase.from('paket').insert(zusatz.map(({ nr, gruppe, name }) => ({ nr, gruppe, name, sort: nr, ...satz }))).select('id, nr'))
      try { await q(supabase.from('paket_position').insert(neu.map((p) => { const v = zusatz.find((x) => x.nr === p.nr); return { paket_id: p.id, pos: 1, bezeichnung: v.name, menge: v.std, einheit: 'Std' } }))) }
      catch (e) { await q(supabase.from('paket').delete().in('id', neu.map((p) => p.id))).catch(() => {}); throw e }
    }
    const arbeiten = stand.neu.filter((x) => !x.std)
    if (arbeiten.length) await q(supabase.from('paket').insert(arbeiten.map(({ nr, gruppe, name, beschreibung }) => ({ nr, gruppe, name, beschreibung, sort: nr, festpreis_netto: 0, ...satz }))))
    onSaved()
  }, 'Speisekarte 1–200 übernommen')
  return (
    <Modal title="Werkstatt-Speisekarte 1–200 übernehmen" onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>{busy ? 'Wird angelegt …' : 'Übernehmen'}</Btn></>}>
      <p style={{ marginTop: 0 }}>{plan.neu.filter((x) => !x.std).length} Arbeiten in 20 Kapiteln kommen neu dazu, noch ohne Preis. Mehraufwand steht ab 201, Kleinigkeiten ab 231.</p>
      {umziehen.length > 0 && <>
        <p>Deine bisherigen Arbeiten bleiben mit Preis und Inhalt. {umziehen.length} bekommen eine neue Nummer:</p>
        <ul className="umzug-liste">{umziehen.map((x) => { const p = pakete.find((y) => y.id === x.id); return <li key={x.id}><b>{p.nr || '–'} → {x.nr}</b> {p.name}</li> })}</ul>
        <p className="hinweis">Eine schon gedruckte Karte mit Strichcodes stimmt danach nicht mehr. Bitte neu drucken.</p>
      </>}
    </Modal>
  )
}

const text = (n) => n.toFixed(2).replace('.', ',')
/** Alle Preise in einer Liste, inkl. MwSt. Gespeichert wird nur, was geändert wurde */
export function KartenPreise({ pakete, onClose, onSaved }) {
  const { firma } = useFirma(), dialog = useDialog(), [run, busy] = useAction()
  const satz = (p) => (firma?.kleinunternehmer ? 0 : Number(p.ust_satz))
  const [neu, setNeu] = useState({}), [suche, setSuche] = useState(''), [nurOffen, setNurOffen] = useState(false), [prozent, setProzent] = useState(''), [rund, setRund] = useState(true)
  const alt = (p) => (p.festpreis_netto == null || preisOffen(p) ? '' : text(bruttoAus(p.festpreis_netto, satz(p))))
  const wert = (p) => neu[p.id] ?? alt(p)
  const aktiv = pakete.filter((p) => p.aktiv), geaendert = aktiv.filter((p) => neu[p.id] != null && neu[p.id].trim() !== alt(p))
  const zeigen = aktiv.filter((p) => (!nurOffen || preisOffen(p)) && (!suche.trim() || String(p.nr) === suche.trim() || passt(suche, [p.name, p.beschreibung])))
  const netto = (p) => { let n; try { n = nettoAus(zahlLesen(wert(p)), satz(p)) } catch (e) { throw new Error(`Nr. ${p.nr || '–'} ${p.name}: ${e.message}`) } if (n != null && !(n > 0)) throw new Error(`Nr. ${p.nr || '–'} ${p.name}: Der Preis muss über 0 € liegen. Leer lassen heißt „Preis offen“.`); return n }
  const alleAendern = () => run(async () => {
    const x = zahlLesen(prozent)
    if (!x || x < -50 || x > 100) throw new Error('Bitte einen Wert zwischen -50 und 100 Prozent eingeben.')
    const l = zeigen.filter((p) => wert(p).trim())
    if (!l.length) throw new Error('In der Liste steht noch kein Preis.')
    setNeu((s) => ({ ...s, ...Object.fromEntries(l.map((p) => { const b = zahlLesen(wert(p)) * (1 + x / 100); return [p.id, text(rund ? Math.max(1, Math.round(b)) : b)] })) }))
    setProzent('')
  })
  const speichern = () => run(async () => {
    const l = geaendert.map((p) => ({ p, n: netto(p) }))   // erst alles prüfen, dann speichern
    const teile = l.filter(({ p, n }) => p.festpreis_netto == null && n != null)
    if (teile.length && !(await dialog.confirm(`${teile.length === 1 ? `„${teile[0].p.name}“ wird` : `${teile.length} Arbeiten werden`} bisher nach Einzelpreisen berechnet. Ab jetzt gilt der Festpreis für alles zusammen.`, { ok: 'Festpreis nehmen', title: 'Auf Festpreis umstellen' }))) return false
    const daneben = []
    await reihum(l, async ({ p, n }) => {
      if (n == null && p.festpreis_netto == null) return
      const u = supabase.from('paket').update({ festpreis_netto: n ?? 0 }).eq('id', p.id)
      const r = await q((p.festpreis_netto == null ? u.is('festpreis_netto', null) : u.eq('festpreis_netto', p.festpreis_netto)).select('id'))
      if (!r.length) daneben.push(p.name)
    })
    onSaved()
    if (daneben.length) throw new Error(`Inzwischen an einem anderen Gerät geändert und deshalb nicht überschrieben: ${daneben.join(', ')}`)
  }, geaendert.length === 1 ? 'Ein Preis gespeichert' : `${geaendert.length} Preise gespeichert`)
  return (
    <Modal title="Preise ändern" wide eingaben={geaendert.length > 0 || undefined} onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy || !geaendert.length}>{geaendert.length ? `${geaendert.length} speichern` : 'Speichern'}</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>{firma?.kleinunternehmer ? 'Preise ohne MwSt. (§ 19 UStG).' : 'Alle Preise inkl. MwSt.'} Leer heißt: Preis offen. Fertige Aufträge und Rechnungen ändern sich nicht.</p>
      <div className="preis-werkzeug">
        <input type="search" aria-label="Arbeit suchen" placeholder="Nummer oder Arbeit suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
        <label className="field check"><input type="checkbox" checked={nurOffen} onChange={(e) => setNurOffen(e.target.checked)} /><span>nur ohne Preis</span></label>
      </div>
      <details className="preis-prozent"><summary>Alle Preise um Prozent ändern</summary>
        <div className="preis-werkzeug">
          <label>Um <input inputMode="text" aria-label="Prozent" value={prozent} placeholder="5" onChange={(e) => setProzent(e.target.value)} style={{ width: 80 }} /> %</label>
          <label className="field check"><input type="checkbox" checked={rund} onChange={(e) => setRund(e.target.checked)} /><span>auf ganze Euro</span></label>
          <Btn onClick={alleAendern}>{zeigen.filter((p) => wert(p).trim()).length === 1 ? 'Auf einen Preis' : `Auf ${num(zeigen.filter((p) => wert(p).trim()).length)} Preise`} anwenden</Btn>
        </div>
        <p className="muted">Gilt für die Preise in der Liste unten. Erst mit „Speichern“ wird es übernommen.</p>
      </details>
      {kapitelListe(zeigen, grosseKarte(aktiv)).map(({ titel, liste }) => (
        <section key={titel} className="preis-kapitel"><h3>{titel}</h3>
          {liste.map((p) => {
            let echt = null
            try { const n = neu[p.id] == null ? null : nettoAus(zahlLesen(wert(p)), satz(p)); if (n > 0 && text(bruttoAus(n, satz(p))) !== text(zahlLesen(wert(p)))) echt = bruttoAus(n, satz(p)) } catch { /* meldet das Speichern */ }
            return <label key={p.id} className="preis-zeile"><b className="karten-nr">{p.nr || '–'}</b><span>{p.name}{p.beschreibung && <small className="muted">{p.beschreibung}</small>}</span>
              <span className="preis-feld"><input inputMode="decimal" aria-label={`Preis ${p.nr || ''} ${p.name}`} placeholder={p.festpreis_netto == null ? 'Einzelpreise' : 'offen'} value={wert(p)} onChange={(e) => setNeu({ ...neu, [p.id]: e.target.value })} /> €{echt && <small className="muted">wird {eur(echt)}</small>}</span></label>
          })}
        </section>
      ))}
      {!zeigen.length && <p className="muted">Nichts gefunden.</p>}
    </Modal>
  )
}
