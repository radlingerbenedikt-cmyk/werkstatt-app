import { Schluesselbrett } from '../Schluessel'
import { pruefen as endkontrolle } from '../lib/endkontrolle'
import { rechnungAusAuftrag } from '../lib/abrechnen'
import { darf } from '../lib/rechte'
import { useLive } from '../Fenster'
import TeilNr from '../TeilNr'
import HofPlan from '../HofPlan'
import { summen } from '../lib/steuer'
import { kontaktEntwurf } from '../lib/kundenkommunikation'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useRechte } from '../Rechte'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Kennzeichen, Loading, Modal, SeitenLupe, lesbar, useAction, useDialog, useLoad, useToast } from '../ui'
import { datum, datumZeit, eur, isoDatum, num, uhr, zeitText } from '../lib/format'
import { AUFTRAG_STATUS } from '../lib/daten'
import { TANK } from '../lib/annahme-werte'
import { fahrzeugZuCode, offenerAuftrag } from '../lib/fahrzeugcode'
import Etiketten from '../Etiketten'
import KontaktKnoepfe from '../KontaktKnoepfe'
import { kontaktLinks, kontaktText, telNr } from '../lib/kontakt'
import { Diktat, FotoKarte, FreigabeKarte, NachrichtModal, anredeKurz } from '../Annahme'
import { signatur } from '../MailVersand'
import { PaketWahl } from '../PaketWahl'
import { abonnieren, mitCache, versuche, setSimuliert, simuliert } from '../lib/offline'
import '../lib/offline-jobs'
import { demoMode } from '../supabase'
import KurzListe from '../KurzListe'
import { CockpitKnopf } from '../Halter'
import { useBreit } from '../lib/halter'
import { Meldungsliste } from '../Meldungen'
import ChatThread from '../ChatThread'
import Scanner, { artikelZuCode } from '../Scanner'
import ZeitUhr from '../ZeitUhr'
import ZusatzKarte, { ZusatzHinweis } from '../ZusatzKarte'
import { useGebucht, useScan } from '../ScanAnbieter'
import { autoFinden, codeLesen } from '../lib/speisekarte'
import { DurchsichtKarte } from '../Durchsicht'
import Icon, { ThemeSchalter } from '../Icon'
import { portalLink } from '../lib/kundentexte'
import { portalAktiv } from '../lib/kundenlink'
import { portalLinkFuer } from '../lib/portallink'
import { ProtokollKnopf } from '../Annahmeprotokoll'

const DiktatPositionen = lazy(() => import('../DiktatPositionen'))
const OFFEN = ['angenommen', 'in_arbeit', 'fertig']
const zeit = (d) => (d ? zeitText(d, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const heute = (d) => d && isoDatum(new Date(d)) === isoDatum()
const summe = (pos) => summen(pos).brutto

/* ---------- Startbildschirm fürs Handy ---------- */
export default function Halle() {
  const darf = useRechte()
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run] = useAction()
  const [scan, setScan] = useState(false)
  const [info, setInfo] = useState(null)
  const { scan: buchen, laden: autosLaden } = useScan()
  const gescannt = (code) => run(async () => {
    const c = code.trim(), art = codeLesen(c)?.art
    if (art === 'buehne') { const { autos, buehnen } = await autosLaden(); return nav(`/halle/${autoFinden(codeLesen(c), autos, buehnen).id}`) }
    if (art === 'karte' || art === 'befehl' || art === 'probe') { buchen(c); return false }
    if (art === 'fahrzeug') {
      const f = await fahrzeugZuCode(supabase, q, c), a = offenerAuftrag((await autosLaden()).autos, f.id)
      return nav(a ? `/halle/${a.id}` : `/fahrzeug/${f.id}`)
    }
    if (/^EL-/i.test(c)) {
      const e = (await q(supabase.from('reifeneinlagerung').select('*, kunde(anzeigename, mobil, telefon), fahrzeug(kennzeichen, marke, modell)').eq('einlagerungsnr', c.toUpperCase()).limit(1)))[0]
      if (!e) throw new Error(`Einlagerung ${c} nicht gefunden`)
      return setInfo({ art: 'reifen', e })
    }
    if (/^AU-/i.test(c)) {
      const a = (await q(supabase.from('auftrag').select('id').eq('auftragsnr', c.toUpperCase()).limit(1)))[0]
      if (!a) throw new Error(`Auftrag ${c} nicht gefunden`)
      return nav(`/halle/${a.id}`)
    }
    const a = await artikelZuCode(supabase, q, c)
    if (!a) throw new Error(`Nichts gefunden zu „${c}“`)
    const [b, vk] = await Promise.all([q(supabase.from('v_lagerbestand').select('bestand').eq('id', a.id)), rpc('vk_preis', { p_artikel: a.id, p_kunde: null }).catch(() => null)])
    setInfo({ art: 'artikel', a, bestand: b[0]?.bestand, vk })
  })
  const [sim, setSim] = useState(simuliert()), breit = useBreit()
  useLive(() => state.reload())
  const state = useLoad(() => mitCache('halle', async () => {
    const [auftraege, freigaben, plaetze] = await Promise.all([
      q(supabase.from('auftrag').select('id, auftragsnr, status, buehne_id, termin, abholung, kundenwunsch, schluessel_fach, unterschrieben_am, da_seit, benachrichtigt_am, kunde(anzeigename, mobil, telefon), fahrzeug(kennzeichen, marke, modell)')
        .in('status', OFFEN).not('fahrzeug_id', 'is', null).order('termin', { ascending: true, nullsFirst: false }).limit(1000)),
      q(supabase.from('freigabe').select('auftrag_id, status, entschieden_am').in('status', ['offen', 'freigegeben', 'abgelehnt']).gte('erstellt_am', new Date(Date.now() - 14 * 86400000).toISOString())),
      q(supabase.from('hebebuehne').select('*').eq('aktiv', true).order('sort')),
    ])
    return { auftraege, freigaben, plaetze }
  }), [sim])
  const A = state.data?.auftraege || []
  const fr = (id) => (state.data?.freigaben || []).filter((f) => f.auftrag_id === id)
  const gruppen = [
    ['Erwartet', A.filter((a) => a.status === 'angenommen' && !a.unterschrieben_am && !a.da_seit)],
    ['Auf dem Hof', A.filter((a) => (a.status === 'angenommen' && (a.unterschrieben_am || a.da_seit)) || a.status === 'in_arbeit')],
    ['Abholbereit', A.filter((a) => a.status === 'fertig')],
  ]
  // Nebeneinander von links nach rechts wie der Ablauf; am Handy untereinander, zuerst was schon da ist
  const spalten = breit ? gruppen : [gruppen[1], gruppen[2], gruppen[0]]
  const mehr = <div className="halle-knoepfe zwei">
    {darf('einkauf') && <Btn className="gross" onClick={() => nav('/wareneingang')}><Icon name="artikel" /> Wareneingang</Btn>}
    {darf('lager') && <Btn className="gross" onClick={() => nav('/inventur')}><Icon name="inventur" /> Inventur</Btn>}
    <Btn className="gross breit" onClick={() => nav("/leitstand")}><Icon name="kalk" /> Leitstand</Btn>
  </div>
  const plan = state.data && <HofPlan buehnen={state.data.plaetze} auftraege={A} onChange={() => state.reload()} onOeffnen={(a) => nav(`/halle/${a.id}`)}
    hinweis={A.length >= 1000 && 'Auftragsliste begrenzt; Übersicht möglicherweise unvollständig.'} />

  return (
    <div className="halle halle-start">
      <div className="halle-kopf">
        <div className="halle-titel">
          <h1>{firma?.name || 'Werkstatt'}</h1>
          <span className="muted">{zeitText(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
        <span className="actions">
          {demoMode && <button className="link" onClick={() => { setSimuliert(!sim); setSim(!sim) }} title="Offline-Modus ausprobieren" aria-label={sim ? '📵 offline' : '📶 Offline testen'}><Icon name="funk" /> {sim ? 'offline' : 'Offline'}</button>}
          <SeitenLupe />
          <CockpitKnopf />
          <ThemeSchalter kompakt flaeche />
          <button className="link" onClick={() => nav('/')}>Büro</button>
        </span>
      </div>
      {state.data?._offlineStand && <div className="hw gelb" style={{ marginBottom: 10 }}><Icon name="funk" /> Offline – Stand von {uhr(state.data._offlineStand)} Uhr. Änderungen werden gespeichert und später übertragen.</div>}
      <div className="halle-knoepfe zwei">
        <Btn className="gross primary" onClick={() => nav('/checkin')}><Icon name="pkw" /> Check-in</Btn>
        <Btn className="gross" onClick={() => setScan(true)}><Icon name="kamera" /> Scannen</Btn>
      </div>
      {scan && <Scanner titel="Scannen" hinweis="QR im Auto, Bühne, Speisekarte, Reifenetikett, Teil oder Auftrag" onClose={() => setScan(false)} onCode={gescannt} />}
      {info && <Modal title={info.art === 'reifen' ? `Reifen ${info.e.einlagerungsnr}` : info.a.bezeichnung} onClose={() => setInfo(null)}
        footer={<><Btn onClick={() => { setInfo(null); setScan(true) }}>Nächster Scan</Btn><Btn variant="primary" onClick={() => setInfo(null)}>OK</Btn></>}>
        {info.art === 'reifen' ? (
          <dl className="kv">
            <dt>Lagerplatz</dt><dd><b style={{ fontSize: '1.3rem' }}>{info.e.lagerplatz}</b></dd>
            <dt>Kunde</dt><dd>{info.e.kunde?.anzeigename} {info.e.kunde?.mobil || info.e.kunde?.telefon}</dd>
            <dt>Fahrzeug</dt><dd>{info.e.fahrzeug?.kennzeichen} {[info.e.fahrzeug?.marke, info.e.fahrzeug?.modell].filter(Boolean).join(' ')}</dd>
            <dt>Reifen</dt><dd>{[info.e.saison, info.e.dimension, info.e.hersteller, info.e.mit_felge && 'mit Felge'].filter(Boolean).join(' · ')}</dd>
            <dt>Profil</dt><dd>VL {num(info.e.profil_vl)} · VR {num(info.e.profil_vr)} · HL {num(info.e.profil_hl)} · HR {num(info.e.profil_hr)} mm</dd>
            <dt>Status</dt><dd>{info.e.status === 'eingelagert' ? `eingelagert seit ${datum(info.e.eingelagert_am)}` : 'ausgelagert'}</dd>
          </dl>
        ) : (
          <dl className="kv">
            <dt>Artikel-Nr.</dt><dd>{info.a.artikelnr}</dd>
            <dt>Bestand</dt><dd><b style={{ fontSize: '1.3rem' }}>{info.bestand != null ? `${num(info.bestand)} ${info.a.einheit}` : '–'}</b></dd>
            <dt>Lagerplatz</dt><dd>{info.a.lagerplatz || '–'}</dd>
            <dt>VK netto</dt><dd>{info.vk != null ? eur(info.vk) : '–'}</dd>
          </dl>
        )}
      </Modal>}
      <Loading state={state} />
      {breit && plan}
      <div className="halle-spalten">
      {state.data && spalten.map(([titel, liste]) => (
        <section key={titel}>
          <h3 className="halle-gruppe">{titel} <span className="muted">{liste.length}</span></h3>
          {!liste.length && <div className="muted halle-leer">–</div>}
          <KurzListe liste={liste} erste={8} name="Autos">{(a) => {
            const f = fr(a.id)
            const offen = f.filter((x) => x.status === 'offen').length
            const neuFrei = f.filter((x) => x.status !== 'offen' && x.entschieden_am && Date.now() - new Date(x.entschieden_am) < 2 * 86400000)
            return (
              <button key={a.id} className="halle-auftrag" onClick={() => nav(titel === 'Erwartet' ? `/checkin?auftrag=${a.id}` : `/halle/${a.id}`)}>
                <div className="zeile-zwischen">
                  <Kennzeichen groesse="" kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} />
                  <Badge color={AUFTRAG_STATUS[a.status].color}>{titel === 'Erwartet' ? (heute(a.termin) ? 'heute' : zeit(a.termin) || 'Termin') : AUFTRAG_STATUS[a.status].label}</Badge>
                </div>
                <div>{[a.fahrzeug?.marke, a.fahrzeug?.modell].filter(Boolean).join(' ')} · {a.kunde?.anzeigename}</div>
                {a.kundenwunsch && <div className="muted">{a.kundenwunsch.slice(0, 80)}</div>}
                <div className="halle-tags">
                  {titel === 'Erwartet' && a.termin && heute(a.termin) && <span><Icon name="uhr" /> {zeit(a.termin)}</span>}
                  {a.schluessel_fach && <span><Icon name="schluessel" /> Fach {a.schluessel_fach}</span>}
                  {a.abholung && titel !== 'Erwartet' && <span><Icon name="uhr" /> Abholung {zeit(a.abholung)}</span>}
                  {offen > 0 && <span className="gelb"><Icon name="uhr" /> {offen} Freigabe offen</span>}
                  {neuFrei.map((x, i) => <span key={i} className={x.status === 'freigegeben' ? 'gruen' : 'rot'}>{x.status === 'freigegeben' ? '✔ freigegeben' : '✕ abgelehnt'}</span>)}
                  {a.status === 'fertig' && (a.benachrichtigt_am ? <span className="gruen"><Icon name="mail" /> Kunde informiert</span> : <span className="gelb">Kunde noch nicht informiert</span>)}
                </div>
              </button>
            )
          }}</KurzListe>
        </section>
      ))}
      </div>
      {plan && !breit && <details className="card aufklapp halle-plan"><summary>Bühnenplan</summary>{plan}</details>}
      {state.data && !state.data._offlineStand && <Schluesselbrett />}
      <Meldungsliste />
      {mehr}
    </div>
  )
}

/* ---------- Auftrag am Fahrzeug ---------- */
export function HalleAuftrag() {
  const { id } = useParams()
  const nav = useNavigate()
  const dialog = useDialog()
  const toast = useToast()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [notiz, setNotiz] = useState('')
  const [mail, setMail] = useState(false), [etikett, setEtikett] = useState(false)
  const [paket, setPaket] = useState(false)
  const [diktat, setDiktat] = useState(false)
  const [scanTeil, setScanTeil] = useState(false)
  const { scan: buchen } = useScan()
  const [uhrKey, setUhrKey] = useState(0)
  const [frKey, setFrKey] = useState(0)
  const state = useLoad(() => mitCache(`halle-auftrag-${id}`, async () => {
    const [a, pos, re] = await Promise.all([
      q(supabase.from('auftrag').select('*, kunde(*), fahrzeug(*)').eq('id', id).single()),
      q(supabase.from('auftragsposition').select('*, artikel(artikelnr, herstellernr), bestellposition(artikelnr)').eq('auftrag_id', id).order('pos')),
      q(supabase.from('rechnung').select('id, rechnungsnr, summe_brutto, status').eq('auftrag_id', id).eq('typ', 'rechnung').eq('status', 'festgeschrieben').limit(1)).catch(() => []),
    ])
    // Für den Abholbereit-Text: Kunde bekommt Rechnung + Bezahlen über das Kundenportal
    if (re[0] && !portalAktiv(a.kunde)) {
      await portalLinkFuer(a.kunde_id).then((l) => { a.kunde.portal_token = l.split('/').pop(); delete a.kunde.portal_bis }).catch(() => { a.kunde.portal_token = null })
    }
    return { a, pos, rechnung: re[0] || null }
  }), [id])
  useGebucht(id, () => state.reload())
  const [lokal, setLokal] = useState({})     // offline gemachte Änderungen sofort anzeigen
  useEffect(() => abonnieren((st) => { if (st.anzahl === 0 && !st.speicherfehler && !st.offline) setLokal((l) => { if (Object.keys(l).length) state.reload(); return {} }) }), [])  // eslint-disable-line react-hooks/exhaustive-deps

  if (!state.data) return <div className="halle"><Loading state={state} /></div>
  const a = { ...state.data.a, ...lokal }
  const { pos, rechnung } = state.data
  const offlineStand = state.data._offlineStand
  const K = a.kunde
  const st = AUFTRAG_STATUS[a.status]
  const offen = OFFEN.includes(a.status)

  const status = (s) => run(async () => {
    const kontrolle = s === 'fertig' ? await endkontrolle(dialog, firma, a) : undefined
    if (kontrolle === null) return false
    const r = await versuche('status', { auftrag_id: id, status: s, zeit: new Date().toISOString(), ...(kontrolle ? { kontrolle } : {}) }, `${a.fahrzeug?.kennzeichen || a.auftragsnr}: ${s === 'fertig' ? 'fertig' : 'in Arbeit'}`)
    if (r.wert?.schon) { state.reload(); throw new Error(`Nicht geändert: Der Auftrag ist inzwischen „${AUFTRAG_STATUS[r.wert.schon]?.label || r.wert.schon}“.`) }
    // Uhr läuft automatisch mit: Arbeit beginnen = Start, Fertig = Stopp
    await versuche(s === 'in_arbeit' ? 'zeit_start' : 'zeit_stopp', { auftrag_id: id, zeit: new Date().toISOString() }, `${a.fahrzeug?.kennzeichen || a.auftragsnr}: Uhr ${s === 'in_arbeit' ? 'gestartet' : 'gestoppt'}`)
      .catch((e) => toast.err('Der Status ist gespeichert, aber die Arbeitszeit-Uhr nicht. Bitte unter „Arbeitszeit“ prüfen. ' + lesbar(e.message)))
    setUhrKey((k) => k + 1)
    if (r.offline) { setLokal((l) => ({ ...l, status: s })); return }
    state.reload()
    if (s === 'fertig' && (K.email || telNr(K)) && (await dialog.confirm('Kunde jetzt informieren, dass das Auto abholbereit ist?', { ok: 'Ja, informieren', title: 'Fertig' }))) setMail(true)
  })
  const notizSpeichern = () => run(async () => {
    if (!notiz.trim()) return
    const z = `${datumZeit(new Date())}: ${notiz.trim()}`
    const r = await versuche('notiz', { auftrag_id: id, zeile: z }, `Notiz ${a.fahrzeug?.kennzeichen || ''}`)
    setNotiz('')
    if (r.offline) setLokal((l) => ({ ...l, interne_notiz: [a.interne_notiz, z].filter(Boolean).join('\n') }))
    else state.reload()
  }, 'Notiz gespeichert')
  const gesamt = summe(pos)
  const link = rechnung && portalAktiv(K) ? portalLink(K.portal_token) : null
  const betragText = rechnung ? `Rechnung ${rechnung.rechnungsnr}: ${eur(Number(rechnung.summe_brutto))}` : gesamt ? `Der Rechnungsbetrag liegt bei ca. ${eur(gesamt)} inkl. MwSt.` : ''
  const zeitenText = firma?.oeffnungszeiten ? `\nAbholung: ${firma.oeffnungszeiten}` : ''
  const abholText = `${anredeKurz(K)}\n\nIhr Fahrzeug ${a.fahrzeug?.kennzeichen || ''} ist fertig und kann abgeholt werden.${zeitenText}${betragText ? `\n${betragText}` : ''}${link ? `\n\nRechnung ansehen und bequem per Banking-App bezahlen:\n${link}` : ''}\n\n${signatur(firma)}`
  const waText = `${anredeKurz(K)} Ihr Fahrzeug ${a.fahrzeug?.kennzeichen || ''} ist fertig und kann abgeholt werden.${rechnung ? ` Rechnung ${eur(Number(rechnung.summe_brutto))}.` : gesamt ? ` Betrag ca. ${eur(gesamt)}.` : ''}${link ? ` Rechnung & Bezahlen: ${link}` : ''} Viele Grüße, ${firma?.name || ''}`
  const informiert = () => q(supabase.from('auftrag').update({ benachrichtigt_am: new Date().toISOString() }).eq('id', id)).then(state.reload)

  return (
    <div className="halle halle-auto">
      <div className="halle-kopf">
        <button className="start-knopf klein" onClick={() => nav('/halle')}>⌂ Halle</button>
        <h1>{a.auftragsnr}</h1>
        <button className="link" onClick={() => nav(`/auftraege/${id}`)}>Büro</button>
      </div>
      {offlineStand && <div className="hw gelb" style={{ marginBottom: 10 }}><Icon name="funk" /> Offline – Stand von {uhr(offlineStand)} Uhr. Status, Notizen und Fotos werden gespeichert und später übertragen.</div>}

      <div className="halle-zwei"><div>
      <div className="halle-karte">
        <div className="zeile-zwischen"><span className="kz gross">{a.fahrzeug?.kennzeichen || '–'}</span><Badge color={st.color}>{st.label}</Badge></div>
        <div>{[a.fahrzeug?.marke, a.fahrzeug?.modell].filter(Boolean).join(' ')}{a.km_stand ? ` · ${num(a.km_stand)} km` : ''}</div>
        <div style={{ marginTop: 6 }}><b>{K.anzeigename}</b>{a.kontakt_weg && <span className="muted"> · möchte {kontaktText(a.kontakt_weg) || a.kontakt_weg}</span>}</div>
        <KontaktKnoepfe K={K} wunsch={a.kontakt_weg} auftragId={id} betreff={`Auftrag ${a.auftragsnr}`} gross />
        <ProtokollKnopf auftrag={a} className="gross voll" />
      </div>

      {!a.unterschrieben_am && offen && (
        <Btn className={`gross voll ${a.status === 'angenommen' ? 'primary' : ''}`} onClick={() => nav(`/checkin?auftrag=${id}`)}><Icon name="pkw" /> Check-in durchführen</Btn>
      )}

      <div className="halle-karte">
        <h3>Auftrag</h3>
        <p style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>{a.kundenwunsch || '–'}</p>
        <div className="halle-tags">
          {a.kostengrenze != null ? <span className="gelb">Freigegeben bis {eur(a.kostengrenze)} netto</span> : <span>Mehrkosten: Rücksprache</span>}
          {a.schluessel_fach && <span><Icon name="schluessel" /> Fach {a.schluessel_fach}</span>}
          {a.tank != null && <span>⛽ {TANK[a.tank]}</span>}
          {a.warnleuchten?.map((w) => <span key={w} className="rot">⚠ {w}</span>)}
          {a.felgenschloss && <span>Felgenschloss dabei</span>}
          {a.abholung && <span><Icon name="uhr" /> Abholung {zeit(a.abholung)}</span>}
        </div>
      </div>

      <ZusatzHinweis key={`z${id}`} auftrag={a} positionen={pos} />
      {offen && (
        <div className="halle-knoepfe">
          {a.status === 'angenommen' && <Btn className={`gross ${a.unterschrieben_am ? 'primary' : ''}`} onClick={() => status('in_arbeit')} disabled={busy}>▶ Arbeit beginnen</Btn>}
          {a.status === 'in_arbeit' && <Btn className="gross primary" onClick={() => status('fertig')} disabled={busy}>✔ Fertig</Btn>}
          {a.status === 'fertig' && <>
            <Btn className="gross primary" onClick={() => setMail(true)}><Icon name="mail" /> Kunde: abholbereit{a.benachrichtigt_am ? ' (nochmal)' : ''}</Btn>
            {telNr(K) && <div className="halle-knoepfe zwei" style={{ margin: 0 }}>
              <a className="btn gross" href={kontaktLinks(K, waText).whatsapp} target="_blank" rel="noreferrer" ><Icon name="chat" /> WhatsApp öffnen</a>
              <a className="btn gross" href={kontaktLinks(K, waText).sms} ><Icon name="mail" /> SMS öffnen</a>
            </div>}
            {pos.length > 0 && !offlineStand && darf('rechnungen') && <Btn className="gross" disabled={busy} onClick={() => run(async () => { const r = await rechnungAusAuftrag(id, dialog, toast.err); if (!r) return false; nav(`/rechnungen/${r}`) })}><Icon name="rechnung" /> Rechnung erstellen</Btn>}
          </>}
        </div>
      )}
      {a.status === 'fertig' && !a.benachrichtigt_am && <Btn disabled={busy || demoMode || !!offlineStand} onClick={async () => { if (await dialog.confirm('Wurde der Kunde tatsächlich informiert?')) run(informiert, 'Kontakt bestätigt') }}>Kontakt als erfolgt bestätigen</Btn>}
      {a.benachrichtigt_am && <div className="muted" style={{ textAlign: 'center' }}>Kunde informiert am {datumZeit(a.benachrichtigt_am)}</div>}
      {(offen || a.status === 'abgerechnet') && <ZeitUhr ohneStart={a.status === 'angenommen'} key={`uhr-${uhrKey}`} auftragId={id} kennzeichen={a.fahrzeug?.kennzeichen} gesperrt={a.status === 'abgerechnet'} gross />}

      <div className="halle-karte">
        <div className="zeile-zwischen"><h3 style={{ margin: 0 }}>Positionen</h3><b>{eur(gesamt)}</b></div>
        {offen && <div className="halle-knoepfe" style={{ marginTop: 10 }}>
          <Btn className="gross primary" onClick={() => setDiktat(true)}><Icon name="mikro" /> Positionen diktieren</Btn>
          <div className="halle-knoepfe zwei" style={{ margin: 0 }}>
            <Btn className="gross" onClick={() => setScanTeil(true)}><Icon name="kamera" /> Teil oder Arbeit scannen</Btn>
            <Btn className="gross" onClick={() => setPaket(true)}>+ Paket</Btn>
          </div>
        </div>}
        {diktat && <Suspense fallback={null}><DiktatPositionen auftragId={id} kundeId={a.kunde_id} onClose={() => setDiktat(false)} onDone={state.reload} /></Suspense>}
        {scanTeil && <Scanner titel="Teil oder Arbeit scannen" hinweis="Packung oder Speisekarte in den Rahmen halten, kommt direkt in den Auftrag." bleibOffen onClose={() => setScanTeil(false)}
          onCode={(c) => run(async () => {
            if (codeLesen(c)?.art === 'karte') { buchen(c, a); return false }
            const ar = await artikelZuCode(supabase, q, c)
            if (!ar) throw new Error(`Kein Artikel mit Code ${c}`)
            const da = await q(supabase.from('auftragsposition').select('id, pos, artikel_id, menge').eq('auftrag_id', id))
            const gleich = da.find((p) => p.artikel_id === ar.id)
            if (gleich) await rpc('menge_plus', { p_tabelle: 'auftragsposition', p_id: gleich.id })
            else await q(supabase.from('auftragsposition').insert({ auftrag_id: id, pos: da.length ? Math.max(...da.map((p) => p.pos)) + 1 : 1, artikel_id: ar.id, bezeichnung: ar.bezeichnung, menge: 1, einheit: ar.einheit, einzelpreis_netto: await rpc('vk_preis', { p_artikel: ar.id, p_kunde: a.kunde_id }), ek_netto: ar.ek_netto, ust_satz: Number(ar.ust_satz) }))
            state.reload()
          }, `${c} hinzugefügt`)} />}
        {paket && <PaketWahl auftragId={id} onClose={() => setPaket(false)} onDone={state.reload} />}
        {!pos.length && <p className="muted">Noch keine Positionen – am PC unter „Büro“ eintragen.</p>}
        {pos.map((p) => (
          <div key={p.id} className="pos-zeile"><span>{num(p.menge)} {p.einheit} {p.bezeichnung}<TeilNr p={p} /></span><span>{eur(p.menge * p.einzelpreis_netto * (1 - (p.rabatt_prozent || 0) / 100))}</span></div>
        ))}
        <p className="muted" style={{ marginBottom: 0, fontSize: '.8rem' }}>Beträge netto, Summe brutto</p>
      </div>

      </div><div>
      {a.fahrzeug && <Btn className="gross voll" onClick={() => setEtikett(true)}>Etikett drucken (Ölzettel, QR-Code …)</Btn>}
      {etikett && <Etiketten fahrzeug={a.fahrzeug} auftrag={a} positionen={pos} onClose={() => setEtikett(false)} />}
      {offen && <ZusatzKarte auftrag={a} positionen={pos} />}

      <div className="halle-karte"><h3>👥 Team-Chat</h3><ChatThread kanal="team" auftragId={id} hoehe={220} /></div>
      {a.fahrzeug && <DurchsichtKarte auftrag={a} gesperrt={!offen} onChange={() => { setFrKey((k) => k + 1); state.reload() }} />}
      <FreigabeKarte key={`freigabe-${frKey}`} auftrag={a} onChange={state.reload} gross />
      <FotoKarte auftragId={id} gross />

      <div className="halle-karte">
        <h3>Notiz für die Werkstatt</h3>
        {a.interne_notiz && <pre className="notizen">{a.interne_notiz}</pre>}
        <textarea rows={2} value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. Teil bestellt, kommt morgen" aria-label="Neue Notiz" />
        <div className="actions" style={{ marginTop: 8 }}>
          <Diktat onText={(t) => setNotiz((n) => [n, t].filter(Boolean).join(' '))} />
          <Btn onClick={notizSpeichern} disabled={busy || !notiz.trim()}>Notiz speichern</Btn>
        </div>
      </div>

      {offen && a.status !== 'fertig' && <div className="halle-knoepfe">
        <Btn onClick={() => setMail('eingang')}><Icon name="mail" /> Eingangsbestätigung vorbereiten</Btn>
        <Btn onClick={() => setMail('rueckfrage')}><Icon name="mail" /> Rücksprache vorbereiten</Btn>
      </div>}
      </div></div>
      {typeof mail === 'string' && <NachrichtModal titel="Kundenkontakt vorbereiten" kunde={K} art="assistent" auftragId={id} an={K.email || ''} betreff={mail === 'eingang' ? 'Ihr Fahrzeug ist eingetroffen' : 'Rücksprache zu Ihrem Fahrzeug'} text={kontaktEntwurf(mail, { kennzeichen: a.fahrzeug?.kennzeichen, firma: firma?.name })} onClose={() => setMail(false)} />}
      {mail === true && <NachrichtModal titel="Kunde informieren: abholbereit" kunde={K} art="abholbereit" auftragId={id} an={K.email || ''}
        betreff={`Ihr Fahrzeug ${a.fahrzeug?.kennzeichen || ''} ist abholbereit`} text={abholText}
        onClose={() => setMail(false)} onSent={informiert} />}
    </div>
  )
}
