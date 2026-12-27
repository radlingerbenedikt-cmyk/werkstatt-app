import { emailFehler, kennzeichenFehler, pruefen, zwischen } from './lib/gueltig'
import { isoDatum } from './lib/format'
import { useState } from 'react'
import Icon from './Icon'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, In, Loading, Modal, Sel, Txt, useAction, useDialog, useForm, useLoad } from './ui'
import { clean, datum, datumZeit, download } from './lib/format'
import { dokumentDaten, fuelle, vorlagenFuer } from './lib/dokumente'
import { summen } from './lib/steuer'
import { dokumentPdf } from './lib/dokument-pdf'
import { NachrichtModal, Unterschrift } from './Annahme'
import { signatur } from './MailVersand'
import PdfViewer from './PdfViewer'
import { useAendern } from './useAendern'

const LEER = { art: 'haftpflicht', unfall_am: '', unfall_ort: '', hergang: '', polizei_az: '', versicherung: '', versicherung_email: '', schadennummer: '', versicherungsnr: '', gegner_name: '', gegner_kennzeichen: '', gutachter: '', gutachten_nr: '', anwalt: '', selbstbeteiligung: '', vorsteuerabzug: false }
const ARTEN = [{ value: 'haftpflicht', label: 'Haftpflicht (Gegner zahlt)' }, { value: 'vollkasko', label: 'Vollkasko' }, { value: 'teilkasko', label: 'Teilkasko' }]
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }

/** Karte am Auftrag: Schadendaten erfassen, Dokumente füllen, unterschreiben, verschicken */
export default function Unfallakte({ auftrag, positionen = [] }) {
  const { firma } = useFirma()
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [form, setForm] = useState(false)
  const [neu, setNeu] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [mail, setMail] = useState(null)
  const state = useLoad(async () => {
    const [unfall, doks, vorlagen] = await Promise.all([q(supabase.from('unfall').select('*').eq('auftrag_id', auftrag.id).maybeSingle()), q(supabase.from('dokument').select('*').eq('auftrag_id', auftrag.id).order('erstellt_am')), q(supabase.from('dokument_vorlage').select('*').order('sort'))])
    return { unfall, doks, vorlagen }
  }, [auftrag.id])
  const d = state.data
  const braucht = (x) => d.vorlagen.find((v) => v.id === x.vorlage_id)?.unterschrift
  const bauen = (x) => dokumentPdf({ F: firma, d: x, mitUnterschrift: braucht(x) })
  const start = (v) => {
    const { brutto } = summen(positionen, { klein: firma?.kleinunternehmer, standard: firma?.standard_ust })
    setNeu({ vorlage: v, ...fuelle(v.text, dokumentDaten({ firma, auftrag, kunde: auftrag.kunde, fahrzeug: auftrag.fahrzeug, unfall: d.unfall, brutto })) })
  }
  if (!d) return <Card title="Unfall & Versicherung"><Loading state={state} /></Card>
  const u = d.unfall
  return <Card title="Unfall & Versicherung" actions={<Btn onClick={() => setForm(true)}>{u ? 'Schadendaten' : '+ Unfallschaden'}</Btn>}>
    {!u ? <p className="muted" style={{ margin: 0 }}>Bei einem Unfallschaden hier die Daten erfassen. Danach füllt die App Abtretung, Zahlungsanweisung und Schreiben an die Versicherung automatisch aus.</p> : <>
      <dl className="kv"><dt>Schaden</dt><dd>{ARTEN.find((a) => a.value === u.art).label} · {datum(u.unfall_am)}{u.unfall_ort && `, ${u.unfall_ort}`}</dd><dt>Versicherung</dt><dd>{u.versicherung || '–'} · Schadennr. {u.schadennummer || '–'}</dd></dl>
      <div className="actions" style={{ margin: '10px 0', flexWrap: 'wrap' }}>{vorlagenFuer(d.vorlagen, u.art).map((v) => <Btn key={v.id} className="small" onClick={() => start(v)}>+ {v.titel}</Btn>)}</div>
    </>}
    {d.doks.map((x) => <div key={x.id} className="dok-zeile"><span><b>{x.titel}</b> <span className="muted">{datumZeit(x.unterschrieben_am || x.erstellt_am)}</span> {x.widerrufen_am ? <Badge color="rot">widerrufen</Badge> : x.unterschrieben_am ? <Badge color="gruen">unterschrieben</Badge> : braucht(x) ? <Badge color="gelb">Unterschrift fehlt</Badge> : null}</span>
      <span className="actions"><Btn className="small" disabled={busy} onClick={() => run(async () => setPdf({ bytes: await bauen(x), titel: x.titel }))}>PDF</Btn>
        {!x.widerrufen_am && <Btn className="small" onClick={() => setMail(x)}><Icon name="mail" /> Senden</Btn>}
        {!x.unterschrieben_am && braucht(x) && <Btn className="small" variant="primary" onClick={() => setNeu({ dokument: x, vorlage: d.vorlagen.find((v) => v.id === x.vorlage_id), text: x.text, fehlt: [] })}>Unterschreiben</Btn>}
        {!x.unterschrieben_am ? <Btn className="small" aria-label={`${x.titel} löschen`} onClick={async () => (await dialog.confirm(`„${x.titel}“ löschen?`, { ok: 'Löschen', danger: true })) && run(async () => { await q(supabase.from('dokument').delete().eq('id', x.id)); state.reload() })}>🗑</Btn>
          : !x.widerrufen_am && <Btn className="small" onClick={async () => (await dialog.confirm(`„${x.titel}“ als widerrufen markieren? Das lässt sich nicht rückgängig machen.`, { ok: 'Widerrufen', danger: true })) && run(async () => { await q(supabase.from('dokument').update({ widerrufen_am: new Date().toISOString() }).eq('id', x.id)); state.reload() })}>Widerruf</Btn>}</span></div>)}
    {form && <UnfallForm auftragId={auftrag.id} u={u} onClose={() => setForm(false)} onSaved={() => { setForm(false); state.reload() }} />}
    {neu && <DokumentModal neu={neu} auftrag={auftrag} onClose={() => setNeu(null)} onSaved={() => { setNeu(null); state.reload() }} />}
    {pdf && <PdfViewer bytes={pdf.bytes} titel={pdf.titel} onClose={() => setPdf(null)} onSave={() => download(pdf.bytes, `${auftrag.auftragsnr}_${pdf.titel.replace(/[^\wäöüÄÖÜß]+/g, '_')}.pdf`, 'application/pdf')} />}
    {mail && <NachrichtModal titel="An Versicherung senden" art="dokument" auftragId={auftrag.id} an={u?.versicherung_email || ''} betreff={`${mail.titel}${u?.schadennummer ? ` – Schadennummer ${u.schadennummer}` : ''}${auftrag.fahrzeug?.kennzeichen ? ` – ${auftrag.fahrzeug.kennzeichen}` : ''}`}
      text={`Sehr geehrte Damen und Herren,\n\nanbei erhalten Sie das Dokument „${mail.titel}“ zum Schaden vom ${datum(u?.unfall_am)}${u?.schadennummer ? ` (Schadennummer ${u.schadennummer})` : ''}.\n\n${signatur(firma)}`}
      anhaenge={async () => [{ dateiname: `${mail.titel.replace(/[^\wäöüÄÖÜß]+/g, '_')}.pdf`, base64: b64(await bauen(mail)), typ: 'application/pdf' }]} onClose={() => setMail(null)} />}
  </Card>
}

function UnfallForm({ auftragId, u, onClose, onSaved }) {
  const aendern = useAendern(u)
  const [f, set] = useForm({ ...LEER, ...Object.fromEntries(Object.entries(u || {}).map(([k, v]) => [k, v ?? ''])) })
  const [run, busy] = useAction()
  const speichern = () => run(async () => {
    pruefen([['Unfalldatum', f.unfall_am, (v) => (v && v > isoDatum() ? 'Der Tag liegt in der Zukunft' : ''), u?.unfall_am], ['E-Mail der Versicherung', f.versicherung_email, emailFehler, u?.versicherung_email], ['Kennzeichen des Gegners', f.gegner_kennzeichen, kennzeichenFehler, u?.gegner_kennzeichen], ['Selbstbeteiligung', f.selbstbeteiligung, zwischen(0, 100000), u?.selbstbeteiligung]])
    const { id, erstellt_am: _e, auftrag_id: _a, ...rest } = f
    const z = clean(rest, ['selbstbeteiligung'])
    if (id) { if (!(await aendern('unfall', z))) return false } else await q(supabase.from('unfall').insert({ ...z, auftrag_id: auftragId }))
    onSaved()
  }, 'Schadendaten gespeichert')
  const p = { f, set }, kasko = f.art !== 'haftpflicht'
  return <Modal title="Schadendaten" onClose={onClose} wide footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
    <div className="form"><Sel {...p} k="art" label="Schadensart" options={ARTEN} /><In {...p} k="unfall_am" label="Unfalldatum" type="date" /><In {...p} k="unfall_ort" label="Unfallort" /><In {...p} k="polizei_az" label="Polizei-Aktenzeichen" />
      <In {...p} k="versicherung" label={kasko ? 'Kaskoversicherung' : 'Versicherung des Gegners'} /><In {...p} k="versicherung_email" label="E-Mail der Versicherung" type="email" /><In {...p} k="schadennummer" label="Schadennummer" /><In {...p} k="versicherungsnr" label="Versicherungsnummer" />
      {!kasko && <><In {...p} k="gegner_name" label="Unfallgegner" /><In {...p} k="gegner_kennzeichen" label="Kennzeichen Gegner" /></>}
      {kasko && <In {...p} k="selbstbeteiligung" label="Selbstbeteiligung (€)" inputMode="decimal" />}
      <In {...p} k="gutachter" label="Sachverständiger" /><In {...p} k="gutachten_nr" label="Gutachten-Nr." /><In {...p} k="anwalt" label="Rechtsanwalt" /><In {...p} k="vorsteuerabzug" type="checkbox" label="Kunde ist vorsteuerabzugsberechtigt" />
      <Txt {...p} k="hergang" label="Unfallhergang" /></div>
  </Modal>
}

function DokumentModal({ neu, auftrag, onClose, onSaved }) {
  const v = neu.vorlage, alt = neu.dokument
  const [text, setText] = useState(neu.text)
  const [name, setName] = useState(auftrag.kunde?.anzeigename || '')
  const [sig, setSig] = useState(null)
  const [run, busy] = useAction()
  const aendern = useAendern(alt)
  const speichern = (mit) => run(async () => {
    if (mit && (!sig || !name.trim())) throw new Error('Name und Unterschrift fehlen')
    const z = { text, ...(mit ? { unterschrift: sig, unterschrift_name: name.trim(), unterschrieben_am: new Date().toISOString() } : {}) }
    if (alt) { if (!(await aendern('dokument', z))) return false }
    else await q(supabase.from('dokument').insert({ ...z, auftrag_id: auftrag.id, vorlage_id: v.id, titel: v.titel }))
    onSaved()
  }, mit ? 'Unterschrieben und gespeichert' : 'Dokument gespeichert')
  return <Modal title={v.titel} onClose={onClose} eingaben={!!sig || undefined} wide footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant={v.unterschrift ? 'default' : 'primary'} onClick={() => speichern(false)} disabled={busy}>{v.unterschrift ? 'Ohne Unterschrift speichern' : 'Speichern'}</Btn>{v.unterschrift && <Btn variant="primary" onClick={() => speichern(true)} disabled={busy || !sig}>Unterschreiben</Btn>}</>}>
    {!v.geprueft_am && <div className="hinweis">Diese Vorlage ist ein ungeprüfter Entwurf. Bitte rechtlich prüfen lassen und unter „Dokumente → Vorlagen“ freigeben.</div>}
    {neu.fehlt.length > 0 && <div className="hinweis">Es fehlt noch: {neu.fehlt.join(', ')}. Die Lücken kannst du unten ausfüllen oder in den Schadendaten ergänzen.</div>}
    <div className="form"><label className="field wide"><span>Text</span><textarea aria-label="Text" rows={16} value={text} onChange={(e) => { setText(e.target.value) }} /></label></div>
    {v.unterschrift && <><h3>Unterschrift Kunde</h3><label className="field"><span>Name</span><input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} /></label><Unterschrift onChange={setSig} /></>}
  </Modal>
}
