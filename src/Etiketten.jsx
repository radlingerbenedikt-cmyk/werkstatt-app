import { useEffect, useState } from 'react'
import { useFirma } from './App'
import { Chips } from './Annahme'
import { rpc, supabase } from './supabase'
import { vorlageAusblenden, vorlageSichern, vorlagenLaden } from './lib/etikettvorlagen'
import { Btn, Field, Modal, useAction, useDialog, useLoad } from './ui'
import { datum, download, isoDatum } from './lib/format'
import { A4, ARTEN, BOEGEN, FELDER, FERTIGE, FORMATE, STILE, fahrzeugCode, formatLesen, naechster, naechstesFeld, oelsorte, passende, reifenZeilen, zeilen } from './lib/etiketten'

const SPEICHER = 'werkstatt-etiketten'
const gemerkt = () => { try { return JSON.parse(localStorage.getItem(SPEICHER)) || {} } catch { return {} } }
const merken = (neu) => { try { localStorage.setItem(SPEICHER, JSON.stringify({ ...gemerkt(), ...neu })); return true } catch { return false /* Speicher gesperrt */ } }
const speicher = {
  lesen: () => gemerkt().vorlagen,
  schreiben: (l) => { if (!merken({ vorlagen: l })) throw new Error('Der Browser speichert hier nichts. Bitte den privaten Modus verlassen.') },
}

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
const bekannt = (w) => FORMATE.some(([x]) => x === w) || Object.hasOwn(BOEGEN, w)
const feldGemerkt = (w) => String(gemerkt().ab?.[w] || 1)
/** Erstes freies Feld auf dem Bogen, geprüft. Bei Rollen immer 1. */
function abFeldLesen(g, ab) {
  const max = g.bogen ? g.bogen.spalten * g.bogen.reihen : 1, n = g.bogen ? Number(ab) : 1
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`Erstes freies Feld: 1 bis ${max}`)
  return n
}
const feldMerken = (g, ab, anzahl) => g.bogen && merken({ ab: { ...gemerkt().ab, [g.wert]: naechstesFeld(g.bogen, ab, anzahl) } })
const druckHinweis = (g) => (g?.bogen ? 'Normaler Drucker, Papier A4, Ränder „Keine“, Skalierung 100 %. Erst auf leerem Papier probieren und gegen den Bogen halten.'
  : `Beim Drucken den Etikettendrucker wählen, Größe ${g ? `${g.b} × ${g.h} mm` : 'wie die Rolle'}, Ränder „Keine“, Skalierung 100 %.`)
function Groesse({ format, setFormat, ab, setAb }) {
  const [frei, setFrei] = useState(false), eigen = frei || !bekannt(format), bogen = BOEGEN[format]
  return <>
      <Field label="Etikettengröße"><select value={eigen ? 'eigen' : format} onChange={(e) => { const x = e.target.value === 'eigen'; setFrei(x); if (x && bogen) setFormat(FORMATE[0][0]); if (!x) { setFormat(e.target.value); setAb(feldGemerkt(e.target.value)) } }}>
        <optgroup label="Rolle im Etikettendrucker">{FORMATE.map(([w, l]) => <option key={w} value={w}>{l}</option>)}<option value="eigen">Eigene Größe</option></optgroup>
        <optgroup label="Bogen im normalen Drucker">{Object.entries(BOEGEN).map(([w, o]) => <option key={w} value={w}>{o.name}</option>)}</optgroup></select></Field>
      {bogen && !eigen && <Field label="Erstes freies Feld" hint={`Von links nach rechts gezählt, 1 bis ${bogen.spalten * bogen.reihen}. So wird ein angefangener Bogen weiter benutzt.`}><input inputMode="numeric" value={ab} onChange={(e) => setAb(e.target.value)} /></Field>}
      {eigen && <Field label="Breite x Höhe in mm" hint="Breite 25–210, Höhe 15–297"><input value={format} onChange={(e) => setFormat(e.target.value)} placeholder="62x29" /></Field>}
  </>
}

/** Vier Etiketten für eingelagerte Räder */
export function ReifenEtiketten({ eintrag: e, onClose }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [format, setFormat] = useState(() => gemerkt().reifen || '100x60'), [ab, setAb] = useState(() => feldGemerkt(format)), [bild, setBild] = useState(null), [fehler, setFehler] = useState('')
  const g = formatLesen(format)
  const erstellen = async (nurBild) => {
    if (!g) throw new Error(GROESSE)
    const abFeld = abFeldLesen(g, ab)
    if (g.wert === '100x60') return (await import('./lib/etikett')).reifenEtiketten(e, { firma, kunde: e.kunde, fahrzeug: e.fahrzeug })
    return (await import('./lib/etiketten-pdf')).etikettenPdf(reifenZeilen(e, e), g, `Etiketten ${e.einlagerungsnr}`, { abFeld, einzeln: !!nurBild })
  }
  useVorschau(`${format}|${ab}`, erstellen, setBild, setFehler)
  const ausgeben = (drucken) => run(async () => {
    const pdf = await erstellen()
    merken({ reifen: g.wert }); feldMerken(g, Number(ab), 4)
    if (drucken) await (await import('./lib/drucken')).pdfDrucken(pdf, g.bogen ? A4 : g)
    else await download(pdf, `Etiketten_${e.einlagerungsnr}.pdf`, 'application/pdf')
  })
  return (
    <Modal title={`Etiketten ${e.einlagerungsnr}`} onClose={onClose} eingaben={false} footer={<Fuss {...{ onClose, ausgeben }} gesperrt={busy || !bild} />}>
      <Vorschau bild={bild} fehler={fehler} alt="Vorschau: Etikett vorne links" />
      <div className="form"><Groesse {...{ format, setFormat, ab, setAb }} /></div>
      <p className="muted">Vier Etiketten, eins je Rad. {druckHinweis(g)}</p>
    </Modal>
  )
}

/** Etiketten für ein Auto: Ölzettel, Bremsflüssigkeit, QR-Code, Schlüsselanhänger, freier Text */
export default function Etiketten({ fahrzeug: F, auftrag: A, positionen = [], onClose, onGemerkt }) {
  const { firma } = useFirma()
  const [run, busy] = useAction(), dialog = useDialog()
  const vorschlag = passende(positionen)
  const [art, setArt] = useState(vorschlag[0] || (F ? 'oel' : 'frei'))
  const [format, setFormat] = useState(() => gemerkt().format || FORMATE[0][0]), [ab, setAb] = useState(() => feldGemerkt(format))
  const [stil, setStil] = useState(() => (STILE.some(([w]) => w === gemerkt().stil) ? gemerkt().stil : 'klassisch'))
  const vorrat = useLoad(() => vorlagenLaden(supabase, speicher), []), eigene = vorrat.data?.liste || []
  const [vorlage, setVorlage] = useState(null)   // 'e:Name' eigene, 'f:Name' mitgelieferte
  const leer = (a) => ({ zusatz: a === 'oel' ? oelsorte(positionen) : '', ...(gemerkt().abstand?.[a] || { monate: '', abstand: '' }) })
  const [f, setF] = useState(() => ({ datum: isoDatum(), km: String(A?.km_stand ?? F?.km_stand ?? ''), text: '', anzahl: '1', ...leer(art) }))
  const [qr, setQr] = useState(true), [textQr, setTextQr] = useState(false), [termin, setTermin] = useState(true)
  const [bild, setBild] = useState(null), [fehler, setFehler] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const wahl = ARTEN[art], g = formatLesen(format)
  const arten = Object.entries(ARTEN).filter(([k]) => (F || k === 'frei') && (k !== 'schluessel' || A)).map(([k, a]) => [k, a.name])
    .sort(([a], [b]) => vorschlag.includes(b) - vorschlag.includes(a))

  const daten = { ...f, firma, kennzeichen: F?.kennzeichen, auto: [F?.marke, F?.modell].filter(Boolean).join(' '), fin: F?.fin, auftragsnr: A?.auftragsnr, fach: A?.schluessel_fach }
  const code = art === 'schluessel' ? A?.auftragsnr : F && (art === 'auto' || (art === 'frei' ? textQr : qr)) ? fahrzeugCode(F.id) : null
  const erstellen = async (anzahl, nurBild = true) => {
    if (!g) throw new Error(GROESSE)
    const abFeld = abFeldLesen(g, ab)
    if (art === 'frei' && !f.text.trim()) throw new Error('Bitte einen Text eintragen.')
    const l = zeilen(art, daten, stil)
    if (!l.some((z) => z.t)) throw new Error('Für diese Platzhalter fehlen hier die Angaben. Aus einem Auftrag heraus sind sie gefüllt.')
    const { etikettenPdf } = await import('./lib/etiketten-pdf')
    return etikettenPdf([{ zeilen: l, qr: code, anzahl }], g, wahl.name, { abFeld, einzeln: nurBild })
  }
  useVorschau(JSON.stringify([art, format, ab, stil, code, f]), erstellen, setBild, setFehler)

  const ausgeben = (drucken) => run(async () => {
    const n = Number(f.anzahl)
    if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error('Anzahl: 1 bis 50')
    const pdf = await erstellen(n, false)
    feldMerken(g, Number(ab), n)
    merken({ format: g.wert, stil, abstand: { ...gemerkt().abstand, ...(wahl.wartung ? { [art]: { monate: f.monate, abstand: f.abstand } } : {}) } })
    const soll = wahl.wartung && termin && F ? naechster(f) : null
    if (soll) {
      await rpc('wartung_erfassen', { p_fahrzeug: F.id, p_arbeit: wahl.name, p_quelle: `Etikett vom ${datum(f.datum)}${f.zusatz ? `, ${f.zusatz}` : ''}`.slice(0, 500), p_faellig_am: soll.am, p_faellig_km: soll.km })
      setTermin(false)   // ein zweiter Ausdruck trägt den Termin nicht noch einmal ein
      onGemerkt?.()
    }
    if (drucken) await (await import('./lib/drucken')).pdfDrucken(pdf, g.bogen ? A4 : g)
    else await download(pdf, `Etikett_${wahl.name.replace(/[^\wäöüÄÖÜß]+/g, '_')}_${(F?.kennzeichen || '').replace(/\s+/g, '-')}.pdf`, 'application/pdf')
  })

  const vorlageNehmen = (w) => {
    const e = w.startsWith('e:') && eigene.find((v) => v.name === w.slice(2)), text = e ? e.text : FERTIGE.find(([n]) => n === w.slice(2))[1]
    setVorlage(w); setF((x) => ({ ...x, text })); setTextQr(!!e && e.qr)
    if (e?.format) { setFormat(e.format); setAb(feldGemerkt(e.format)) }
  }
  const vorlageSpeichern = () => run(async () => {
    if (!f.text.trim()) throw new Error('Bitte erst einen Text eintragen.')
    if (!g) throw new Error(GROESSE)
    const name = (await dialog.prompt('Unter welchem Namen soll die Vorlage erscheinen?', { title: 'Vorlage speichern', label: 'Name', ok: 'Speichern', value: vorlage?.startsWith('e:') ? vorlage.slice(2) : '' }))?.trim().slice(0, 40)
    if (!name) return false
    if (eigene.some((v) => v.name.toLowerCase() === name.toLowerCase()) && !await dialog.confirm(`Die Vorlage „${name}“ gibt es schon. Überschreiben?`, { ok: 'Überschreiben' })) return false
    if (!vorrat.data) throw new Error('Die Vorlagen sind noch nicht geladen. Bitte gleich noch einmal versuchen.')
    await vorlageSichern(supabase, speicher, vorrat.data, { name, text: f.text, qr: textQr, format: g.wert })
    await vorrat.reload()
    setVorlage(`e:${name}`)
  }, 'Vorlage gespeichert')
  const vorlageLoeschen = () => run(async () => {
    const name = vorlage.slice(2)
    if (!await dialog.confirm(`Vorlage „${name}“ löschen?${vorrat.data?.gemeinsam ? ' Sie verschwindet auf allen Geräten.' : ''}`, { ok: 'Löschen', danger: true })) return false
    await vorlageAusblenden(supabase, speicher, eigene.find((v) => v.name === name))
    await vorrat.reload(); setVorlage(null)
  }, 'Vorlage gelöscht')

  return (
    <Modal title={F ? `Etikett ${F.kennzeichen || ''}` : 'Etikett drucken'} onClose={onClose} wide
      footer={<Fuss {...{ onClose, ausgeben }} gesperrt={busy || !bild} />}>
      <Chips werte={arten} aktiv={(w) => w === art} onToggle={(w) => { setArt(w); setF((x) => ({ ...x, ...leer(w) })); setTermin(true) }} />
      {/* Bei falschen Angaben steht der Grund an Stelle der Vorschau */}
      <Vorschau bild={bild} fehler={fehler} alt={bild ? `Vorschau: ${wahl.name}` : ''} />
      <div className="form">
        {art === 'frei' && <>
          <div className="field wide"><span>Vorlage</span><Chips werte={[...eigene.map((v) => [`e:${v.name}`, `★ ${v.name}${v.hier && vorrat.data.gemeinsam ? ' (nur hier)' : ''}`]), ...FERTIGE.map(([n]) => [`f:${n}`, n])]} aktiv={(w) => w === vorlage} onToggle={vorlageNehmen} /></div>
          <Field label="Text" wide hint="Mit # am Anfang wird eine Zeile groß, ohne # ist es die erste. Höchstens 8 Zeilen."><textarea rows={5} maxLength={400} value={f.text} onChange={set('text')} /></Field>
          <div className="field wide"><span>Wird automatisch ausgefüllt</span><Chips werte={Object.keys(FELDER).filter((k) => FELDER[k](daten)).map((k) => [k, `+ ${k}`])} aktiv={(k) => f.text.toLowerCase().includes(`{${k.toLowerCase()}}`)}
            onToggle={(k) => setF((x) => ({ ...x, text: `${x.text}${x.text && !/\s$/.test(x.text) ? '\n' : ''}{${k}}`.slice(0, 400) }))} /></div>
          <div className="field wide etikett-knoepfe"><Btn onClick={vorlageSpeichern} disabled={busy}>Als Vorlage speichern</Btn>{vorlage?.startsWith('e:') && <Btn onClick={vorlageLoeschen} disabled={busy}>Vorlage löschen</Btn>}</div>
          <p className="muted field wide">{vorrat.error ? 'Eigene Vorlagen konnten nicht geladen werden. Alles andere geht trotzdem.' : vorrat.data?.gemeinsam ? `Eigene Vorlagen (★) sehen alle im Betrieb.${eigene.some((v) => v.hier) ? ' „Nur hier“: noch einmal speichern, dann sehen sie alle.' : ''}` : 'Eigene Vorlagen (★) merkt sich nur dieses Gerät.'}</p>
        </>}
        {wahl.wartung && <div className="field wide"><span>Gestaltung</span><Chips werte={STILE} aktiv={(w) => w === stil} onToggle={setStil} /></div>}
        {(wahl.wartung || art === 'rad') && <>
          <Field label="Gemacht am"><input type="date" value={f.datum} onChange={set('datum')} /></Field>
          <Field label="km-Stand"><input inputMode="numeric" value={f.km} onChange={set('km')} /></Field>
          <Field label={wahl.feld}><input value={f.zusatz} onChange={set('zusatz')} placeholder={wahl.beispiel} maxLength={60} /></Field>
        </>}
        {wahl.wartung && <>
          <Field label="Nächstes Mal in Monaten" hint="Laut Serviceplan des Herstellers"><input inputMode="numeric" value={f.monate} onChange={set('monate')} placeholder="z. B. 12" /></Field>
          <Field label="Nächstes Mal in km"><input inputMode="numeric" value={f.abstand} onChange={set('abstand')} placeholder="z. B. 15000" /></Field>
        </>}
        <div data-ohne-frage="" style={{ display: 'contents' }}><Groesse {...{ format, setFormat, ab, setAb }} />
        <Field label="Anzahl"><input inputMode="numeric" value={f.anzahl} onChange={set('anzahl')} /></Field></div>
        {F && !['auto', 'schluessel', 'frei'].includes(art) && <label className="field check"><input type="checkbox" checked={qr} onChange={(e) => setQr(e.target.checked)} /><span>QR-Code zum Scannen beim nächsten Besuch</span></label>}
        {F && art === 'frei' && <label className="field check"><input type="checkbox" checked={textQr} onChange={(e) => setTextQr(e.target.checked)} /><span>QR-Code des Autos dazu</span></label>}
        {F && wahl.wartung && <label className="field check"><input type="checkbox" checked={termin} onChange={(e) => setTermin(e.target.checked)} /><span>Nächsten Termin am Auto merken</span></label>}
      </div>
      <p className="muted">{druckHinweis(g)}{F && ' Im QR-Code steht nur eine Nummer, keine Kundendaten.'}</p>
    </Modal>
  )
}
