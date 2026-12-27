import { useRef, useState } from 'react'
import { supabase, q, rpc, demoMode } from '../supabase'
import { AeltereLaden, Badge, Btn, Card, Loading, Modal, Page, Stat, Table, useAction, useDialog, useLoad, useToast } from '../ui'
import { datum, eur } from '../lib/format'
import { leseKontoauszug, vorschlaegeAusgang, vorschlaegeEingang, sichereZuordnungen } from '../lib/bankimport'
import { anzahl, offeneListe } from '../lib/offen'
import { passt } from '../lib/suchtext'

async function laden(max) {
  const [umsaetze, offene, eingang, skonto] = await Promise.all([
    q(supabase.from('bankumsatz').select('*, rechnung(rechnungsnr), wareneingang(nummer, rechnung_lieferant_nr)')
      .order('buchungsdatum', { ascending: false }).order('id', { ascending: false }).limit(max)),
    q(supabase.from('v_offene_posten').select('*')),
    q(supabase.from('v_eingangsrechnungen').select('*').eq('status', 'gebucht').eq('bezahlt', false)),
    q(supabase.from('v_skonto').select('id, zahlbetrag')).catch(() => []),
  ])
  const sk = new Map(skonto.map((x) => [x.id, x.zahlbetrag]))
  const op = offeneListe(offene)
  return { umsaetze, offene: op.offen, op, eingang: eingang.map((e) => ({ ...e, skonto_zahlbetrag: sk.get(e.id) ?? null })) }
}

export default function Bank() {
  const dialog = useDialog()
  const toast = useToast()
  const [run, busy] = useAction()
  const [filter, setFilter] = useState('offen')
  const [term, setTerm] = useState('')
  const [waehle, setWaehle] = useState(null)
  const dateiRef = useRef()
  const [max, setMax] = useState(1000)
  const state = useLoad(() => laden(max), [max])
  const d = state.data

  const mitVorschlag = (d?.umsaetze || []).map((u) => {
    if (u.status !== 'offen') return { ...u, vorschlaege: [] }
    const v = u.betrag > 0 ? vorschlaegeEingang(u, d.offene) : vorschlaegeAusgang(u, d.eingang)
    return { ...u, vorschlaege: v }
  })
  const rows = mitVorschlag
    .filter((u) => filter === 'alle' || u.status === filter)
    .filter((u) => passt(term, [u.gegenpartei, u.verwendungszweck, u.rechnung?.rechnungsnr, String(u.betrag)]))
  const offen = mitVorschlag.filter((u) => u.status === 'offen')
  // „Sicher“ nur, wenn eindeutig: Umsatz hat genau einen sicheren Treffer UND diese Rechnung wird von keinem anderen Umsatz beansprucht
  const { sicher, mehrfach, key } = sichereZuordnungen(offen)

  const importieren = (datei) => run(async () => {
    const { format, umsaetze } = await leseKontoauszug(datei)
    const vorhanden = new Set()
    for (let i = 0; i < umsaetze.length; i += 100) {
      const teil = umsaetze.slice(i, i + 100).map((u) => u.import_hash)
      for (const r of await q(supabase.from('bankumsatz').select('import_hash').in('import_hash', teil))) vorhanden.add(r.import_hash)
    }
    const neu = umsaetze.filter((u) => !vorhanden.has(u.import_hash)).map((u) => ({ ...u, import_datei: datei.name || format }))
    if (neu.length) await q(supabase.from('bankumsatz').insert(neu))
    toast.ok(`${format}: ${neu.length} neue Umsätze importiert${vorhanden.size ? `, ${vorhanden.size} waren schon da` : ''}`)
    setFilter('offen')
    state.reload()
  })

  const beispiel = () => run(async () => {
    const { beispielKontoauszug } = await import('../demo/beispiel-kontoauszug.js')
    const xml = beispielKontoauszug(d.offene, d.eingang)
    await importieren(new File([xml], 'Beispiel-Kontoauszug.xml', { type: 'application/xml' }))
  })

  const zuordnen = (u, v) => run(async () => {
    if (u.waehrung && u.waehrung.toUpperCase() !== "EUR") throw new Error("Fremdwährung: manuelle Buchhaltungsprüfung erforderlich.")
    if (u.betrag > 0 && Number(u.betrag) > Number(v.offen)) throw new Error("Überzahlung: bitte separat klären.")
    if (!(await dialog.confirm(`Zahlung ${eur(u.betrag)} auf ${v.rechnungsnr || v.rechnung_lieferant_nr || v.nummer} zuordnen?`, {ok: "Zuordnen"}))) return false
    if (u.betrag > 0) await rpc('bank_zuordnen', { p_umsatz: u.id, p_rechnung: v.id })
    else await rpc('bank_lieferant_bezahlt', { p_umsatz: u.id, p_wareneingang: v.id })
    setWaehle(null)
    state.reload()
  }, u.betrag > 0 ? `Zahlung auf ${v.rechnungsnr} gebucht` : `${v.lieferant}: Rechnung als bezahlt markiert`)

  const alleSicheren = async () => {
    if (!(await dialog.confirm(`${sicher.length} Umsätze haben eine eindeutige Zuordnung (Rechnungsnummer und Betrag passen). Alle zuordnen?`, { ok: 'Alle zuordnen' }))) return false
    run(async () => {
      try { for (const u of sicher) {
        const v = u.vorschlaege[0]
        if (u.betrag > 0) await rpc('bank_zuordnen', { p_umsatz: u.id, p_rechnung: v.id })
        else await rpc('bank_lieferant_bezahlt', { p_umsatz: u.id, p_wareneingang: v.id })
      }
      } finally { state.reload() }
    }, `${sicher.length} Umsätze zugeordnet`)
  }

  const ignorieren = async (u) => {
    const grund = await dialog.prompt(`${eur(u.betrag)} – ${u.gegenpartei || ''}\nDieser Umsatz gehört zu keiner Rechnung (z. B. Miete, Gebühren, Privatentnahme).`, { label: 'Grund / Notiz', title: 'Umsatz ignorieren' })
    if (!grund) return false
    run(async () => {
      await q(supabase.from('bankumsatz').update({ status: 'ignoriert', notiz: grund }).eq('id', u.id).eq('status', 'offen')).finally(state.reload)
    })
  }

  const aufheben = async (u) => {
    if (u.status === 'ignoriert') {
      run(async () => { await q(supabase.from('bankumsatz').update({ status: 'offen' }).eq('id', u.id).eq('status', 'ignoriert')).finally(state.reload) })
      return
    }
    const grund = await dialog.prompt('Zuordnung aufheben. Die gebuchte Zahlung wird per Gegenbuchung storniert.', { label: 'Grund', title: 'Zuordnung aufheben' })
    if (!grund) return false
    run(async () => { await rpc('bank_zuordnung_aufheben', { p_umsatz: u.id, p_grund: grund }); state.reload() }, 'Zuordnung aufgehoben')
  }

  const offenEin = offen.filter((u) => u.betrag > 0)
  const offenAus = offen.filter((u) => u.betrag < 0)

  return (
    <Page title="Bank" sub="Kontoauszug importieren → Zahlungen werden den Rechnungen zugeordnet"
      actions={<>
        {demoMode && d && <Btn onClick={beispiel} disabled={busy}>Beispiel-Kontoauszug testen</Btn>}
        <Btn variant="primary" onClick={() => dateiRef.current?.click()} disabled={busy}>Kontoauszug importieren</Btn>
        <input ref={dateiRef} type="file" hidden accept=".xml,.csv,.txt,text/csv,application/xml,text/xml"
          onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importieren(f) }} />
      </>}>
      <Loading state={state} />
      {d && <>
        <div className="stats">
          <Stat label="Offene Eingänge" value={offenEin.length} sub={eur(offenEin.reduce((s, u) => s + Number(u.betrag), 0))} color={offenEin.length ? 'warn' : ''} />
          <Stat label="Offene Ausgänge" value={offenAus.length} sub={eur(offenAus.reduce((s, u) => s + Number(u.betrag), 0))} />
          <Stat label="Offene Kundenrechnungen" value={eur(d.op.summe)} sub={anzahl(d.offene.length, 'Rechnung', 'Rechnungen') + (d.op.guthaben ? `, dazu ${eur(d.op.guthaben)} Guthaben von Kunden` : '')} />
          <Stat label="Unbezahlte Lieferantenrechnungen" value={eur(d.eingang.reduce((s, e) => s + Number(e.beleg_brutto || 0), 0))} sub={anzahl(d.eingang.length, 'Rechnung', 'Rechnungen') + (d.eingang.some((e) => e.beleg_brutto == null) ? `, davon ${d.eingang.filter((e) => e.beleg_brutto == null).length} ohne Betrag` : '')} />
        </div>

        {sicher.length > 0 && (
          <div className="info" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span><b>{sicher.length}</b> {sicher.length === 1 ? 'Umsatz passt' : 'Umsätze passen'} eindeutig zu einer Rechnung (Nummer und Betrag stimmen).</span>
            <Btn variant="primary" className="small" onClick={alleSicheren} disabled={busy}>Alle sicheren zuordnen</Btn>
          </div>
        )}

        <div className="toolbar">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ minWidth: 150 }} aria-label="Filter">
            <option value="offen">Offen ({offen.length})</option>
            <option value="zugeordnet">Zugeordnet</option>
            <option value="ignoriert">Ignoriert</option>
            <option value="alle">Alle</option>
          </select>
          <input placeholder="Name, Verwendungszweck, Betrag …" value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>

        <Card>
          <Table rows={rows} empty={d.umsaetze.length ? 'Keine Umsätze in dieser Auswahl' : 'Noch kein Kontoauszug importiert. CAMT-Datei (XML) oder CSV aus dem Online-Banking exportieren und hier importieren.'} cols={[
            { key: 'datum', label: 'Datum', render: (u) => datum(u.buchungsdatum) },
            { key: 'wer', label: 'Gegenpartei / Verwendungszweck', render: (u) => (
              <div style={{ maxWidth: 380 }}>
                <b>{u.gegenpartei || '–'}</b>
                <div className="muted" style={{ fontSize: '.85rem', wordBreak: 'break-word' }}>{u.verwendungszweck}</div>
                {u.notiz && <div className="muted" style={{ fontSize: '.8rem', fontStyle: 'italic' }}>{u.notiz}</div>}
              </div>) },
            { key: 'betrag', label: 'Betrag', align: 'r', render: (u) => <b style={{ color: u.betrag > 0 ? 'var(--gruen)' : 'var(--rot)' }}>{eur(u.betrag)}</b> },
            { key: 'zuordnung', label: 'Zuordnung', render: (u) => {
              if (u.status === 'zugeordnet') {
                return u.rechnung_id
                  ? <a href={`#/rechnungen/${u.rechnung_id}`}><Badge color="gruen">✔ {u.rechnung?.rechnungsnr}</Badge></a>
                  : <a href={`#/wareneingang/${u.wareneingang_id}`}><Badge color="gruen">✔ {u.wareneingang?.rechnung_lieferant_nr || u.wareneingang?.nummer}</Badge></a>
              }
              if (u.status === 'ignoriert') return <Badge>ignoriert</Badge>
              const v = u.vorschlaege[0]
              if (!v) return <span className="muted">kein Vorschlag</span>
              const doppelt = mehrfach.has(key(u,v))
              return (
                <div>
                  {doppelt && <div style={{ color: 'var(--rot)', fontSize: '.78rem' }}>⚠ mehrere Zahlungen passen auf diese Rechnung</div>}
                  <Badge color={v.sicher && !doppelt ? 'gruen' : 'gelb'}>{v.rechnungsnr || v.rechnung_lieferant_nr || v.nummer}</Badge>{' '}
                  <span className="muted" style={{ fontSize: '.8rem' }}>{v.kunde || v.lieferant} · offen {eur(v.offen ?? v.beleg_brutto)}</span>
                  <div className="muted" style={{ fontSize: '.75rem' }}>passt: {v.gruende.join(', ')}</div>
                </div>)
            } },
            { key: 'aktion', label: '', align: 'r', render: (u) => (
              <div className="actions" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                {u.status === 'offen' && u.vorschlaege[0] && <Btn className="small" variant="primary" onClick={() => zuordnen(u, u.vorschlaege[0])} disabled={busy}>Zuordnen</Btn>}
                {u.status === 'offen' && <Btn className="small" onClick={() => setWaehle(u)} disabled={busy}>{u.vorschlaege[0] ? 'Andere…' : 'Rechnung wählen…'}</Btn>}
                {u.status === 'offen' && <Btn className="small" onClick={() => ignorieren(u)} disabled={busy} title="Gehört zu keiner Rechnung">Ignorieren</Btn>}
                {u.status !== 'offen' && <Btn className="small" onClick={() => aufheben(u)} disabled={busy}>{u.status === 'ignoriert' ? 'Wieder öffnen' : 'Aufheben'}</Btn>}
              </div>) },
          ]} />
          <AeltereLaden anzahl={d.umsaetze.length} max={max} setMax={setMax} was="Umsätze" />
        </Card>
        <p className="muted">
          So exportierst du den Auszug: im Online-Banking unter Umsätze → Export → <b>CAMT (XML)</b> oder <b>CSV</b>.
          Doppelt importierte Umsätze werden automatisch erkannt. Bankdaten sind unveränderbar; Zuordnungen lassen sich per Gegenbuchung aufheben.
        </p>
      </>}
      {waehle && <WaehleModal umsatz={waehle} offene={d.offene} eingang={d.eingang} onClose={() => setWaehle(null)} onWahl={(v) => zuordnen(waehle, v)} />}
    </Page>
  )
}

function WaehleModal({ umsatz, offene, eingang, onClose, onWahl }) {
  const [term, setTerm] = useState('')
  const eingang_ = umsatz.betrag > 0
  const liste = (eingang_ ? offene : eingang)
    .filter((x) => passt(term, [x.rechnungsnr, x.kunde, x.lieferant, x.rechnung_lieferant_nr, String(x.offen ?? x.beleg_brutto)]))
  return (
    <Modal title={eingang_ ? 'Zahlungseingang einer Rechnung zuordnen' : 'Zahlungsausgang einer Lieferantenrechnung zuordnen'} onClose={onClose} wide>
      <p style={{ marginTop: 0 }}><b>{eur(umsatz.betrag)}</b> · {umsatz.gegenpartei} · <span className="muted">{umsatz.verwendungszweck}</span></p>
      <input placeholder="Suchen …" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus style={{ marginBottom: 12 }} data-ohne-frage="" aria-label="Rechnung suchen" />
      <Table rows={liste} empty={eingang_ ? 'Keine offenen Rechnungen' : 'Keine unbezahlten Lieferantenrechnungen'} onRow={onWahl} cols={eingang_ ? [
        { key: 'rechnungsnr', label: 'Rechnung', render: (o) => <span className="mono">{o.rechnungsnr}</span> },
        { key: 'kunde', label: 'Kunde' },
        { key: 'rechnungsdatum', label: 'Datum', render: (o) => datum(o.rechnungsdatum) },
        { key: 'offen', label: 'Offen', align: 'r', render: (o) => <b style={{ color: Math.abs(o.offen - umsatz.betrag) < 0.01 ? 'var(--gruen)' : '' }}>{eur(o.offen)}</b> },
      ] : [
        { key: 'lieferant', label: 'Lieferant' },
        { key: 'rechnung_lieferant_nr', label: 'Rechnung' },
        { key: 'datum', label: 'Datum', render: (e) => datum(e.datum) },
        { key: 'beleg_brutto', label: 'Brutto', align: 'r', render: (e) => <b style={{ color: Math.abs(Number(e.beleg_brutto) + umsatz.betrag) < 0.01 ? 'var(--gruen)' : '' }}>{eur(e.beleg_brutto)}</b> },
      ]} />
      {eingang_ && Math.abs(umsatz.betrag) > 0 && <p className="muted" style={{ marginBottom: 0 }}>Ein geringerer Betrag wird als Teilzahlung gebucht. Überzahlungen müssen separat geklärt werden.</p>}
    </Modal>
  )
}
