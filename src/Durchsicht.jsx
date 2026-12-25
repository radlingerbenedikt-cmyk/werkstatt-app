import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Modal, NeuVersuchen, useAction, useLoad } from './ui'
import { datumZeit, download, eur } from './lib/format'
import { versuche } from './lib/offline'
import './lib/offline-jobs'
import { Chips, FotoKnopf } from './Annahme'
import PdfViewer from './PdfViewer'
import Piktogramm from './Piktogramm'
import { ANGEBOTE, PUNKTE, bereicheFuer, checksSortiert, fertigeChecks, STUFEN, angeboteFertig, angebotsliste, befundText, bruttoAus, geaendertePunkte, nachStufe, nettoAus, profilStufe } from './lib/durchsicht'

const ZEICHEN = { ok: '✓', bald: '!', jetzt: '✕' }
export const satzVon = (firma) => (firma?.kleinunternehmer ? 0 : Number(firma?.standard_ust ?? 19))
export const ladePreise = async () => Object.fromEntries((await q(supabase.from('zusatzangebot').select('punkt, netto'))).map((p) => [p.punkt, Number(p.netto)]))

/** Kacheln mit Bild, an oder aus */
export function PiktoWahl({ werte, aktiv, onToggle }) {
  return (
    <div className="pikto-raster">
      {werte.map(([w, label, icon, hinweis]) => (
        <button key={w} type="button" aria-pressed={aktiv(w)} className={`pikto-kachel ${aktiv(w) ? 'an' : ''}`} onClick={() => onToggle(w)}>
          <span className="pikto-haken" aria-hidden="true">{aktiv(w) ? '✓' : ''}</span>
          <Piktogramm name={icon} />
          <b>{label}</b>
          {hinweis && <small>{hinweis}</small>}
        </button>
      ))}
    </div>
  )
}

/** Prüfpunkte zum Ankreuzen. bilder: { fotoId: Bild } für noch nicht gespeicherte Fotos */
export function DurchsichtFelder({ punkte, setPunkte, bilder, setBilder, buehne = false, onRestOk }) {
  const setze = (k, w) => setPunkte((alt) => {
    const neu = { ...alt, [k]: { ...alt[k], ...w } }
    if (!neu[k].s && !neu[k].mm) delete neu[k]
    return neu
  })
  const kreuz = (k, s) => setze(k, { s: punkte[k]?.s === s ? undefined : s })
  const befunde = [...nachStufe(punkte, 'jetzt'), ...nachStufe(punkte, 'bald')]
  // Ein Bereich nach dem anderen: Ist einer fertig, geht der nächste auf
  const [check, setCheck] = useState('')
  const alle = bereicheFuer(check), liste = alle.filter((b) => !b.buehne || buehne), rest = (b, p = punkte) => b.punkte.filter((k) => !p[k]?.s)
  const anfang = (liste) => {
    const halb = liste.filter((b) => rest(b).length && rest(b).length < b.punkte.length), erster = liste.find((b) => rest(b).length)
    return (halb.length ? halb : [erster]).filter(Boolean).map((b) => b.key)
  }
  const [auf, setAuf] = useState(() => anfang(liste))
  const waehlen = (k) => { setCheck(k); setAuf(anfang(bereicheFuer(k).filter((b) => !b.buehne || buehne))) }
  const punkteHier = alle.flatMap((b) => b.punkte), fertig = punkteHier.filter((k) => punkte[k]?.s).length
  const restGut = (b, offen) => {
    setPunkte((alt) => ({ ...alt, ...Object.fromEntries(offen.map((k) => [k, { ...alt[k], s: 'ok' }])) }))
    const danach = liste.slice(liste.indexOf(b) + 1).find((x) => rest(x).length)
    setAuf((x) => [...x.filter((k) => k !== b.key), ...(danach ? [danach.key] : [])])
  }
  // Nur Mängel antippen, dann ein Druck für alles andere. Was auf der Bühne geprüft wird, zählt ohne Bühne nie mit.
  const uebrig = liste.flatMap((b) => rest(b))
  const alleGut = () => {
    setPunkte((alt) => ({ ...alt, ...Object.fromEntries(uebrig.map((k) => [k, { ...alt[k], s: 'ok' }])) }))
    setAuf([]); onRestOk?.()
  }
  const bereich = (b, immer) => {
    const offen = rest(b), zeigen = immer === true || auf.includes(b.key), mangel = b.punkte.filter((k) => ['bald', 'jetzt'].includes(punkte[k]?.s)).length
    return (
      <div key={b.key}>
        <div className="zeile-zwischen pruef-kopf">
          <button type="button" className="pruef-titel" aria-expanded={zeigen} disabled={immer === true} onClick={() => setAuf((x) => (x.includes(b.key) ? x.filter((k) => k !== b.key) : [...x, b.key]))}>
            <b>{b.titel}</b> <span className="muted">{offen.length ? `${b.punkte.length - offen.length} von ${b.punkte.length}` : '✓ geprüft'}{mangel > 0 && ` · ${mangel} aufgefallen`}</span>
          </button>
          {zeigen && offen.length > 0 && <Btn className="small" onClick={() => restGut(b, offen)}>✓ Rest geprüft, in Ordnung</Btn>}
        </div>
        {zeigen && <div className="pruef-raster">
          {b.punkte.map((k) => {
            const p = PUNKTE[k]
            const s = punkte[k]?.s
            return (
              <div key={k} className={`pruef-kachel ${s || ''}`} role="group" aria-label={p.name}>
                <Piktogramm name={p.icon} />
                <b>{p.kurz}</b>
                {p.reifen && <label className="pruef-mm"><input inputMode="decimal" aria-label={`Profil ${p.name} in mm`} placeholder="–" value={punkte[k]?.mm || ''}
                  onChange={(e) => { const mm = e.target.value.replace(/[^\d.,]/g, '').slice(0, 4); setze(k, { mm, s: profilStufe(mm) || undefined }) }} /> mm</label>}
                <div className="pruef-kreuze">
                  {Object.keys(STUFEN).map((x) => <button key={x} type="button" className={`${x} ${s === x ? 'an' : ''}`} aria-pressed={s === x} aria-label={`${p.name}: ${STUFEN[x]}`} onClick={() => kreuz(k, x)}>{s === x ? ZEICHEN[x] : ''}</button>)}
                </div>
              </div>
            )
          })}
        </div>}
      </div>
    )
  }
  return (
    <>
      <div className="halle-karte">
        <Chips werte={[['', 'Alles'], ...checksSortiert().map((c) => [c.key, c.name])]} aktiv={(k) => k === check} onToggle={waehlen} />
        {check && <p className="muted pruef-stand" role="status">{fertig === punkteHier.length ? '✓ Check vollständig' : `${fertig} von ${punkteHier.length} Punkten geprüft`}{!buehne && fertig < punkteHier.length && alle.some((b) => b.buehne) && ', ein Teil davon auf der Bühne'}</p>}
        <div className="pruef-legende"><span className="ok">✓ in Ordnung</span><span className="bald">! bald</span><span className="jetzt">✕ jetzt nötig</span></div>
        <p className="muted pruef-stand">Nur antippen, was auffällt. Der Rest geht unten mit einem Druck.</p>
        {liste.map((b) => bereich(b))}
        {!buehne && alle.filter((b) => b.buehne).map((b) => <details key={b.key} className="pruef-buehne"><summary>Auto steht auf der Bühne? Unterseite mitprüfen</summary>{bereich(b, true)}</details>)}
        {uebrig.length > 0 && <Btn variant="primary" className="gross voll" onClick={alleGut}>✓ Angesehen: übrige {uebrig.length} in Ordnung</Btn>}
      </div>
      {befunde.length > 0 && (
        <div className="halle-karte">
          <h3>Aufgefallen ({befunde.length})</h3>
          {befunde.map((k) => (
            <div key={k} className="befund-zeile">
              <span className={`befund-icon ${punkte[k].s}`}><Piktogramm name={PUNKTE[k].icon} size={28} /></span>
              <label><b>{PUNKTE[k].name}</b><input value={punkte[k].notiz || ''} maxLength={300} placeholder="Was genau? (freiwillig)" onChange={(e) => setze(k, { notiz: e.target.value })} /></label>
              {bilder[punkte[k].foto] ? <img src={bilder[punkte[k].foto]} alt={`Foto ${PUNKTE[k].name}`} className="mini" /> : punkte[k].foto ? <Badge color="gruen">Foto ✓</Badge>
                : <FotoKnopf aria-label={`Foto ${PUNKTE[k].name}`} onFoto={async (b) => { const id = crypto.randomUUID(); setBilder((x) => ({ ...x, [id]: b })); setze(k, { foto: id }) }}>📷</FotoKnopf>}
            </div>
          ))}
          <p className="muted" style={{ margin: '8px 0 0' }}>Ein Foto überzeugt mehr als jede Erklärung.</p>
        </div>
      )}
    </>
  )
}

/** Fotos aus der Durchsicht als Zeilen für auftrag_foto */
export const befundFotos = (punkte, bilder, art) => Object.entries(punkte).filter(([, p]) => bilder[p.foto]).map(([k, p]) => ({ id: p.foto, art, bild: bilder[p.foto], notiz: `Durchsicht: ${befundText(k, p)}`.slice(0, 300) }))

const ANTWORTEN = [['ja', '☑ Ja, machen'], ['spaeter', 'Überlegt noch'], ['nein', 'Nein']]
/** Angebote mit Preis und Antwort des Kunden. Nichts ist vorausgewählt. */
export function AngebotsListe({ liste, antworten, setAntworten, preise, setPreise, satz, gruende = {} }) {
  const [run] = useAction()
  const setze = (k, w) => setAntworten((alt) => ({ ...alt, [k]: { ...alt[k], id: alt[k]?.id || crypto.randomUUID(), ...w } }))
  const wert = (a) => antworten[a.key]?.brutto ?? (preise[a.key] ? String(bruttoAus(preise[a.key], satz).toFixed(2)).replace('.', ',') : '')
  const zugesagt = liste.filter((a) => antworten[a.key]?.antwort === 'ja')
  const ohnePreis = zugesagt.filter((a) => !(nettoAus(wert(a), satz) > 0)).length
  const summe = zugesagt.reduce((s, a) => s + (nettoAus(wert(a), satz) == null ? 0 : bruttoAus(nettoAus(wert(a), satz), satz)), 0)
  return (
    <>
      {liste.map((a) => {
        const w = antworten[a.key] || {}
        const netto = nettoAus(wert(a), satz)
        return (
          <div key={a.key} className={`angebot-zeile ${w.antwort || ''}`} role="group" aria-label={a.name}>
            <span className={`befund-icon ${a.stufe}`}><Piktogramm name={a.icon} size={34} /></span>
            <div className="angebot-text">
              <input aria-label={`Arbeit ${a.name}`} value={w.text ?? a.arbeit} maxLength={300} onChange={(e) => setze(a.key, { text: e.target.value })} />
              <div className="muted">{a.stufe !== 'extra' && <Badge color={a.stufe === 'jetzt' ? 'rot' : 'gelb'}>{a.stufe === 'jetzt' ? 'jetzt nötig' : 'bald'}</Badge>} {[a.befund, a.warum, gruende[a.key] && gruende[a.key] + '.'].filter(Boolean).join(' ')}</div>
            </div>
            <label className="angebot-preis"><input inputMode="decimal" aria-label={`Preis ${a.name} inkl. MwSt.`} placeholder="Preis" value={wert(a)} onChange={(e) => setze(a.key, { brutto: e.target.value })} /> €
              {netto > 0 && netto !== preise[a.key] && setPreise && <button type="button" className="link" onClick={() => run(async () => { await rpc('zusatzangebot_setzen', { p_punkt: a.key, p_netto: netto }); setPreise((x) => ({ ...x, [a.key]: netto })) }, 'Standardpreis gemerkt')}>als Standard merken</button>}
            </label>
            <div className="angebot-antwort">
              {ANTWORTEN.map(([x, l]) => <button key={x} type="button" aria-pressed={w.antwort === x} className={`${x} ${w.antwort === x ? 'an' : ''}`} onClick={() => setze(a.key, { antwort: w.antwort === x ? undefined : x, brutto: wert(a) })}>{l}</button>)}
            </div>
          </div>
        )
      })}
      {liste.length > 0 && <div className="angebot-summe"><span>{zugesagt.length} von {liste.length} zugesagt</span><b>{ohnePreis ? `${ohnePreis === 1 ? 'Ein Preis fehlt' : `${ohnePreis} Preise fehlen`} noch` : `${eur(summe)}${satz ? ' inkl. MwSt.' : ''}`}</b></div>}
    </>
  )
}

/** Zusammenfassung einer gespeicherten Durchsicht */
function Stand({ check }) {
  const jetzt = nachStufe(check.punkte, 'jetzt'), bald = nachStufe(check.punkte, 'bald'), ok = nachStufe(check.punkte, 'ok')
  const zeile = (liste, art) => liste.map((k) => <span key={k} className={`befund-marke ${art}`}><Piktogramm name={PUNKTE[k].icon} size={20} /> {befundText(k, check.punkte[k])}</span>)
  return <div className="befund-marken">{zeile(jetzt, 'jetzt')}{zeile(bald, 'bald')}{ok.length > 0 && <span className="befund-marke ok">✓ {ok.length} in Ordnung</span>}</div>
}
const ANTWORT_TEXT = { ja: ['zugesagt', 'gruen'], spaeter: ['überlegt noch', 'gelb'], nein: ['abgelehnt', 'grau'], offen: ['nicht gefragt', 'grau'] }

/** Durchsicht am Auftrag (Büro und Halle) */
export function DurchsichtKarte({ auftrag, onChange, gesperrt }) {
  const { firma } = useFirma()
  const satz = satzVon(firma)
  const [run, busy] = useAction()
  const [bericht, setBericht] = useState(null)
  const [offen, setOffen] = useState(null)   // null | 'pruefen' | 'anbieten'
  const [punkte, setPunkte] = useState({})
  const [basis, setBasis] = useState({})     // Stand beim Öffnen: gespeichert werden nur Änderungen dazu
  const [bilder, setBilder] = useState({})
  const [antworten, setAntworten] = useState({})
  const [preise, setPreise] = useState({})
  const state = useLoad(async () => {
    const [checks, p] = await Promise.all([q(supabase.from('fahrzeugcheck').select('*').eq('auftrag_id', auftrag.id)), ladePreise()])
    setPreise(p)
    return { annahme: checks.find((c) => c.art === 'annahme'), werkstatt: checks.find((c) => c.art === 'werkstatt') }
  }, [auftrag.id])
  const { annahme, werkstatt } = state.data || {}
  const letzter = werkstatt || annahme
  const angeboten = [...(annahme?.angebote || []), ...(werkstatt?.angebote || [])]
  const erledigt = new Set(angeboten.filter((a) => a.antwort !== 'offen').map((a) => a.punkt))
  const liste = angebotsliste(punkte).filter((a) => !erledigt.has(a.key))
  const starten = () => { setBasis(letzter?.punkte || {}); setPunkte(letzter?.punkte || {}); setBilder({}); setAntworten({}); setOffen('pruefen') }
  const speichern = (weiter) => run(async () => {
    const angebote = [...(werkstatt?.angebote || []).filter((a) => erledigt.has(a.punkt)), ...(weiter ? angeboteFertig(liste, antworten, satz) : [])]
    const r = await versuche('durchsicht', { auftrag_id: auftrag.id, punkte: geaendertePunkte(basis, punkte), angebote, fotos: befundFotos(punkte, bilder, 'freigabe') }, `Durchsicht ${auftrag.fahrzeug?.kennzeichen || auftrag.auftragsnr}`)
    if (!weiter && !r.offline && liste.length) { await state.reload(); setBilder({}); setOffen('anbieten'); return }
    setOffen(null)
    if (!r.offline) { await state.reload(); onChange?.() }
  }, weiter ? 'Angebote gespeichert' : 'Durchsicht gespeichert')

  return (
    <Card title="Durchsicht" actions={state.data && <>{letzter && Object.keys(letzter.punkte || {}).length > 0 && <Btn disabled={busy} onClick={() => run(async () => { const { pruefberichtPdf } = await import('./lib/pruefbericht-pdf'); setBericht(await pruefberichtPdf({ F: firma, a: auftrag, K: auftrag.kunde, FZ: auftrag.fahrzeug, check: letzter })) })}>Prüfbericht</Btn>}{!gesperrt && <Btn onClick={starten}>{letzter ? '☑ Weiter prüfen' : '☑ Auto durchsehen'}</Btn>}</>}>
      {state.error && <div className="zeile-zwischen"><span className="muted">Die Durchsicht ist gerade nicht verfügbar.</span><NeuVersuchen state={state} /></div>}
      {state.data && !letzter && <p className="muted" style={{ margin: 0 }}>Noch nicht durchgesehen. Ankreuzen, was auffällt, und dem Kunden gleich anbieten.</p>}
      {bericht && <PdfViewer bytes={bericht} titel="Prüfbericht" onClose={() => setBericht(null)} onSave={() => download(bericht, `Pruefbericht_${auftrag.auftragsnr}.pdf`, 'application/pdf')} />}
      {letzter && fertigeChecks(letzter.punkte).length > 0 && <p style={{ marginTop: 0 }}>{fertigeChecks(letzter.punkte).map((c) => <Badge key={c.key} color="gruen">✓ {c.name}</Badge>)}</p>}
      {letzter && <><Stand check={letzter} /><p className="muted" style={{ margin: '8px 0 0' }}>{werkstatt ? 'In der Werkstatt' : 'Bei der Annahme'} geprüft, {datumZeit(letzter.geaendert_am)}</p></>}
      {angeboten.map((a) => (
        <div key={a.id} className="freigabe-zeile"><Piktogramm name={ANGEBOTE[a.punkt]?.icon} size={26} /><span style={{ flex: 1, minWidth: 0 }}><b>{a.text}</b>{a.netto != null && <> · {eur(bruttoAus(a.netto, satz))}</>}</span><Badge color={ANTWORT_TEXT[a.antwort]?.[1]}>{ANTWORT_TEXT[a.antwort]?.[0]}</Badge></div>
      ))}
      {offen === 'pruefen' && (
        <Modal title="Durchsicht" eingaben={JSON.stringify(punkte) !== JSON.stringify(basis) || Object.keys(bilder).length > 0 || undefined} onClose={() => setOffen(null)} wide footer={<><Btn onClick={() => setOffen(null)}>Abbrechen</Btn><Btn variant="primary" disabled={busy} onClick={() => speichern(false)}>{liste.length ? `Speichern, ${liste.length} anbieten →` : 'Speichern'}</Btn></>}>
          <DurchsichtFelder punkte={punkte} setPunkte={setPunkte} bilder={bilder} setBilder={setBilder} buehne />
        </Modal>
      )}
      {offen === 'anbieten' && (
        <Modal title="Dem Kunden anbieten" eingaben={Object.keys(antworten).length > 0 || undefined} onClose={() => setOffen(null)} wide footer={<><Btn onClick={() => setOffen(null)}>Später</Btn><Btn variant="primary" disabled={busy} onClick={() => speichern(true)}>Speichern</Btn></>}>
          <p className="muted" style={{ marginTop: 0 }}>„Ja“ nur, wenn der Kunde zugesagt hat, zum Beispiel am Telefon. Bei „Überlegt noch“ mit Preis entsteht eine Freigabe-Anfrage, deren Link du ihm schickst.</p>
          <AngebotsListe liste={liste} antworten={antworten} setAntworten={setAntworten} preise={preise} setPreise={setPreise} satz={satz} />
        </Modal>
      )}
    </Card>
  )
}

/** Standardpreise und Erfolg der letzten 30 Tage (Seite Pakete) */
export function ZusatzpreiseKarte() {
  const { firma } = useFirma()
  const satz = satzVon(firma)
  const [run] = useAction()
  const state = useLoad(async () => {
    const [preise, checks] = await Promise.all([ladePreise(), q(supabase.from('fahrzeugcheck').select('angebote').gte('erstellt_am', new Date(Date.now() - 30 * 86400000).toISOString()).limit(1000))])
    const alle = checks.flatMap((c) => c.angebote)
    const ja = alle.filter((a) => a.antwort === 'ja')
    return { preise, angeboten: alle.length, ja: ja.length, summe: ja.reduce((s, a) => s + Number(a.netto || 0), 0) }
  }, [])
  const d = state.data
  const setzen = (k, v) => run(async () => {
    const netto = nettoAus(v, satz)
    if (v.trim() && !(netto > 0)) throw new Error('Bitte einen Preis über 0 € eingeben.')
    if (netto === (d.preise[k] ?? null)) return false
    await rpc('zusatzangebot_setzen', { p_punkt: k, p_netto: netto })
    await state.reload()
  }, 'Preis gespeichert')
  if (!d) return null
  return (
    <Card title="Preise für die Durchsicht">
      <p className="muted" style={{ marginTop: 0 }}>Diese Preise schlägt der Check-in vor, inkl. MwSt. Leer heißt: am Auto eintragen. {d.angeboten > 0 && `Letzte 30 Tage: ${d.angeboten} Angebote, ${d.ja} direkt zugesagt, ${eur(d.summe)} netto.`}</p>
      <div className="preis-raster">
        {Object.entries(ANGEBOTE).map(([k, a]) => (
          <label key={k}><Piktogramm name={a.icon} size={28} /><span>{a.name}</span>
            <input key={d.preise[k]} inputMode="decimal" aria-label={`Preis ${a.name}`} placeholder="–" defaultValue={d.preise[k] ? bruttoAus(d.preise[k], satz).toFixed(2).replace('.', ',') : ''} onBlur={(e) => setzen(k, e.target.value)} /> €</label>
        ))}
      </div>
    </Card>
  )
}
