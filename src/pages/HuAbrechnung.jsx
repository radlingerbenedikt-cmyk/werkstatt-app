import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc, demoMode } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, Loading, Page, SearchSelect, Stat, Table, useAction, useDialog, useLoad } from '../ui'
import { datum, eur, isoDatum } from '../lib/format'
import { fahrzeugText, sucheFahrzeuge } from '../lib/daten'
import { round2 } from '../lib/rechnungsdaten'

const PRUEFARTEN = ['HU+AU', 'HU', 'AU', 'Nachprüfung', 'Sonstige']
const TEXT = {
  'HU+AU': 'Hauptuntersuchung (HU) inkl. Abgasuntersuchung (AU)',
  HU: 'Hauptuntersuchung (HU) nach § 29 StVZO',
  AU: 'Abgasuntersuchung (AU)',
  Nachprüfung: 'Nachprüfung zur Hauptuntersuchung',
  Sonstige: 'Fahrzeugprüfung',
}
const normKz = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '')
const plusMonate = (iso, m) => { const d = new Date(iso + 'T00:00:00'); d.setMonth(d.getMonth() + m); return isoDatum(d) }
const OFFEN = ['angenommen', 'in_arbeit', 'fertig']

export default function HuAbrechnung() {
  const nav = useNavigate()
  const dialog = useDialog()
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  const [kopf, setKopf] = useState(null)
  const [zeilen, setZeilen] = useState(null)
  const [mitWE, setMitWE] = useState(true)
  const [tick, setTick] = useState(0)
  const dateiRef = useRef()
  const aufschlag = Number(firma?.hu_aufschlag_prozent ?? 20)

  const historie = useLoad(() => q(supabase.from('hu_pruefung').select('*, kunde(anzeigename), auftrag(auftragsnr, status)')
    .order('erstellt_am', { ascending: false }).limit(100)), [tick])

  /** Ausgelesene Daten mit Fahrzeugen, offenen Aufträgen und früheren Abrechnungen abgleichen */
  const abgleichen = async (daten) => {
    const [fz, auftraege, frueher] = await Promise.all([
      q(supabase.from('fahrzeug').select('id, kennzeichen, fin, marke, modell, naechste_hu, kunde_id, kunde(anzeigename, kundennr)').limit(50000)),
      q(supabase.from('auftrag').select('id, auftragsnr, status, fahrzeug_id').in('status', OFFEN)),
      q(supabase.from('hu_pruefung').select('pruefdatum, kennzeichen, fin, pruefart, sammelrechnung_nr, pruefstelle')),
    ])
    setKopf({ pruefstelle: daten.pruefstelle || '', rechnungsnr: daten.rechnungsnr || '', datum: daten.datum || isoDatum(), netto: daten.netto, ust: daten.ust, brutto: daten.brutto })
    setZeilen((daten.pruefungen || []).map((p, i) => {
      const f = fz.find((x) => (p.fin && x.fin === p.fin) || (p.kennzeichen && normKz(x.kennzeichen) === normKz(p.kennzeichen))) || null
      const a = f ? auftraege.find((x) => x.fahrzeug_id === f.id) : null
      const ek = round2(Number(p.netto) || 0)
      const art = PRUEFARTEN.includes(p.pruefart) ? p.pruefart : 'Sonstige'
      const schon = frueher.some((h) => h.pruefdatum === p.datum && h.pruefart === art &&
        ((p.kennzeichen && normKz(h.kennzeichen) === normKz(p.kennzeichen)) || (p.fin && h.fin === p.fin)))
      return {
        i, datum: p.datum || daten.datum || isoDatum(), kennzeichen: p.kennzeichen || f?.kennzeichen || '', fin: p.fin || null,
        pruefart: art, bericht_nr: p.bericht_nr || '', fahrzeugText: p.fahrzeug, ek, vk: round2(ek * (1 + aufschlag / 100)),
        fahrzeug: f, auftrag: a, ziel: schon ? 'nicht' : f ? (a ? 'auftrag' : 'neu') : 'zuordnen',
        naechste_hu: art.startsWith('HU') ? plusMonate(p.datum || isoDatum(), 24) : '', schon, an: !schon,
      }
    }))
  }

  const pdfLesen = (datei) => run(async () => {
    if (demoMode) throw new Error('Das Auslesen per Claude braucht Supabase. In der Demo: „Beispiel-Sammelrechnung testen“.')
    const bytes = new Uint8Array(await datei.arrayBuffer())
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const { data, error } = await supabase.functions.invoke('lieferschein-lesen', { body: { datei_base64: btoa(bin), media_type: datei.type || 'application/pdf', modus: 'hu' } })
    if (error || data?.error) throw new Error('Auslesen fehlgeschlagen: ' + (data?.error || error.message) + ' – ist die Funktion „lieferschein-lesen“ eingerichtet?')
    if (!data?.pruefungen?.length) throw new Error('Keine Prüfungen in der Rechnung erkannt.')
    await abgleichen(data)
  })

  const beispiel = () => run(async () => {
    // bevorzugt die Musterfälle von heute (offene Aufträge), sonst irgendwelche Fahrzeuge
    let fz = await q(supabase.from('fahrzeug').select('kennzeichen, fin').in('kennzeichen', ['RO-MM 123', 'RO-AB 456', 'RO-BM 789']))
    if (fz.length < 3) fz = await q(supabase.from('fahrzeug').select('kennzeichen, fin').limit(3))
    const d = (n) => isoDatum(new Date(Date.now() - n * 86400000))
    await abgleichen({
      pruefstelle: 'DEKRA', rechnungsnr: `SR-${Date.now().toString().slice(-6)}`, datum: d(0), netto: 0,
      pruefungen: [
        ...fz.map((f, i) => ({ datum: d(3 + i), kennzeichen: f.kennzeichen, pruefart: i === 2 ? 'HU' : 'HU+AU', bericht_nr: `PB-${4711 + i}`, netto: i === 2 ? 98.5 : 121.85 })),
        { datum: d(2), kennzeichen: 'RO-ZZ 999', pruefart: 'HU+AU', bericht_nr: 'PB-4799', fahrzeug: 'Opel Corsa', netto: 121.85 },
      ],
    })
  })

  const upd = (i, w) => setZeilen((z) => z.map((x) => (x.i === i ? { ...x, ...w } : x)))

  const aufschlagSpeichern = (wert) => run(async () => {
    const v = Number(String(wert).replace(',', '.'))
    if (Number.isNaN(v) || v < 0) throw new Error('Ungültiger Aufschlag')
    await q(supabase.from('firma').update({ hu_aufschlag_prozent: v }).eq('id', 1))
    await reloadFirma()
    if (zeilen) setZeilen((z) => z.map((x) => ({ ...x, vk: round2(x.ek * (1 + v / 100)) })))
  }, 'Aufschlag gespeichert')

  const aktiv = (zeilen || []).filter((z) => z.an)
  const summeEk = round2((zeilen || []).reduce((s, z) => s + z.ek, 0))
  const summeVk = round2(aktiv.filter((z) => z.ziel !== 'nicht').reduce((s, z) => s + z.vk, 0))
  const offenZuordnen = aktiv.filter((z) => z.ziel === 'zuordnen').length

  const uebernehmen = async () => {
    if (offenZuordnen) return run(async () => { throw new Error(`${offenZuordnen} Prüfung(en) ohne Fahrzeug – bitte zuordnen oder „nicht berechnen“ wählen.`) })
    const berechnen = aktiv.filter((z) => z.ziel !== 'nicht')
    if (!(await dialog.confirm(`${berechnen.length} Prüfungen mit zusammen ${eur(summeVk)} netto an die Kunden berechnen${mitWE ? ' und die Sammelrechnung als Lieferantenrechnung buchen' : ''}?`, { ok: 'Übernehmen', title: 'HU-Abrechnung' }))) return false
    run(async () => {
      let hu = (await q(supabase.from('artikel').select('*').eq('artikelnr', 'HU').limit(1)))[0]
      if (!hu) hu = await q(supabase.from('artikel').insert({ artikelnr: 'HU', bezeichnung: 'HU/AU (Prüforganisation)', kategorie: 'fremdleistung', einheit: 'pausch.', ek_netto: 0, ust_satz: 19 }).select().single())

      // 1. Sammelrechnung als Lieferantenrechnung
      let weId = null
      if (mitWE) {
        const name = kopf.pruefstelle || 'Prüforganisation'
        let lief = (await q(supabase.from('lieferant').select('*').ilike('name', name).limit(1)))[0]
        if (!lief) lief = await q(supabase.from('lieferant').insert({ name, notiz: 'Automatisch aus HU-Abrechnung' }).select().single())
        const netto = kopf.netto ? Number(kopf.netto) : summeEk
        const we = await q(supabase.from('wareneingang').insert({
          lieferant_id: lief.id, rechnung_lieferant_nr: kopf.rechnungsnr || null, datum: kopf.datum,
          beleg_netto: netto, beleg_ust: kopf.ust ? Number(kopf.ust) : round2(netto * 0.19), beleg_brutto: kopf.brutto ? Number(kopf.brutto) : round2(netto * 1.19),
          notiz: `HU-Sammelrechnung ${name} (${zeilen.length} Prüfungen)`,
        }).select().single())
        await q(supabase.from('wareneingang_position').insert(zeilen.map((z, n) => ({
          wareneingang_id: we.id, pos: n + 1, artikel_id: hu.id, menge: 1, ek_netto: z.ek, bemerkung: `${z.pruefart} ${z.kennzeichen} ${datum(z.datum)}`,
        }))))
        await rpc('wareneingang_buchen', { p_id: we.id })
        weId = we.id
      }

      // 2. Je Prüfung: an Auftrag hängen oder neuen Auftrag anlegen
      for (const z of aktiv) {
        let auftragId = null
        if (z.ziel === 'auftrag' || z.ziel === 'neu') {
          auftragId = z.ziel === 'auftrag' ? z.auftrag.id : (await q(supabase.from('auftrag').insert({
            kunde_id: z.fahrzeug.kunde_id, fahrzeug_id: z.fahrzeug.id, status: 'fertig', fertig_am: new Date().toISOString(),
            kundenwunsch: `${z.pruefart} am ${datum(z.datum)}`,
          }).select().single())).id
          const vorhanden = await q(supabase.from('auftragsposition').select('pos').eq('auftrag_id', auftragId))
          const pos = vorhanden.length ? Math.max(...vorhanden.map((p) => p.pos)) + 1 : 1
          await q(supabase.from('auftragsposition').insert({
            auftrag_id: auftragId, pos, artikel_id: hu.id, menge: 1, einheit: 'pausch.', einzelpreis_netto: z.vk, ek_netto: z.ek, ust_satz: 19,
            bezeichnung: `${TEXT[z.pruefart]} – ${kopf.pruefstelle || 'Prüforganisation'}, ${datum(z.datum)}${z.bericht_nr ? `, Prüfbericht ${z.bericht_nr}` : ''}`,
          }))
        }
        if (z.fahrzeug && z.naechste_hu && (!z.fahrzeug.naechste_hu || z.naechste_hu > z.fahrzeug.naechste_hu)) {
          await q(supabase.from('fahrzeug').update({ naechste_hu: z.naechste_hu }).eq('id', z.fahrzeug.id))
        }
        await q(supabase.from('hu_pruefung').insert({
          pruefstelle: kopf.pruefstelle || null, sammelrechnung_nr: kopf.rechnungsnr || null, pruefdatum: z.datum,
          kennzeichen: z.kennzeichen || null, fin: z.fin, pruefart: z.pruefart, bericht_nr: z.bericht_nr || null,
          ek_netto: z.ek, vk_netto: z.ziel === 'nicht' ? null : z.vk, fahrzeug_id: z.fahrzeug?.id || null, kunde_id: z.fahrzeug?.kunde_id || null,
          auftrag_id: auftragId, wareneingang_id: weId, status: z.ziel === 'nicht' ? 'nicht_berechnen' : 'berechnet',
        }))
      }
      setZeilen(null); setKopf(null); setTick((t) => t + 1)
    }, 'HU-Abrechnung übernommen – die Positionen stehen in den Aufträgen')
  }

  return (
    <Page title="HU-Abrechnung" sub="Sammelrechnung von DEKRA, GTÜ, TÜV oder KÜS einlesen und die Prüfungen an die Kunden weiterberechnen"
      actions={!zeilen && <>
        {demoMode && <Btn onClick={beispiel} disabled={busy}>Beispiel-Sammelrechnung testen</Btn>}
        <Btn variant="primary" onClick={() => dateiRef.current?.click()} disabled={busy}>Sammelrechnung einlesen (PDF)</Btn>
        <input ref={dateiRef} type="file" accept="application/pdf,image/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) pdfLesen(f) }} />
      </>}>
      <Card>
        <div className="form" style={{ alignItems: 'end' }}>
          <Field label="Aufschlag auf den Prüfpreis (%)" hint={`Beispiel: 100,00 € EK → ${eur(100 * (1 + aufschlag / 100))} VK netto`}>
            <input defaultValue={aufschlag} key={aufschlag} inputMode="decimal" onBlur={(e) => Number(e.target.value.replace(',', '.')) !== aufschlag && aufschlagSpeichern(e.target.value)} />
          </Field>
        </div>
      </Card>

      {busy && !zeilen && <div className="laden">Lese Sammelrechnung …</div>}

      {zeilen && (
        <Card title={`Sammelrechnung ${kopf.pruefstelle} ${kopf.rechnungsnr}`.trim()} actions={<Btn onClick={() => { setZeilen(null); setKopf(null) }}>Verwerfen</Btn>}>
          <div className="stats">
            <Stat label="Prüfungen" value={zeilen.length} sub={`${zeilen.filter((z) => z.fahrzeug).length} Fahrzeuge erkannt`} />
            <Stat label="Einkauf netto" value={eur(summeEk)} sub={kopf.netto && Math.abs(Number(kopf.netto) - summeEk) > 0.02 ? `⚠ Rechnung sagt ${eur(kopf.netto)}` : kopf.netto ? '✔ stimmt mit Rechnung' : ''} />
            <Stat label="An Kunden netto" value={eur(summeVk)} />
            <Stat label="Dein Aufschlag" value={eur(summeVk - round2(aktiv.filter((z) => z.ziel !== 'nicht').reduce((s, z) => s + z.ek, 0)))} color="gut" />
          </div>
          {offenZuordnen > 0 && <div className="hinweis">{offenZuordnen} Prüfung(en) konnten keinem Fahrzeug zugeordnet werden. Fahrzeug suchen oder „nicht berechnen“ wählen.</div>}
          <Table rows={zeilen} cols={[
            { key: 'an', label: '', render: (z) => <input type="checkbox" aria-label={`Prüfung ${z.i + 1} übernehmen`} checked={z.an} onChange={(e) => upd(z.i, { an: e.target.checked })} style={{ width: 18 }} /> },
            { key: 'datum', label: 'Datum', render: (z) => <input type="date" value={z.datum} onChange={(e) => upd(z.i, { datum: e.target.value })} style={{ width: 140 }} /> },
            { key: 'kz', label: 'Fahrzeug / Kunde', render: (z) => (
              <div style={{ minWidth: 240 }}>
                <b>{z.kennzeichen || z.fin}</b>{z.fahrzeugText && <span className="muted"> · {z.fahrzeugText}</span>}
                {z.schon && <div><Badge color="rot">bereits abgerechnet</Badge></div>}
                {z.fahrzeug
                  ? <div className="muted" style={{ fontSize: '.85rem' }}>{z.fahrzeug.kunde?.anzeigename} · {[z.fahrzeug.marke, z.fahrzeug.modell].filter(Boolean).join(' ')}</div>
                  : <SearchSelect label="" placeholder="Fahrzeug suchen (Kennzeichen) …" search={sucheFahrzeuge}
                      render={(f) => `${fahrzeugText(f)} · ${f.kunde?.anzeigename || ''}`}
                      onSelect={(f) => upd(z.i, { fahrzeug: f, ziel: 'neu' })} />}
              </div>) },
            { key: 'art', label: 'Prüfung', render: (z) => (
              <select aria-label={`Prüfart ${z.i + 1}`} value={z.pruefart} onChange={(e) => upd(z.i, { pruefart: e.target.value, naechste_hu: e.target.value.startsWith('HU') ? plusMonate(z.datum, 24) : '' })} style={{ width: 130 }}>
                {PRUEFARTEN.map((p) => <option key={p}>{p}</option>)}
              </select>) },
            { key: 'ek', label: 'EK netto', align: 'r', render: (z) => <input defaultValue={z.ek} key={`ek${z.i}${z.ek}`} inputMode="decimal" style={{ width: 85, textAlign: 'right' }}
                onBlur={(e) => { const v = round2(Number(e.target.value.replace(',', '.')) || 0); upd(z.i, { ek: v, vk: round2(v * (1 + aufschlag / 100)) }) }} /> },
            { key: 'vk', label: 'VK netto', align: 'r', render: (z) => <input defaultValue={z.vk} key={`vk${z.i}${z.vk}`} inputMode="decimal" style={{ width: 85, textAlign: 'right' }}
                onBlur={(e) => upd(z.i, { vk: round2(Number(e.target.value.replace(',', '.')) || 0) })} /> },
            { key: 'ziel', label: 'Berechnen', render: (z) => (
              <select aria-label={`Ziel ${z.i + 1}`} value={z.ziel} onChange={(e) => upd(z.i, { ziel: e.target.value })} style={{ width: 200 }}>
                {z.auftrag && <option value="auftrag">an Auftrag {z.auftrag.auftragsnr}</option>}
                {z.fahrzeug && <option value="neu">neuer Auftrag</option>}
                {!z.fahrzeug && <option value="zuordnen">– Fahrzeug fehlt –</option>}
                <option value="nicht">nicht berechnen</option>
              </select>) },
            { key: 'hu', label: 'Nächste HU', render: (z) => <input type="date" value={z.naechste_hu} onChange={(e) => upd(z.i, { naechste_hu: e.target.value })} style={{ width: 140 }} disabled={!z.fahrzeug} /> },
          ]} />
          <label className="field check" style={{ padding: '12px 0 0' }}>
            <input type="checkbox" checked={mitWE} onChange={() => setMitWE(!mitWE)} />
            <span>Sammelrechnung als Lieferantenrechnung buchen (für Bankabgleich und DATEV)</span>
          </label>
          <div className="actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <Btn variant="primary" onClick={uebernehmen} disabled={busy || !aktiv.length}>Übernehmen</Btn>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>Die Prüfungen landen als Position im offenen Auftrag des Fahrzeugs (oder in einem neuen Auftrag). Von dort normal „Rechnung erstellen“. Der HU-Termin am Fahrzeug wird fortgeschrieben.</p>
        </Card>
      )}

      <Card title="Abgerechnete Prüfungen">
        <Loading state={historie} />
        <Table rows={historie.data} empty="Noch keine HU-Abrechnung" onRow={(h) => h.auftrag_id && nav(`/auftraege/${h.auftrag_id}`)} cols={[
          { key: 'pruefdatum', label: 'Datum', render: (h) => datum(h.pruefdatum) },
          { key: 'kennzeichen', label: 'Kennzeichen' },
          { key: 'kunde', label: 'Kunde', render: (h) => h.kunde?.anzeigename },
          { key: 'pruefart', label: 'Prüfung' },
          { key: 'pruefstelle', label: 'Prüfstelle', render: (h) => `${h.pruefstelle || ''} ${h.sammelrechnung_nr || ''}` },
          { key: 'ek', label: 'EK', align: 'r', render: (h) => eur(h.ek_netto) },
          { key: 'vk', label: 'VK', align: 'r', render: (h) => h.vk_netto != null ? eur(h.vk_netto) : '–' },
          { key: 'status', label: 'Status', render: (h) => h.status === 'nicht_berechnen' ? <Badge>nicht berechnet</Badge>
            : <Badge color={h.auftrag?.status === 'abgerechnet' ? 'gruen' : 'gelb'}>{h.auftrag?.status === 'abgerechnet' ? 'abgerechnet' : `in ${h.auftrag?.auftragsnr || 'Auftrag'}`}</Badge> },
        ]} />
      </Card>
    </Page>
  )
}
