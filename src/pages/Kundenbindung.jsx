import { nurAktive } from '../lib/daten'
import Kundenbonus from "../Kundenbonus"
import { useMemo, useState } from 'react'
import Icon from '../Icon'
import { useNavigate } from 'react-router-dom'
import { supabase, q, demoMode } from '../supabase'
import { useFirma } from '../App'
import { AeltereLaden, Badge, Btn, Card, Field, Loading, Modal, Page, Stat, Stueckweise, Table, useAction, useDialog, useLoad } from '../ui'
import { datum, datumZeit, isoDatum } from '../lib/format'
import { mailSenden } from '../MailVersand'
import { mitVermerk } from '../lib/versand'
import { NUR_MIT_EINWILLIGUNG, einwilligungen, empfaengerTeilen, wegErlaubt } from '../lib/werbung'
import { bremseErinnerungen } from '../lib/bremse'
import { TYPEN, VORLAGEN, fuellen, kurzFuerWhatsApp, verlaufTyp, waNr } from '../lib/kundentexte'

import { KAMPAGNEN, kampagnenVorlage, kampagnenEmpfaenger } from '../lib/servicekampagnen'

const REITER = [['erinnerungen', 'Erinnerungen'], ['bewertung', 'Bewertungen'], ['aktion', 'Aktion / Rundmail'], ['verlauf', 'Verlauf'], ['bonus', 'Bonus']]
const einwLaden = () => q(supabase.from('einwilligung').select('kunde_id, zweck, widerrufen_am').is('widerrufen_am', null)).catch(() => []).then(einwilligungen)
/** HU, Reifen und Service rechnet die Datenbank aus, die Bremsflüssigkeit kommt aus den eingetragenen Wartungen dazu */
const erinnerungenLaden = async () => {
  const [basis, wartung] = await Promise.all([q(supabase.from('v_erinnerungen').select('*')).then(nurAktive), q(supabase.from('wartungsintervall').select('fahrzeug_id, arbeit, faellig_am, erstellt_am').ilike('arbeit', 'bremsfl%')).catch(() => [])])
  if (!wartung.length) return basis
  const ids = [...new Set(wartung.map((w) => w.fahrzeug_id))]
  const [fahrzeuge, auftraege, gesendet] = await Promise.all([
    q(supabase.from('fahrzeug').select('id, aktiv, kennzeichen, marke, modell, kunde(*)').in('id', ids)),
    q(supabase.from('auftrag').select('fahrzeug_id, annahme_am, status, auftragsposition(bezeichnung)').in('fahrzeug_id', ids)),
    q(supabase.from('kunde_nachricht').select('bezug').like('bezug', 'bremse:%').eq('status', 'gesendet')),
  ])
  return [...basis, ...bremseErinnerungen({ wartung, fahrzeuge, auftraege, gesendet: gesendet.map((g) => g.bezug), heute: isoDatum() })]
}
const protokoll = (zeilen) => q(supabase.from('kunde_nachricht').insert(zeilen))

export default function Kundenbindung() {
  const [reiter, setReiter] = useState('erinnerungen')
  const [tick, setTick] = useState(0)
  const zahlen = useLoad(async () => {
    const [e, b, einw] = await Promise.all([erinnerungenLaden(), q(supabase.from('v_bewertung_offen').select('kunde_id')), einwLaden()])
    return { e, b: b.filter((x) => einw.mail.has(x.kunde_id)) }
  }, [tick])
  const neu = () => setTick((t) => t + 1)
  return (
    <Page title="Kunden binden" sub="Erinnern, nach Bewertungen fragen, Aktionen verschicken – damit Kunden wiederkommen">
      {zahlen.data && (
        <div className="stats">
          <Stat label="HU-Erinnerungen" value={zahlen.data.e.filter((x) => x.typ === 'hu').length} />
          <Stat label="Reifenwechsel" value={zahlen.data.e.filter((x) => x.typ.startsWith('reifen')).length} />
          <Stat label="Bremsflüssigkeit" value={zahlen.data.e.filter((x) => x.typ === 'bremse').length} />
          <Stat label="Lange nicht da" value={zahlen.data.e.filter((x) => x.typ === 'inspektion').length} />
          <Stat label="Bewertung anfragen" value={zahlen.data.b.length} />
        </div>
      )}
      <div className="reiter">
        {REITER.map(([k, l]) => <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setReiter(k)}>{l}</button>)}
      </div>
      {reiter === 'erinnerungen' && <ErinnerungListe quelle="v_erinnerungen" tick={tick} onChange={neu} />}
      {reiter === 'bewertung' && <ErinnerungListe quelle="v_bewertung_offen" typ="bewertung" tick={tick} onChange={neu} />}
      {reiter === 'aktion' && <Aktion onChange={neu} />}
      {reiter === 'verlauf' && <Verlauf tick={tick} />}
      {reiter === 'bonus' && <Kundenbonus />}
    </Page>
  )
}

/* ---------- Erinnerungen / Bewertungen ---------- */
function ErinnerungListe({ quelle, typ: festTyp, tick, onChange }) {
  const { firma } = useFirma()
  const [run] = useAction()
  const dialog = useDialog()
  const [wahl, setWahl] = useState(new Set())
  const [versand, setVersand] = useState(null)
  const einw = useLoad(einwLaden, [tick])
  const darf = (z, weg) => !!einw.data?.[weg].has(z.kunde_id)
  const gesperrt = (z, weg) => NUR_MIT_EINWILLIGUNG.includes(z.typ) && !darf(z, weg)
  const offen = (z, weg) => !!z.telefon && wegErlaubt(z, weg, einw.data?.telefon)
  const state = useLoad(() => (festTyp ? q(supabase.from(quelle).select('*')) : erinnerungenLaden()), [tick])
  const rows = (state.data || []).map((z, i) => ({ ...z, typ: festTyp || z.typ, schluessel: `${z.bezug || z.rechnung_id}-${i}`, bezug: z.bezug || (festTyp === 'bewertung' ? `bew:${z.rechnung_id}` : null) }))
    // Das Dringendste zuerst: Die Liste zeigt anfangs nur einen Teil
    .sort((x, y) => (festTyp === 'bewertung' ? (darf(y, 'mail') || darf(y, 'telefon')) - (darf(x, 'mail') || darf(x, 'telefon')) : (x.datum || '').localeCompare(y.datum || '') || (x.kunde || '').localeCompare(y.kunde || '')))
  const gruppen = festTyp ? [[festTyp, rows]] : Object.keys(TYPEN).map((t) => [t, rows.filter((r) => r.typ === t)]).filter(([, l]) => l.length)

  const erledigt = (z, kanal) => run(async () => {
    const v = VORLAGEN[z.typ]
    await protokoll([{ kunde_id: z.kunde_id, fahrzeug_id: z.fahrzeug_id || null, typ: verlaufTyp(z.typ), bezug: z.bezug, kanal, empfaenger: kanal === 'telefon' ? z.telefon : z.telefon, betreff: fuellen(v.betreff, z, firma), text: kanal === 'telefon' ? 'angerufen' : kurzFuerWhatsApp(fuellen(v.text, z, firma), firma) }])
    onChange()
  }, kanal === 'telefon' ? 'Als angerufen vermerkt' : 'Als per WhatsApp erinnert vermerkt')
  const abmelden = async (z) => {
    if (!(await dialog.confirm(`${z.kunde} künftig nicht mehr erinnern?\n\nDamit endet auch eine Einwilligung in Werbung. Beides lässt sich beim Kunden unter „Datenschutz“ wieder eintragen, wenn er zustimmt.`, { title: 'Nicht mehr erinnern', ok: 'Nicht mehr erinnern' }))) return false
    run(async () => { await q(supabase.from('kunde').update({ erinnerung_ok: false }).eq('id', z.kunde_id)); onChange() })
  }
  const toggle = (k) => setWahl((w) => { const n = new Set(w); if (n.has(k)) n.delete(k); else n.add(k); return n })

  return (
    <>
      <Loading state={state} />
      {state.data && !rows.length && <Card><p className="muted" style={{ margin: 0 }}>{festTyp === 'bewertung' ? 'Gerade niemand – Kunden erscheinen hier ein paar Tage nach der Rechnung.' : 'Gerade niemand zu erinnern 👍 (HU-Termine, Reifenwechsel im Frühjahr/Herbst, Kunden ohne Besuch seit einem Jahr).'}</p></Card>}
      {festTyp === 'bewertung' && rows.length > 0 && <div className="info">Die Bitte um eine Bewertung gilt als Werbung. Sie geht deshalb nur an Kunden mit Einwilligung. Die trägst du beim Kunden unter „Datenschutz“ ein.</div>}
      {festTyp === 'bewertung' && !firma?.bewertung_link && rows.length > 0 && <div className="hinweis">Trage in den Einstellungen deinen Google-Bewertungslink ein (Google Unternehmensprofil → „Bewertungen erhalten“).</div>}
      {gruppen.map(([typ, liste]) => {
        const mitMail = liste.filter((z) => z.email && darf(z, 'mail'))
        const gew = liste.filter((z) => z.email && !gesperrt(z, 'mail') && wahl.has(z.schluessel))
        return (
          <Card key={typ} title={`${TYPEN[typ].icon} ${TYPEN[typ].label} (${liste.length})`} actions={liste.some((z) => z.email && !gesperrt(z, 'mail')) && <>
            <Btn className="small" disabled={!mitMail.length} onClick={() => setWahl((w) => { const n = new Set(w); const alle = mitMail.every((z) => n.has(z.schluessel)); mitMail.forEach((z) => (alle ? n.delete(z.schluessel) : n.add(z.schluessel))); return n })}>Alle mit Einwilligung</Btn>
            <Btn className="small" variant="primary" disabled={!gew.length} onClick={() => setVersand({ typ, rows: gew })}><Icon name="mail" /> {gew.length || ''} per E-Mail</Btn>
          </>}>
            <Stueckweise liste={liste} erste={15}>{(z) => {
              const text = kurzFuerWhatsApp(fuellen(VORLAGEN[typ].text, z, firma), firma)
              return (
                <div key={z.schluessel} className="freigabe-zeile">
                  <label className="kaestchen"><input type="checkbox" aria-label={`${z.kunde} auswählen`} disabled={!z.email || gesperrt(z, 'mail')} checked={wahl.has(z.schluessel) && !gesperrt(z, 'mail')} onChange={() => toggle(z.schluessel)} /></label>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <b>{z.kunde}</b>{z.kennzeichen && ` · ${z.kennzeichen}`}{z.fahrzeug && <span className="muted"> {z.fahrzeug}</span>}
                    <div className="muted" style={{ fontSize: '.85rem' }}>{z.info || (z.rechnungsnr && `Rechnung ${z.rechnungsnr} vom ${datum(z.rechnungsdatum)}`)} · {z.email || <i>keine E-Mail</i>}{z.telefon && ` · ${z.telefon}`}</div>
                    {einw.data && !darf(z, 'mail') && <a href={`#/kunden/${z.kunde_id}`} style={{ fontSize: '.85rem' }}>Keine Einwilligung für E-Mail-Werbung</a>}
                    {einw.data && z.telefon && !offen(z, 'whatsapp') && <a href={`#/kunden/${z.kunde_id}`} style={{ fontSize: '.85rem', display: 'block' }}>{offen(z, 'anruf') ? 'Keine Einwilligung für WhatsApp' : 'Keine Einwilligung für Anruf und WhatsApp'}</a>}
                  </div>
                  <div className="actions">
                    {offen(z, 'whatsapp') && <a className="btn small" href={`https://wa.me/${waNr(z.telefon)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Icon name="chat" /> WhatsApp öffnen</a>}
                    {offen(z, 'whatsapp') && <Btn className="small" onClick={async () => { if (await dialog.confirm('WhatsApp-Nachricht tatsächlich versandt?')) erledigt(z, 'whatsapp') }}>WhatsApp versandt</Btn>}
                    {offen(z, 'anruf') && <Btn className="small" onClick={() => erledigt(z, 'telefon')}><Icon name="telefon" /> angerufen</Btn>}
                    <Btn className="small" onClick={() => abmelden(z)}>Nicht mehr erinnern</Btn>
                  </div>
                </div>
              )
            }}</Stueckweise>
          </Card>
        )
      })}
      {versand && <SammelVersand typ={versand.typ} rows={versand.rows} onClose={() => setVersand(null)} onDone={() => { setWahl(new Set()); onChange() }} />}
    </>
  )
}

/* ---------- Versand an mehrere ---------- */
export function SammelVersand({ typ, rows, bezug, vorlage, onClose, onDone }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [betreff, setBetreff] = useState(vorlage?.betreff ?? VORLAGEN[typ].betreff)
  const [text, setText] = useState(vorlage?.text ?? VORLAGEN[typ].text)
  const [stand, setStand] = useState(null)
  const [freigabe, setFreigabe] = useState(false)
  const einw = useLoad(einwLaden)
  const mitMail = typ === 'aktion' ? kampagnenEmpfaenger(rows) : rows.filter((z) => z.email)
  const { senden: empf, ohne, erweiterbar } = empfaengerTeilen(typ, mitMail, einw.data?.mail || new Set(), freigabe)
  const bsp = empf[0]

  const senden = () => run(async () => {
    if (!text.includes('{abmelden}')) throw new Error('Der Platzhalter {abmelden} muss im Text bleiben. Kunden müssen sich abmelden können.')
    if (typ === 'aktion' && /…/.test(text)) throw new Error('Bitte den Text der Aktion ausfüllen (statt „…“).')
    const ergebnis = { ok: 0, fehler: [] }
    // Frisch prüfen: Einwilligungen können inzwischen widerrufen sein
    const jetzt = empfaengerTeilen(typ, mitMail, (await einwLaden()).mail, freigabe).senden
    for (let i = 0; i < jetzt.length; i++) {
      const z = jetzt[i]
      setStand({ i: i + 1, n: jetzt.length })
      const b = fuellen(betreff, z, firma)
      const t = fuellen(text, z, firma)
      const log = { kunde_id: z.kunde_id, fahrzeug_id: z.fahrzeug_id || null, typ: verlaufTyp(typ), bezug: z.bezug || bezug || null, kanal: 'email', empfaenger: z.email, betreff: b, text: t }
      try {
        const { vermerkt } = await mitVermerk(async () => demoMode ? null : mailSenden({ an: z.email, betreff: b, text: t, antwortAn: firma?.email, anhaenge: [] }),
          ({ status, fehler }) => protokoll([{ ...log, status, ...(fehler ? { fehler } : {}) }]))
        ergebnis.ok++
        // Ohne Vermerk stünde der Kunde beim nächsten Mal wieder auf der Liste
        if (!vermerkt) { ergebnis.fehler.push(`${z.kunde}: E-Mail ist verschickt, aber nicht vermerkt. Versand angehalten, ${jetzt.length - i - 1} E-Mails sind noch offen.`); break }
      } catch (e) {
        ergebnis.fehler.push(`${z.kunde}: ${e.message}`)
        if (e.grenze) { ergebnis.fehler.push(`Versand angehalten. ${jetzt.length - i} E-Mails sind noch offen.`); break }
      }
    }
    setStand({ fertig: true, ...ergebnis })
    onDone()
  })

  if (stand?.fertig) {
    return (
      <Modal title="Versand abgeschlossen" onClose={onClose} footer={<Btn variant="primary" onClick={onClose}>Schließen</Btn>}>
        <div className="info">✔ {stand.ok} E-Mail{stand.ok === 1 ? '' : 's'} {demoMode ? 'würden verschickt (Demo – nichts verschickt, aber im Verlauf vermerkt)' : 'verschickt'}.</div>
        {stand.fehler.length > 0 && <div className="fehler">{stand.fehler.map((f) => <div key={f}>{f}</div>)}</div>}
      </Modal>
    )
  }
  return (
    <Modal title={`${TYPEN[typ].icon} ${TYPEN[typ].label}: ${empf.length} E-Mail${empf.length === 1 ? '' : 's'}`} onClose={onClose} wide
      footer={<><Btn onClick={onClose} disabled={busy}>Abbrechen</Btn><Btn variant="primary" onClick={senden} disabled={busy || !empf.length}>{busy && stand ? `Sende ${stand.i}/${stand.n} …` : demoMode ? `An ${empf.length} senden (Demo)` : `An ${empf.length} senden`}</Btn></>}>
      {rows.length > mitMail.length && <div className="hinweis">{rows.length - mitMail.length} ohne gültige oder mit doppelter E-Mail-Adresse.</div>}
      {einw.data && ohne.length > 0 && !freigabe && <div className="hinweis">{ohne.length} ohne Einwilligung in Werbung – sie bekommen keine E-Mail.</div>}
      <div className="form">
        <Field label="Betreff" wide><input value={betreff} onChange={(e) => setBetreff(e.target.value)} /></Field>
        <Field label="Text – Platzhalter wie {anrede}, {kennzeichen}, {fahrzeug} werden je Kunde ersetzt" wide><textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      {bsp && <>
        <div className="label">Vorschau für {bsp.kunde}</div>
        <pre className="mail-text"><b>{fuellen(betreff, bsp, firma)}</b>{'\n\n'}{fuellen(text, bsp, firma)}</pre>
      </>}
      {erweiterbar && ohne.length > 0 && <label className="field check"><input type="checkbox" checked={freigabe} onChange={e => setFreigabe(e.target.checked)} /><span>Auch an {ohne.length} ohne Einwilligung senden. Ich habe für sie alle Voraussetzungen des § 7 Abs. 3 UWG geprüft.</span></label>}
      <p className="muted">Ein fehlender Widerspruch allein erlaubt keine Werbung. Auch Erinnerungen können Werbung sein.</p>
    </Modal>
  )
}

/* ---------- Aktion / Rundmail ---------- */
function Aktion({ onChange }) {
  const [f, setF] = useState({ art: 'alle', marke: '', reifen: 'egal', monate: 0, einw: 'ja' })
  const [versand, setVersand] = useState(false)
  const [kampagne, setKampagne] = useState('oel')
  const [auswahl, setAuswahl] = useState([])
  const state = useLoad(async () => {
    const [kunden, fz, reifen, auftraege, einw] = await Promise.all([
      q(supabase.from('kunde').select('id, anzeigename, anrede, vorname, nachname, firmenname, typ, email, mobil, telefon, portal_token, portal_bis, ist_kooperationspartner').eq('aktiv', true).eq('erinnerung_ok', true)),
      q(supabase.from('fahrzeug').select('kunde_id, marke, kennzeichen').eq('aktiv', true)),
      q(supabase.from('reifeneinlagerung').select('kunde_id').eq('status', 'eingelagert')),
      q(supabase.from('auftrag').select('kunde_id, annahme_am').neq('status', 'storniert')),
      q(supabase.from('einwilligung').select('kunde_id').eq('zweck', 'werbung_email').is('widerrufen_am', null)).catch(() => []),
    ])
    const ja = new Set(einw.map((e) => e.kunde_id))
    const letzter = new Map()
    auftraege.forEach((a) => { if (!letzter.has(a.kunde_id) || letzter.get(a.kunde_id) < a.annahme_am) letzter.set(a.kunde_id, a.annahme_am) })
    const rs = new Set(reifen.map((r) => r.kunde_id))
    return kunden.filter((k) => !k.ist_kooperationspartner).map((k) => ({
      ...k, kunde_id: k.id, kunde: k.anzeigename, telefon: k.mobil || k.telefon,
      marken: fz.filter((x) => x.kunde_id === k.id).map((x) => x.marke || '').join(' '),
      kennzeichen: fz.find((x) => x.kunde_id === k.id)?.kennzeichen || '',
      einwilligung: ja.has(k.id), reifen: rs.has(k.id), letzter: letzter.get(k.id),
    }))
  }, [])
  const liste = useMemo(() => (state.data || []).filter((k) =>
    (f.art === 'alle' || k.typ === f.art)
    && (f.einw !== 'ja' || k.einwilligung)
    && (!f.marke || k.marken.toLowerCase().includes(f.marke.toLowerCase()))
    && (f.reifen === 'egal' || (f.reifen === 'mit') === k.reifen)
    && (!Number(f.monate) || !k.letzter || new Date(k.letzter) < new Date(Date.now() - Number(f.monate) * 30.4 * 86400000))), [state.data, f])
  const mitMail = kampagnenEmpfaenger(liste.filter(k => auswahl.includes(k.kunde_id)))
  return (
    <Card title="Aktion an ausgewählte Kunden" actions={<Btn variant="primary" disabled={!mitMail.length} onClick={() => setVersand(true)}><Icon name="mail" /> Aktion an {mitMail.length} senden</Btn>}>
      <div className="form">
        <Field label="Kampagne"><select value={kampagne} onChange={e => { const key = e.target.value; setKampagne(key); setAuswahl([]); setF(old => ({ ...old, monate: KAMPAGNEN[key].monate, reifen: KAMPAGNEN[key].reifen })) }}>{Object.entries(KAMPAGNEN).map(([key,k]) => <option key={key} value={key}>{k.label}</option>)}</select></Field>
        <Field label="Einwilligung in Werbung"><select value={f.einw} onChange={(e) => { setAuswahl([]); setF({ ...f, einw: e.target.value }) }}><option value="ja">nur mit Einwilligung</option><option value="egal">alle zeigen (§ 7 Abs. 3 UWG selbst prüfen)</option></select></Field>
        <Field label="Kunden"><select value={f.art} onChange={(e) => setF({ ...f, art: e.target.value })}><option value="alle">alle</option><option value="privat">nur Privat</option><option value="gewerbe">nur Gewerbe</option></select></Field>
        <Field label="Fahrzeugmarke enthält"><input value={f.marke} onChange={(e) => setF({ ...f, marke: e.target.value })} placeholder="z. B. BMW" /></Field>
        <Field label="Reifen bei uns eingelagert"><select value={f.reifen} onChange={(e) => setF({ ...f, reifen: e.target.value })}><option value="egal">egal</option><option value="mit">ja</option><option value="ohne">nein (Einlagerung anbieten!)</option></select></Field>
        <Field label="Letzter Besuch älter als"><select value={f.monate} onChange={(e) => setF({ ...f, monate: e.target.value })}><option value={0}>egal</option><option value={6}>6 Monate</option><option value={12}>12 Monate</option><option value={24}>24 Monate</option></select></Field>
      </div>
      <Loading state={state} />
      {state.data && <p className="muted">{liste.length} Kunden passen, davon {mitMail.length} ausgewählt und mit gültiger, eindeutiger E-Mail-Adresse. Kunden, die Erinnerungen widersprochen haben, sind schon rausgefiltert.</p>}
      <Table kurz={50} rows={liste} empty="Kein Kunde passt. Einwilligungen trägst du beim Kunden unter „Datenschutz“ ein." cols={[
        { key: 'auswahl', label: 'Auswahl', render: k => <input type="checkbox" aria-label={`Auswahl ${k.kunde}`} checked={auswahl.includes(k.kunde_id)} onChange={e => setAuswahl(old => e.target.checked ? [...old, k.kunde_id] : old.filter(id => id !== k.kunde_id))} /> },
        { key: 'kunde', label: 'Kunde' },
        { key: 'marken', label: 'Fahrzeuge' },
        { key: 'email', label: 'E-Mail', render: (k) => k.email || <span className="muted">–</span> },
        { key: 'einwilligung', label: 'Einwilligung', render: (k) => (k.einwilligung ? '✔' : <span className="muted">fehlt</span>) },
        { key: 'letzter', label: 'Letzter Besuch', render: (k) => (k.letzter ? datum(k.letzter) : '–') },
        { key: 'reifen', label: 'Einlagerung', render: (k) => (k.reifen ? '✔' : '') },
      ]} />
      {versand && <SammelVersand typ="aktion" rows={mitMail} bezug={`aktion:${isoDatum()}`}
        vorlage={kampagnenVorlage(kampagne)}
        onClose={() => setVersand(false)} onDone={onChange} />}
    </Card>
  )
}

/* ---------- Verlauf ---------- */
function Verlauf({ tick }) {
  const nav = useNavigate()
  const [max, setMax] = useState(300)
  const state = useLoad(() => q(supabase.from('kunde_nachricht').select('*, kunde(anzeigename)').order('erstellt_am', { ascending: false }).limit(max)), [tick, max])
  return (
    <Card title="Gesendete Nachrichten">
      <Loading state={state} />
      <Table rows={state.data} empty="Noch nichts verschickt" onRow={(n) => nav(`/kunden/${n.kunde_id}`)} cols={[
        { key: 'erstellt_am', label: 'Wann', render: (n) => datumZeit(n.erstellt_am) },
        { key: 'kunde', label: 'Kunde', render: (n) => n.kunde?.anzeigename },
        { key: 'typ', label: 'Anlass', render: (n) => `${TYPEN[n.typ]?.icon || ''} ${TYPEN[n.typ]?.label || n.typ}` },
        { key: 'kanal', label: 'Weg', render: (n) => ({ email: '✉ E-Mail', whatsapp: '💬 WhatsApp', telefon: '📞 Anruf', sms: 'SMS', brief: 'Brief' }[n.kanal]) },
        { key: 'betreff', label: 'Betreff', render: (n) => <span className="muted">{n.betreff}</span> },
        { key: 'status', label: '', render: (n) => n.status === 'fehler' ? <Badge color="rot" title={n.fehler}>Fehler</Badge> : <Badge color="gruen">✔</Badge> },
      ]} />
      <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Nachrichten" />
    </Card>
  )
}
