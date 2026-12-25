import { useState } from 'react'
import JSZip from 'jszip'
import { supabase, q } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, Loading, Page, Stat, Table, useAction, useLoad } from '../ui'
import { useAendern } from '../useAendern'
import { Ungespeichert, useMerkForm } from '../useMerkForm'
import { ganzeZahl } from '../lib/zahl'
import { datum, datumZeit, download, eur, isoDatum } from '../lib/format'
import { falls } from '../lib/ladefehler'
import { KONTO_BESCHRIFTUNG, STANDARDKONTEN, ansi, buchungen, buchungsstapelCsv, debitor, debitorenCsv, eingangsGruppen, konten, pruefeDatei } from '../lib/datev'
import { rechnungsDaten } from '../lib/rechnungsdaten'
import { ustSaetze } from '../lib/steuer'
import { xrechnungFehlend, xrechnungXml } from '../lib/xrechnung'
import { pdfBytes } from './Rechnungen'
import { monatPlus, monatsende } from '../lib/monat'

const vormonat = () => monatPlus(isoDatum().slice(0, 7), -1)

async function ladeDaten(von, bis, mit) {
  const rechnungen = await q(supabase.from('rechnung').select('*').eq('status', 'festgeschrieben')
    .gte('rechnungsdatum', von).lte('rechnungsdatum', bis).order('kette_nr'))
  let zahlungen = []
  if (mit.zahlungen) {
    zahlungen = await q(supabase.from('zahlung').select('*, rechnung(rechnungsnr, kunde_snapshot)').gte('datum', von).lte('datum', bis).order('id'))
  }
  let eingang = []
  if (mit.eingang) {
    const we = await q(supabase.from('wareneingang').select('id, datum, rechnung_lieferant_nr, beleg_brutto, beleg_netto, lieferant(name)')
      .eq('status', 'gebucht').gte('datum', von).lte('datum', bis).not('rechnung_lieferant_nr', 'is', null))
    const pos = we.length ? await q(supabase.from('wareneingang_position').select('wareneingang_id, menge, ek_netto, artikel(ust_satz)').in('wareneingang_id', we.map((w) => w.id))) : []
    eingang = we.map((w) => {
      const zeile = { ...w, lieferant: w.lieferant?.name }
      return { ...zeile, ...eingangsGruppen(zeile, pos.filter((x) => x.wareneingang_id === w.id).map((p) => ({ ...p, satz: p.artikel?.ust_satz }))) }
    })
  }
  return { rechnungen, zahlungen, eingang }
}

export default function Steuerberater() {
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  const [monat, setMonat] = useState(vormonat())
  const [eigen, setEigen] = useState(false)
  const [von, setVon] = useState(`${vormonat()}-01`)
  const [bis, setBis] = useState(monatsende(vormonat()))
  const [mit, setMit] = useState({ rechnungen: true, debitoren: true, belege: true, zahlungen: false, eingang: false })
  const [historieTick, setHistorieTick] = useState(0)
  const zVon = eigen ? von : `${monat}-01`
  const zBis = eigen ? bis : monatsende(monat)

  const holen = async () => {
    const d = await ladeDaten(zVon, zBis, mit)
    const b = buchungen({ firma, rechnungen: mit.rechnungen ? d.rechnungen : [], zahlungen: d.zahlungen, eingang: d.eingang })
    const frueher = await falls(q(supabase.from('datev_export').select('*').lte('datum_von', zBis).gte('datum_bis', zVon)), [])   // sonst fehlt die Warnung vor doppeltem Export
    return { ...d, ...b, frueher }
  }
  const vorschau = useLoad(holen, [zVon, zBis, mit.zahlungen, mit.eingang, mit.rechnungen, firma?.datev_kontenrahmen, firma?.datev_debitoren, JSON.stringify(firma?.datev_konten)])
  const v = vorschau.data

  const exportieren = () => run(async () => {
    // Seite stand länger offen: Neue Rechnungen oder ein Export vom anderen Gerät dürfen nicht untergehen
    const jetzt = await holen(), stand = (d) => JSON.stringify([d.buchungen, d.warnungen, d.frueher.map((f) => f.id)])
    if (stand(jetzt) !== stand(v)) { vorschau.reload(); throw new Error('Seit dem Öffnen der Seite hat sich etwas geändert (neue Buchung oder anderer Export). Die Vorschau ist jetzt aktuell, bitte ansehen und noch einmal herunterladen.') }
    const name = `${zVon}_${zBis}`
    const zip = new JSZip()
    const inhalt = []
    const csv = buchungsstapelCsv({ firma, von: zVon, bis: zBis, buchungen: v.buchungen, bezeichnung: `Werkstatt ${zVon.slice(0, 7)}` })
    pruefeDatei(csv)
    zip.file(`EXTF_Buchungsstapel_${name}.csv`, ansi(csv))
    if (mit.rechnungen) inhalt.push('ausgangsrechnungen')
    if (mit.zahlungen) inhalt.push('zahlungen')
    if (mit.eingang) inhalt.push('eingangsrechnungen')

    if (mit.debitoren && firma.datev_debitoren !== 'sammel' && v.rechnungen.length) {
      const ids = [...new Set(v.rechnungen.map((r) => r.kunde_id))]
      const kunden = await q(supabase.from('kunde').select('*').in('id', ids))
      const dcsv = debitorenCsv({ firma, kunden, von: zVon, bis: zBis })
      pruefeDatei(dcsv)
      zip.file(`EXTF_Debitoren_${name}.csv`, ansi(dcsv))
      inhalt.push('debitoren')
    }

    if (mit.belege && v.rechnungen.length) {
      const ids = v.rechnungen.map((r) => r.id)
      const pos = await q(supabase.from('rechnungsposition').select('*, artikel(artikelnr)').in('rechnung_id', ids))
      const originalIds = v.rechnungen.filter((r) => r.storno_von_id).map((r) => r.storno_von_id)
      const originale = originalIds.length ? await q(supabase.from('rechnung').select('id, rechnungsnr, rechnungsdatum').in('id', originalIds)) : []
      for (const r of v.rechnungen) {
        const d = rechnungsDaten(r, pos.filter((p) => p.rechnung_id === r.id).map((p) => ({ ...p, artikelnr: p.artikel?.artikelnr })),
          { original: originale.find((o) => o.id === r.storno_von_id) })
        zip.file(`Belege/${r.rechnungsnr}.pdf`, await pdfBytes(r, d))
        if (!xrechnungFehlend(d).length) zip.file(`Belege/${r.rechnungsnr}_xrechnung.xml`, xrechnungXml(d))
      }
      inhalt.push('belege')
    }

    const summe = v.buchungen.filter((b) => b.art === 'rechnung').reduce((s, b) => s + b.brutto, 0)
    zip.file('LIESMICH.txt', ansi([
      `DATEV-Export ${firma.name}`,
      `Zeitraum: ${datum(zVon)} bis ${datum(zBis)}`,
      `Berater ${firma.datev_beraternummer} / Mandant ${firma.datev_mandantennummer}, SKR ${firma.datev_kontenrahmen}`,
      '',
      `Buchungen: ${v.buchungen.length} (Ausgangsrechnungen brutto: ${eur(summe)})`,
      `Rechnungen: ${v.rechnungen.map((r) => r.rechnungsnr).join(', ') || '–'}`,
      '',
      'Inhalt:',
      '- EXTF_Buchungsstapel_*.csv: Buchungsstapel im DATEV-Format (Import über Stapelverarbeitung > ASCII-Daten / DATEV-Format)',
      inhalt.includes('debitoren') ? '- EXTF_Debitoren_*.csv: Debitoren-Stammdaten (Personenkonten)' : null,
      inhalt.includes('belege') ? '- Belege/: Rechnungs-PDFs, bei Geschäftskunden zusätzlich die E-Rechnung (XRechnung)' : null,
      '',
      'Die Buchungen sind NICHT festgeschrieben (Feld Festschreibung = 0).',
      ...(v.warnungen.length ? ['', 'Hinweise:', ...v.warnungen.map((w) => `- ${w}`)] : []),
    ].filter((x) => x !== null).join('\r\n')))

    const datei = `DATEV_${firma.name.replace(/[^A-Za-z0-9]+/g, '_')}_${name}.zip`
    const paket = await zip.generateAsync({ type: 'blob' })
    // Erst vermerken, dann herunterladen: Ohne Vermerk fehlte beim nächsten Mal die Warnung vor doppeltem Buchen
    await q(supabase.from('datev_export').insert({
      datum_von: zVon, datum_bis: zBis, inhalt, anzahl_buchungen: v.buchungen.length, summe_umsatz: summe,
      rechnungen: v.rechnungen.map((r) => r.rechnungsnr), datei,
    }))
    vorschau.reload()
    setHistorieTick((t) => t + 1)
    await download(paket, datei)
  }, 'DATEV-Paket erstellt')

  if (!firma) return null
  const fehlt = !firma.datev_beraternummer || !firma.datev_mandantennummer
  const toggle = (k) => setMit((x) => ({ ...x, [k]: !x[k] }))

  return (
    <Page title="Steuerberater" sub="DATEV-Export: Buchungsstapel, Debitoren und Belege in einem Paket">
      <DatevEinstellungen firma={firma} reloadFirma={reloadFirma} />

      <Card title="Export">
        {fehlt && <div className="hinweis">Bitte zuerst Berater- und Mandantennummer eintragen (oben). Die bekommst du von deinem Steuerberater.</div>}
        <div className="form">
          {!eigen
            ? <Field label="Monat"><input type="month" value={monat} onChange={(e) => setMonat(e.target.value)} /></Field>
            : <>
                <Field label="Von"><input type="date" value={von} onChange={(e) => setVon(e.target.value)} /></Field>
                <Field label="Bis"><input type="date" value={bis} onChange={(e) => setBis(e.target.value)} /></Field>
              </>}
          <label className="field check"><input type="checkbox" checked={eigen} onChange={() => setEigen(!eigen)} /><span>Eigener Zeitraum (z. B. Quartal)</span></label>
        </div>
        <div style={{ display: 'grid', gap: 6, margin: '14px 0' }}>
          <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={mit.rechnungen} onChange={() => toggle('rechnungen')} /><span>Ausgangsrechnungen buchen (Debitor an Erlöse)</span></label>
          <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={mit.debitoren && firma.datev_debitoren !== 'sammel'} disabled={firma.datev_debitoren === 'sammel'} onChange={() => toggle('debitoren')} /><span>Debitoren-Stammdaten (Namen und Adressen der Kunden)</span></label>
          <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={mit.belege} onChange={() => toggle('belege')} /><span>Belege: Rechnungs-PDFs und E-Rechnungen</span></label>
          <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={mit.zahlungen} onChange={() => toggle('zahlungen')} /><span>Zahlungseingänge buchen <span className="muted">– nur wenn dein Steuerberater KEINE Bankdaten direkt von der Bank bezieht, sonst wird doppelt gebucht</span></span></label>
          <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={mit.eingang} onChange={() => toggle('eingang')} /><span>Lieferantenrechnungen buchen (Wareneingang an Sammelkreditor) <span className="muted">– nur nach Absprache, meist bucht der Steuerberater Eingangsbelege selbst</span></span></label>
        </div>

        <Loading state={vorschau} />
        {v && <>
          {v.frueher.length > 0 && (
            <div className="hinweis">Achtung: Für diesen Zeitraum wurde bereits exportiert ({v.frueher.map((f) => `${datumZeit(f.erstellt_am)} von ${f.erstellt_von}`).join('; ')}). Ein zweiter Import beim Steuerberater bucht doppelt – nur nach Rücksprache erneut senden.</div>
          )}
          {v.warnungen.map((w) => <div key={w} className="hinweis">{w}</div>)}
          <div className="stats">
            <Stat label="Buchungen" value={v.buchungen.length} />
            <Stat label="Rechnungen" value={v.rechnungen.length} sub={eur(v.buchungen.filter((b) => b.art === 'rechnung').reduce((s, b) => s + b.brutto, 0)) + ' brutto'} />
            {mit.zahlungen && <Stat label="Zahlungen" value={v.zahlungen.length} />}
            {mit.eingang && <Stat label="Lieferantenrechnungen" value={v.eingang.length} />}
          </div>
          <Table key={zVon + zBis} kurz={15} rows={v.buchungen.map((b, i) => ({ ...b, id: i }))} empty="Keine Buchungen in diesem Zeitraum" cols={[
            { key: 'belegdatum', handy: 'weg', label: 'Datum', render: (b) => datum(b.belegdatum) },
            { key: 'belegfeld1', handy: 'l2', label: 'Beleg', render: (b) => <><span className="mono">{b.belegfeld1}</span><span className="nur-handy"> · {datum(b.belegdatum)}</span></> },
            { key: 'text', handy: 'l1', label: 'Buchungstext' },
            { key: 'konto', handy: 'r2', label: 'Konto', align: 'r', render: (b) => <span className="mono">{b.konto}<span className="nur-handy"> {b.sh} / {b.gegenkonto}</span></span> },
            { key: 'sh', handy: 'weg', label: 'S/H', align: 'c' },
            { key: 'gegenkonto', handy: 'weg', label: 'Gegenkonto', align: 'r', render: (b) => <span className="mono">{b.gegenkonto}</span> },
            { key: 'umsatz', handy: 'r1', label: 'Betrag', align: 'r', render: (b) => eur(b.umsatz) },
          ]} />
          <div className="actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <Btn variant="primary" onClick={exportieren} disabled={busy || fehlt || !v.buchungen.length}>{busy ? 'Erstelle Paket …' : 'DATEV-Paket herunterladen (ZIP)'}</Btn>
          </div>
        </>}
      </Card>
      <Historie tick={historieTick} />
      <p className="muted">
        Tipp: Lass deinen Steuerberater den ersten Export in eine Test-Kanzlei bzw. einen Testmandanten einlesen und die Konten bestätigen.
        Die Datei ist nicht festgeschrieben – das Festschreiben übernimmt die Kanzlei.
      </p>
    </Page>
  )
}

function DatevEinstellungen({ firma, reloadFirma }) {
  const [run, busy] = useAction()
  const merk = useMerkForm('datev', {
    datev_beraternummer: firma.datev_beraternummer ?? '',
    datev_mandantennummer: firma.datev_mandantennummer ?? '',
    datev_kontenrahmen: firma.datev_kontenrahmen || '03',
    datev_sachkontenlaenge: firma.datev_sachkontenlaenge || 4,
    datev_wj_beginn_monat: firma.datev_wj_beginn_monat || 1,
    datev_debitoren: firma.datev_debitoren || 'einzeln',
    datev_konten: firma.datev_konten || {},
  })
  const { f, set, setF } = merk
  const aendern = useAendern({ ...firma, ...merk.alt })
  const std = STANDARDKONTEN[f.datev_kontenrahmen]
  const kontenAktuell = { ...std, ...f.datev_konten }
  const kontoFelder = [...new Set([...Object.keys(std), 'altteil', ...ustSaetze(firma).map((s) => `erloes${s}`)])]

  const speichern = () => run(async () => {
    const abweichend = {}
    for (const [k, val] of Object.entries(f.datev_konten)) {
      const nr = ganzeZahl(val, `Konto „${KONTO_BESCHRIFTUNG[k] || `Erlöse ${k.slice(6)} %`}“`, 1, 99999999)
      if (nr !== null && nr !== std[k]) abweichend[k] = nr
    }
    if (!(await aendern('firma', {
      datev_beraternummer: ganzeZahl(f.datev_beraternummer, 'Beraternummer', 1001, 9999999),
      datev_mandantennummer: ganzeZahl(f.datev_mandantennummer, 'Mandantennummer', 1, 99999),
      datev_kontenrahmen: f.datev_kontenrahmen,
      datev_sachkontenlaenge: Number(f.datev_sachkontenlaenge),
      datev_wj_beginn_monat: Number(f.datev_wj_beginn_monat),
      datev_debitoren: f.datev_debitoren,
      datev_konten: abweichend,
    }))) return false
    await reloadFirma()   // erst die neuen Werte, dann „gespeichert“: Sonst zeigt schnelles Zurückkommen die alten
    merk.gespeichert(f)
  }, 'DATEV-Einstellungen gespeichert')

  const beispielDebitor = (() => { try { return debitor({ kundennr: 'K00001' }, { ...firma, ...f }) } catch { return '–' } })()

  return (
    <Card title="DATEV-Einstellungen" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
      <Ungespeichert {...merk} speichern={speichern} busy={busy} />
      <div className="form">
        <Field label="Beraternummer"><input inputMode="numeric" value={f.datev_beraternummer} onChange={set('datev_beraternummer')} placeholder="z. B. 29098" /></Field>
        <Field label="Mandantennummer"><input inputMode="numeric" value={f.datev_mandantennummer} onChange={set('datev_mandantennummer')} placeholder="z. B. 55003" /></Field>
        <Field label="Kontenrahmen">
          <select value={f.datev_kontenrahmen} onChange={(e) => setF((x) => ({ ...x, datev_kontenrahmen: e.target.value, datev_konten: {} }))}>
            <option value="03">SKR 03</option><option value="04">SKR 04</option>
          </select>
        </Field>
        <Field label="Sachkontenlänge"><select value={f.datev_sachkontenlaenge} onChange={set('datev_sachkontenlaenge')}>{[4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></Field>
        <Field label="Wirtschaftsjahr beginnt im"><select value={f.datev_wj_beginn_monat} onChange={set('datev_wj_beginn_monat')}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Date(2000, i, 1).toLocaleDateString('de-DE', { month: 'long' })}</option>)}</select></Field>
        <Field label="Debitoren">
          <select value={f.datev_debitoren} onChange={set('datev_debitoren')}>
            <option value="einzeln">Ein Debitor je Kunde (K00001 → {beispielDebitor})</option>
            <option value="sammel">Ein Sammeldebitor für alle</option>
          </select>
        </Field>
      </div>
      <details style={{ marginTop: 14 }}>
        <summary style={{ cursor: 'pointer' }}>Konten ({f.datev_kontenrahmen === '03' ? 'SKR 03' : 'SKR 04'}) – Standard, bei Bedarf mit dem Steuerberater anpassen</summary>
        <div className="form" style={{ marginTop: 10 }}>
          {kontoFelder.map((k) => (
            <Field key={k} label={KONTO_BESCHRIFTUNG[k] || `Erlöse ${k.slice(6)} % USt`}>
              <input inputMode="numeric" value={kontenAktuell[k] ?? ''} onChange={(e) => setF((x) => ({ ...x, datev_konten: { ...x.datev_konten, [k]: e.target.value } }))} />
            </Field>
          ))}
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>Erlös- und Wareneingangskonten sind DATEV-Automatikkonten, die Umsatz- bzw. Vorsteuer selbst errechnen. Deshalb wird kein Steuerschlüssel mitgegeben. Aktuell aktiv: {Object.entries(konten({ ...firma, ...f, datev_konten: f.datev_konten })).map(([k, n]) => `${KONTO_BESCHRIFTUNG[k].split(' ')[0]} ${n}`).slice(0, 3).join(', ')} …</p>
      </details>
    </Card>
  )
}

function Historie({ tick }) {
  const state = useLoad(() => q(supabase.from('datev_export').select('*').order('id', { ascending: false }).limit(50)), [tick])
  if (!state.data?.length) return null
  return (
    <Card title="Bisherige Exporte">
      <Table kurz={10} rows={state.data} cols={[
        { key: 'erstellt_am', label: 'Erstellt', render: (e) => datumZeit(e.erstellt_am) },
        { key: 'zeitraum', label: 'Zeitraum', render: (e) => `${datum(e.datum_von)} – ${datum(e.datum_bis)}` },
        { key: 'inhalt', label: 'Inhalt', render: (e) => e.inhalt.map((i) => <Badge key={i}>{i}</Badge>) },
        { key: 'anzahl_buchungen', label: 'Buchungen', align: 'r' },
        { key: 'summe_umsatz', label: 'Umsatz brutto', align: 'r', render: (e) => eur(e.summe_umsatz) },
        { key: 'erstellt_von', label: 'Von' },
      ]} />
    </Card>
  )
}
