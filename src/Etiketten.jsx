import { useEffect, useState } from 'react'
import { useFirma } from './App'
import { Chips } from './Annahme'
import { rpc } from './supabase'
import { Btn, Field, Modal, useAction } from './ui'
import { datum, download, isoDatum } from './lib/format'
import { ARTEN, FORMATE, fahrzeugCode, formatLesen, naechster, oelsorte, passende, reifenZeilen, zeilen } from './lib/etiketten'

const SPEICHER = 'werkstatt-etiketten'
const gemerkt = () => { try { return JSON.parse(localStorage.getItem(SPEICHER)) || {} } catch { return {} } }
const merken = (neu) => { try { localStorage.setItem(SPEICHER, JSON.stringify({ ...gemerkt(), ...neu })) } catch { /* Speicher gesperrt */ } }

const GROESSE = 'Bitte die Etikettengröße als Breite x Höhe in mm eintragen, z. B. 62x29.'

/** Die Vorschau ist das echte PDF, nicht nachgebaut */
function useVorschau(schluessel, erstellen, setBild, setFehler) {
  useEffect(() => {
    let weg = false
    const t = setTimeout(async () => {
      try {
        const { pdfBild } = await import('./lib/drucken')
        const b = await pdfBild(await erstellen(1))
        if (!weg) { setBild(b); setFehler('') }
      } catch (e) { if (!weg) { setBild(null); setFehler(e.message) } }
    }, 250)
    return () => { weg = true; clearTimeout(t) }
  }, [schluessel])   // eslint-disable-line react-hooks/exhaustive-deps
}
const Vorschau = ({ bild, fehler, alt }) => <div className="etikett-vorschau" aria-live="polite">{bild ? <img src={bild} alt={alt} /> : <span className="muted">{fehler || 'Vorschau …'}</span>}</div>
const Fuss = ({ onClose, ausgeben, gesperrt }) => <><Btn onClick={onClose}>Schließen</Btn><Btn onClick={() => ausgeben(false)} disabled={gesperrt}>PDF speichern</Btn><Btn variant="primary" onClick={() => ausgeben(true)} disabled={gesperrt}>Drucken</Btn></>
function Groesse({ format, setFormat }) {
  const [eigen, setEigen] = useState(() => !FORMATE.some(([w]) => w === format))
  return <>
      <Field label="Etikettengröße"><select value={eigen ? 'eigen' : format} onChange={(e) => { const x = e.target.value === 'eigen'; setEigen(x); if (!x) setFormat(e.target.value) }}>
        {FORMATE.map(([w, l]) => <option key={w} value={w}>{l}</option>)}<option value="eigen">Eigene Größe</option></select></Field>
      {eigen && <Field label="Breite x Höhe in mm" hint="Breite 25–210, Höhe 15–297"><input value={format} onChange={(e) => setFormat(e.target.value)} placeholder="62x29" /></Field>}
  </>
}

/** Vier Etiketten für eingelagerte Räder */
export function ReifenEtiketten({ eintrag: e, onClose }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [format, setFormat] = useState(() => gemerkt().reifen || '100x60'), [bild, setBild] = useState(null), [fehler, setFehler] = useState('')
  const g = formatLesen(format)
  const erstellen = async () => {
    if (!g) throw new Error(GROESSE)
    if (g.wert === '100x60') return (await import('./lib/etikett')).reifenEtiketten(e, { firma, kunde: e.kunde, fahrzeug: e.fahrzeug })
    return (await import('./lib/etiketten-pdf')).etikettenPdf(reifenZeilen(e, e), g, `Etiketten ${e.einlagerungsnr}`)
  }
  useVorschau(format, erstellen, setBild, setFehler)
  const ausgeben = (drucken) => run(async () => {
    const pdf = await erstellen()
    merken({ reifen: g.wert })
    if (drucken) await (await import('./lib/drucken')).pdfDrucken(pdf, g)
    else await download(pdf, `Etiketten_${e.einlagerungsnr}.pdf`, 'application/pdf')
  })
  return (
    <Modal title={`Etiketten ${e.einlagerungsnr}`} onClose={onClose} footer={<Fuss {...{ onClose, ausgeben }} gesperrt={busy || !bild} />}>
      <Vorschau bild={bild} fehler={fehler} alt="Vorschau: Etikett vorne links" />
      <div className="form"><Groesse format={format} setFormat={setFormat} /></div>
      <p className="muted">Vier Etiketten, eins je Rad. Beim Drucken den Etikettendrucker wählen, Ränder „Keine“, Skalierung 100 %.</p>
    </Modal>
  )
}

/** Etiketten für ein Auto: Ölzettel, Bremsflüssigkeit, QR-Code, Schlüsselanhänger, freier Text */
export default function Etiketten({ fahrzeug: F, auftrag: A, positionen = [], onClose, onGemerkt }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const vorschlag = passende(positionen)
  const [art, setArt] = useState(vorschlag[0] || (F ? 'oel' : 'frei'))
  const [format, setFormat] = useState(() => gemerkt().format || FORMATE[0][0])
  const leer = (a) => ({ zusatz: a === 'oel' ? oelsorte(positionen) : '', ...(gemerkt().abstand?.[a] || { monate: '', abstand: '' }) })
  const [f, setF] = useState(() => ({ datum: isoDatum(), km: String(A?.km_stand ?? F?.km_stand ?? ''), text: '', anzahl: '1', ...leer(art) }))
  const [qr, setQr] = useState(true), [termin, setTermin] = useState(true)
  const [bild, setBild] = useState(null), [fehler, setFehler] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const wahl = ARTEN[art], g = formatLesen(format)
  const arten = Object.entries(ARTEN).filter(([k]) => (F || k === 'frei') && (k !== 'schluessel' || A)).map(([k, a]) => [k, a.name])
    .sort(([a], [b]) => vorschlag.includes(b) - vorschlag.includes(a))

  const daten = { ...f, firma, kennzeichen: F?.kennzeichen, auto: [F?.marke, F?.modell].filter(Boolean).join(' '), auftragsnr: A?.auftragsnr, fach: A?.schluessel_fach }
  const code = art === 'schluessel' ? A?.auftragsnr : F && (art === 'auto' || (qr && art !== 'frei')) ? fahrzeugCode(F.id) : null
  const erstellen = async (anzahl) => {
    if (!g) throw new Error(GROESSE)
    if (art === 'frei' && !f.text.trim()) throw new Error('Bitte einen Text eintragen.')
    const { etikettenPdf } = await import('./lib/etiketten-pdf')
    return etikettenPdf([{ zeilen: zeilen(art, daten), qr: code, anzahl }], g, wahl.name)
  }
  useVorschau(JSON.stringify([art, format, code, f]), erstellen, setBild, setFehler)

  const ausgeben = (drucken) => run(async () => {
    const n = Number(f.anzahl)
    if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error('Anzahl: 1 bis 50')
    const pdf = await erstellen(n)
    merken({ format: g.wert, abstand: { ...gemerkt().abstand, ...(wahl.wartung ? { [art]: { monate: f.monate, abstand: f.abstand } } : {}) } })
    const soll = wahl.wartung && termin && F ? naechster(f) : null
    if (soll) {
      await rpc('wartung_erfassen', { p_fahrzeug: F.id, p_arbeit: wahl.name, p_quelle: `Etikett vom ${datum(f.datum)}${f.zusatz ? `, ${f.zusatz}` : ''}`.slice(0, 500), p_faellig_am: soll.am, p_faellig_km: soll.km })
      setTermin(false)   // ein zweiter Ausdruck trägt den Termin nicht noch einmal ein
      onGemerkt?.()
    }
    if (drucken) await (await import('./lib/drucken')).pdfDrucken(pdf, g)
    else await download(pdf, `Etikett_${wahl.name.replace(/[^\wäöüÄÖÜß]+/g, '_')}_${(F?.kennzeichen || '').replace(/\s+/g, '-')}.pdf`, 'application/pdf')
  })

  return (
    <Modal title={F ? `Etikett ${F.kennzeichen || ''}` : 'Etikett drucken'} onClose={onClose} wide
      footer={<Fuss {...{ onClose, ausgeben }} gesperrt={busy || !bild} />}>
      <Chips werte={arten} aktiv={(w) => w === art} onToggle={(w) => { setArt(w); setF((x) => ({ ...x, ...leer(w) })); setTermin(true) }} />
      {/* Bei falschen Angaben steht der Grund an Stelle der Vorschau */}
      <Vorschau bild={bild} fehler={fehler} alt={bild ? `Vorschau: ${wahl.name}` : ''} />
      <div className="form">
        {art === 'frei' && <Field label="Text" wide hint="Erste Zeile wird groß gedruckt"><textarea rows={4} maxLength={400} value={f.text} onChange={set('text')} /></Field>}
        {(wahl.wartung || art === 'rad') && <>
          <Field label="Gemacht am"><input type="date" value={f.datum} onChange={set('datum')} /></Field>
          <Field label="km-Stand"><input inputMode="numeric" value={f.km} onChange={set('km')} /></Field>
          <Field label={wahl.feld}><input value={f.zusatz} onChange={set('zusatz')} placeholder={wahl.beispiel} maxLength={60} /></Field>
        </>}
        {wahl.wartung && <>
          <Field label="Nächstes Mal in Monaten" hint="Laut Serviceplan des Herstellers"><input inputMode="numeric" value={f.monate} onChange={set('monate')} placeholder="z. B. 12" /></Field>
          <Field label="Nächstes Mal in km"><input inputMode="numeric" value={f.abstand} onChange={set('abstand')} placeholder="z. B. 15000" /></Field>
        </>}
        <Groesse format={format} setFormat={setFormat} />
        <Field label="Anzahl"><input inputMode="numeric" value={f.anzahl} onChange={set('anzahl')} /></Field>
        {F && !['auto', 'schluessel', 'frei'].includes(art) && <label className="field check"><input type="checkbox" checked={qr} onChange={(e) => setQr(e.target.checked)} /><span>QR-Code zum Scannen beim nächsten Besuch</span></label>}
        {F && wahl.wartung && <label className="field check"><input type="checkbox" checked={termin} onChange={(e) => setTermin(e.target.checked)} /><span>Nächsten Termin am Auto merken</span></label>}
      </div>
      <p className="muted">Beim Drucken den Etikettendrucker wählen, Größe {g ? `${g.b} × ${g.h} mm` : 'wie die Rolle'}, Ränder „Keine“, Skalierung 100 %.{F && ' Im QR-Code steht nur eine Nummer, keine Kundendaten.'}</p>
    </Modal>
  )
}
