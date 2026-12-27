import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Btn, Card, Kennzeichen, Loading, Modal, Page, useAction, useLoad } from '../ui'
import { download, uhr } from '../lib/format'
import { kapitelListe } from '../lib/speisekarte-liste'
import { autoName, useScan } from '../ScanAnbieter'
import { karteLaden } from '../ZusatzKarte'
import Auswahl, { useAuswahl } from '../Auswahl'
import { useRechte } from '../Rechte'
import Icon from '../Icon'
import Scanner from '../Scanner'
import PdfViewer from '../PdfViewer'


/** Scanplatz: Auto scannen oder antippen, dann Nummern und Teile. Läuft offen auf dem Hallen-Computer, Tablet oder Handy */
export default function Scannen() {
  const s = useScan(), nav = useNavigate(), darf = useRechte()
  const [kamera, setKamera] = useState(false), [drucken, setDrucken] = useState(false), [text, setText] = useState('')
  const feld = useRef(), wahl = useAuswahl()
  const karte = useLoad(karteLaden, [])
  const verlauf = useLoad(() => rpc('scan_liste').catch(() => []), [s.zaehler])
  const { laden } = s
  useEffect(() => { laden().catch(() => {}) }, [laden, s.zaehler])
  // Am Computer steht der Cursor immer im Feld; am Handy ginge sonst die Tastatur auf
  useEffect(() => { if (!kamera && !drucken && window.matchMedia('(pointer: fine)').matches) feld.current?.focus({ preventScroll: true }) }, [kamera, drucken, s.zaehler, s.meldung])
  const autos = s.daten.autos.filter((a) => a.status === 'in_arbeit' || (a.status === 'angenommen' && (a.unterschrieben_am || a.da_seit)) || a.id === s.auto?.id)
  const buehne = (a) => s.daten.buehnen.find((b) => b.id === a.buehne_id)?.name
  const kzVon = (id) => { const a = s.daten.autos.find((x) => x.id === id); return a ? autoName(a) : 'abgeschlossen' }
  return (
    <Page title="Scannen" sub="Erst das Auto, dann Arbeiten und Teile. Jeder Scan landet sofort im Auftrag. Angetippte Arbeiten buchst du gemeinsam."
      actions={<Btn onClick={() => setDrucken(true)}>Speisekarte drucken</Btn>}>
      <Card className={`scan-auto ${s.auto ? 'an' : ''}`}>
        {s.auto ? <>
          <div className="zeile-zwischen"><Kennzeichen kz={s.auto.fahrzeug?.kennzeichen} ersatz={s.auto.auftragsnr} /><span className="muted">{s.auto.quelle}</span></div>
          <div><b>{s.auto.kunde?.anzeigename}</b> <span className="muted">{[s.auto.fahrzeug?.marke, s.auto.fahrzeug?.modell].filter(Boolean).join(' ')}{buehne(s.auto) && ` · ${buehne(s.auto)}`}</span></div>
          <div className="actions"><Btn onClick={() => nav(`/auftraege/${s.auto.id}`)}>Auftrag öffnen</Btn>{s.auto.quelle === 'gescannt' && <Btn onClick={() => s.waehlen(null)}>Anderes Auto</Btn>}</div>
        </> : <b>Welches Auto? Aufkleber an der Bühne oder Annahmeblatt scannen, oder unten antippen.</b>}
      </Card>
      {s.meldung && <div className={`scan-meldung ${s.meldung.gut ? 'gut' : 'schlecht'}`} role="status">{s.meldung.text}</div>}
      {s.warten.length > 0 && <div className="hinweis zeile-zwischen"><span>Wartet auf ein Auto: {s.warten.join(', ')}</span><Btn className="small" onClick={s.verwerfen}>Verwerfen</Btn></div>}
      <form className="scan-feld" onSubmit={(e) => { e.preventDefault(); const t = text; setText(''); if (t.trim()) s.scan(t) }}>
        <input ref={feld} value={text} onChange={(e) => setText(e.target.value)} aria-label="Nummer oder Code" placeholder="Nummer eintippen oder scannen" autoComplete="off" autoCapitalize="characters" enterKeyHint="done" />
        <Btn type="submit" variant="primary">Buchen</Btn>
        <Btn onClick={() => setKamera(true)}><Icon name="kamera" /> Kamera</Btn>
      </form>
      <div className="scan-autos" role="group" aria-label="Autos auf dem Hof">
        {autos.map((a) => <button key={a.id} type="button" aria-pressed={s.auto?.id === a.id} onClick={() => s.scan(a.auftragsnr)}><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><small>{buehne(a) || a.kunde?.anzeigename}</small></button>)}
      </div>
      <Loading state={karte} />
      {karte.data && !karte.data.length && <p className="hinweis">Die Speisekarte ist noch leer. {darf('preise') && <Btn onClick={() => nav('/pakete')}>Arbeiten anlegen</Btn>}</p>}
      {kapitelListe(karte.data || []).map(({ titel, liste: l }) => (
        <Card key={titel} title={titel}><div className="speisekarte">{l.map((p) => <button key={p.id} type="button" aria-pressed={wahl.an(p)} disabled={wahl.busy} onClick={() => wahl.um(p)}><b>{p.nr}</b><span>{p.name}</span></button>)}</div></Card>
      ))}
      <Auswahl a={wahl} knopf={s.auto ? `für ${autoName(s.auto)} buchen` : 'merken, dann Auto wählen'} onLos={() => wahl.los((p) => s.scan(`S-${p.nr}`))} />
      <Card title="Zuletzt gescannt">
        {(verlauf.data || []).length ? <ul className="scan-verlauf">{verlauf.data.map((v) => (
          <li key={v.id} className={v.zurueck ? 'weg' : ''}><span className="muted mono">{uhr(v.erstellt_am)}</span><span><b>{v.text}</b><small>{kzVon(v.auftrag_id)}{v.zurueck && ' · zurückgenommen'}</small></span>
            {!v.zurueck && <Btn className="small" onClick={() => s.zurueck(v.id)} aria-label={`${v.text} zurücknehmen`}>Zurück</Btn>}</li>
        ))}</ul> : <p className="muted" style={{ margin: 0 }}>In den letzten 24 Stunden noch nichts.</p>}
      </Card>
      {kamera && <Scanner titel={s.auto ? `Scannen für ${autoName(s.auto)}` : 'Scannen'} hinweis="Bühne, Speisekarte oder Teil in den Rahmen halten." bleibOffen onCode={(c) => s.scan(c)} onClose={() => setKamera(false)} />}
      {drucken && <KarteDrucken buehnen={s.daten.buehnen} onClose={() => setDrucken(false)} />}
    </Page>
  )
}

export function KarteDrucken({ onClose }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [w, setW] = useState({ karte: true, buehnen: true, teile: false, kunden: false }), [pdf, setPdf] = useState(null)
  const erstellen = () => run(async () => {
    const [pakete, buehnen, artikel, { speisekartePdf, kundenkartePdf }] = await Promise.all([
      w.karte ? karteLaden() : [], w.buehnen ? q(supabase.from('hebebuehne').select('id, name').eq('aktiv', true).order('sort')) : [],
      w.teile ? q(supabase.from('artikel').select('artikelnr, bezeichnung, ean').eq('aktiv', true).eq('bestandsgefuehrt', true).order('bezeichnung')) : [], import('../lib/speisekarte-pdf')])
    if (w.kunden) {
      const l = await q(supabase.from('paket').select('nr, name, beschreibung, gruppe, festpreis_netto, ust_satz').eq('aktiv', true).eq('gruppe', 'arbeit').not('nr', 'is', null).order('nr'))
      return setPdf(await kundenkartePdf({ pakete: l, firma }))
    }
    setPdf(await speisekartePdf({ pakete, buehnen, artikel: artikel.filter((a) => !a.ean), firma }))
  })
  if (pdf) return <PdfViewer bytes={pdf} titel="Speisekarte" onClose={onClose} onSave={() => download(pdf, 'Speisekarte.pdf', 'application/pdf')} />
  const haken = (k, l) => <label className="field check"><input type="checkbox" checked={w[k]} onChange={(e) => setW({ ...w, [k]: e.target.checked })} /><span>{l}</span></label>
  return (
    <Modal title="Speisekarte drucken" onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={erstellen} disabled={busy || !Object.values(w).some(Boolean)}>PDF erstellen</Btn></>}>
      {haken('kunden', 'Karte für Kunden: mit Beschreibung und Preisen, ohne Strichcodes')}
      {!w.kunden && <>{haken('karte', 'Arbeiten und Kleinigkeiten mit Nummer')}
      {haken('buehnen', 'Aufkleber für die Bühnen und Scanner-Prüfcode')}
      {haken('teile', 'Lagerteile, auf deren Packung kein Strichcode ist')}</>}
      <p className="muted">{w.kunden ? 'Preise inkl. MwSt. Ohne eingetragenen Preis steht „auf Anfrage“.' : 'Karte einschweißen und neben den Scanner hängen. Den Aufkleber gut sichtbar an die Bühne.'}</p>
    </Modal>
  )
}
