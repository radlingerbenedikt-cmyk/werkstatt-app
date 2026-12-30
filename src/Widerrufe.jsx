import { bruttoAus } from './lib/durchsicht'
import { useState } from 'react'
import { supabase, q, rpc, demoMode } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Field, In, Loading, Modal, Txt, useAction, useLoad } from './ui'
import { useAendern } from './useAendern'
import { Ungespeichert, useMerkForm } from './useMerkForm'
import { datum, datumZeit, eur } from './lib/format'
import { mailSenden } from './MailVersand'
import { ustIdFehler } from './lib/gueltig'
import { alsText, belehrung, impressumFehlt, mailAuftrag, mailWiderruf } from '../supabase/functions/_shared/recht.js'

/** Eingegangene Widerrufe und Auftragsbestätigungen, die noch nicht verschickt sind (Migration 068) */
export function Widerrufe() {
  const [run, busy] = useAction()
  const [offen, setOffen] = useState(null)
  const state = useLoad(async () => {
    const [w, v] = await Promise.all([
      q(supabase.from('widerruf').select('*').order('eingang_am', { ascending: false }).limit(200)),
      q(supabase.from('freigabe_vertrag').select('*, freigabe(auftrag_id, text, betrag_netto, ust_satz, entschieden_am, entschieden_von)').is('bestaetigt_am', null).limit(100)),
    ])
    const a = v.length ? await q(supabase.from('auftrag').select('id, auftragsnr, kunde(anzeigename, email), fahrzeug(kennzeichen)').in('id', v.map((x) => x.freigabe.auftrag_id))) : []
    return { w, v: v.map((x) => ({ ...x, auftrag: a.find((y) => y.id === x.freigabe.auftrag_id) || {} })) }
  })
  const bestaetigen = (tabelle, spalte, id, mail) => run(async () => {
    const firma = await rpc('impressum_angaben')
    const m = mail(firma)
    if (!demoMode) await mailSenden({ an: m.an, betreff: m.betreff, text: m.text, antwortAn: firma.email, anhaenge: [] })
    await q(supabase.from(tabelle).update({ bestaetigt_am: new Date().toISOString() }).eq(spalte, id))
    state.reload()
  }, demoMode ? 'Demo: nur als bestätigt vermerkt' : 'Bestätigung verschickt')
  const d = state.data
  return (
    <>
      <Card title="Widerrufe">
        <p className="muted" style={{ marginTop: 0 }}>Prüfe, ob der Vertrag online geschlossen wurde und die Arbeit noch nicht komplett erledigt ist. Dann Arbeit stoppen und Zahlungen innerhalb von 14 Tagen zurückgeben.</p>
        <Loading state={state} />
        {d?.w.length === 0 && <p className="muted">Keine Widerrufe</p>}
        {d?.w.map((w) => (
          <div key={w.id} className="dok-zeile">
            <span style={{ flex: '1 1 260px', overflowWrap: 'anywhere' }}><b>{w.name}</b> {w.status === 'erledigt' ? <Badge color="gruen">erledigt</Badge> : <Badge color="rot">offen</Badge>}<br />{w.vertrag}<br />
              <span className="muted">Eingang {datumZeit(w.eingang_am)}{w.bestaetigt_am ? ` · bestätigt ${datumZeit(w.bestaetigt_am)}` : ''}{w.ergebnis ? ` · ${w.ergebnis}` : ''}</span></span>
            {w.status === 'offen' && <span className="actions">
              {!w.bestaetigt_am && w.email && <Btn className="small" variant="primary" disabled={busy} onClick={() => bestaetigen('widerruf', 'id', w.id, (firma) => ({ an: w.email, ...mailWiderruf({ ...w, firma }) }))}>Eingang bestätigen</Btn>}
              <Btn className="small" onClick={() => setOffen({ ...w, ergebnis: '' })}>Abschließen</Btn></span>}
          </div>
        ))}
      </Card>
      {d?.v.length > 0 && <Card title="Auftragsbestätigung fehlt noch">
        <p className="muted" style={{ marginTop: 0 }}>Diese Kunden haben online freigegeben, aber noch keine Bestätigung mit Widerrufsbelehrung bekommen.</p>
        {d.v.map((v) => { const fr = v.freigabe; const A = v.auftrag; const K = A.kunde; return (
          <div key={v.freigabe_id} className="dok-zeile">
            <span style={{ flex: '1 1 260px' }}><b>{K?.anzeigename}</b> · {fr.text}<br /><span className="muted">{A.auftragsnr} · {eur(bruttoAus(fr.betrag_netto, fr.ust_satz))} · freigegeben {datum(fr.entschieden_am)}</span></span>
            {K?.email ? <Btn className="small" disabled={busy} onClick={() => bestaetigen('freigabe_vertrag', 'freigabe_id', v.freigabe_id, (firma) => ({ an: K.email, ...mailAuftrag({ firma, text: fr.text, brutto: bruttoAus(fr.betrag_netto, fr.ust_satz), ust_satz: fr.ust_satz, auftragsnr: A.auftragsnr, kennzeichen: A.fahrzeug?.kennzeichen, am: fr.entschieden_am, name: fr.entschieden_von, sofort_beginn: v.sofort_beginn }) }))}>Per E-Mail senden</Btn>
              : <Badge color="gelb">keine E-Mail beim Kunden</Badge>}
          </div>) })}
      </Card>}
      {offen && <Modal title="Widerruf abschließen" onClose={() => setOffen(null)} footer={<><Btn onClick={() => setOffen(null)}>Abbrechen</Btn><Btn variant="primary" disabled={busy || !offen.ergebnis.trim()} onClick={() => run(async () => {
        await q(supabase.from('widerruf').update({ status: 'erledigt', ergebnis: offen.ergebnis.trim() }).eq('id', offen.id)); setOffen(null); state.reload()
      }, 'Widerruf abgeschlossen')}>Abschließen</Btn></>}>
        <Field label="Was wurde gemacht?" hint="Danach bleibt der Eintrag als Nachweis unverändert." wide><textarea rows={3} maxLength={2000} value={offen.ergebnis} onChange={(e) => setOffen({ ...offen, ergebnis: e.target.value })} /></Field>
      </Modal>}
    </>
  )
}

const KEYS = ['impressum_zusatz', 'schlichtung', 'schlichtung_stelle', 'kunden_url']
export function ImpressumEinstellungen() {
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  const merk = useMerkForm('impressum', { ...firma, kunden_url: firma?.kunden_url || `${window.location.origin}${window.location.pathname}`, widerruf_online: !!firma?.widerruf_online }), { f, set } = merk
  const [geprueft, setGeprueft] = useState(false), aendern = useAendern(firma && { ...firma, ...Object.fromEntries(KEYS.filter((k) => k !== 'kunden_url').map((k) => [k, merk.alt[k]])) })
  if (firma && !('widerruf_online' in firma)) return <Card title="Impressum und Widerruf"><p className="muted" style={{ margin: 0 }}>Dafür fehlt Migration 068 in der Datenbank.</p></Card>
  const fehlt = impressumFehlt({ ...firma, schlichtung: f.schlichtung, schlichtung_stelle: f.schlichtung_stelle })
  const einschalten = f.widerruf_online && !firma?.widerruf_online
  const speichern = () => run(async () => {
    const url = (f.kunden_url || '').trim()
    if (url && !/^https?:\/\/\S+$/.test(url)) throw new Error('Die Adresse der App muss mit https:// beginnen.')
    if (f.widerruf_online && !url) throw new Error('Für den Widerruf wird die Adresse der App gebraucht.')
    const werte = Object.fromEntries(KEYS.map((k) => [k, String(f[k] ?? '').trim() || null]))
    if (!(await aendern('firma', { ...werte, widerruf_online: f.widerruf_online }))) return false
    await reloadFirma()   // erst die neuen Werte, dann „gespeichert“: Sonst zeigt schnelles Zurückkommen die alten
    merk.gespeichert(f)
  }, 'Gespeichert')
  return (
    <Card title="Impressum und Widerruf" actions={<Btn variant="primary" className="small" disabled={busy || (einschalten && !geprueft)} onClick={speichern}>Speichern</Btn>}>
      <Ungespeichert {...merk} speichern={speichern} busy={busy || (einschalten && !geprueft)} />
      {fehlt.length > 0 ? <div className="hinweis">Im Impressum fehlt noch: {fehlt.join(', ')}. Firmendaten trägst du unter <a href="#/einstellungen?b=firma">Einstellungen</a> ein.</div>
        : <p className="muted" style={{ marginTop: 0 }}>Das Impressum nutzt deine Firmendaten und ist auf allen Kundenseiten verlinkt. <a href="#/impressum" target="_blank" rel="noreferrer noopener">Impressum ansehen</a></p>}
      {ustIdFehler(firma?.ust_id) && <div className="hinweis">Die USt-IdNr. im Impressum stimmt nicht: {ustIdFehler(firma.ust_id)}</div>}
      {!firma?.ust_id && <p className="muted">Hast du eine USt-IdNr. oder Wirtschafts-IdNr., muss sie ins Impressum. Die normale Steuernummer gehört nicht hinein.</p>}
      <div className="form">
        <Field label="Schlichtung für Verbraucher"><select value={f.schlichtung || ''} onChange={set('schlichtung')}><option value="">keine Angabe</option><option value="nein">Wir nehmen nicht teil</option><option value="ja">Wir nehmen teil</option></select></Field>
        {f.schlichtung === 'ja' && <Txt f={f} set={set} k="schlichtung_stelle" label="Name, Anschrift und Webseite der Schlichtungsstelle" rows={2} />}
        <Txt f={f} set={set} k="impressum_zusatz" label="Weitere Angaben im Impressum (z. B. Betriebshaftpflicht: Versicherer, Anschrift, Geltungsbereich)" rows={2} />
        <In f={f} set={set} k="kunden_url" label="Adresse dieser App für Kunden" type="url" wide />
        <In f={f} set={set} k="widerruf_online" type="checkbox" wide label="Widerruf für Online-Freigaben einschalten (Privatkunden)" />
      </div>
      <p className="muted">Eingeschaltet sehen Privatkunden bei der Freigabe die Widerrufsbelehrung und den Link „Vertrag widerrufen“. Sie bekommen Auftrag und Widerruf per E-Mail bestätigt.</p>
      {!f.widerruf_online && <div className="hinweis">Ausgeschaltet fehlt Privatkunden bei Online-Freigaben und Online-Angeboten die Widerrufsbelehrung. Dann können sie nicht nur 14 Tage, sondern bis zu 12 Monate länger widerrufen (§ 356 Abs. 4 BGB).</div>}
      {f.widerruf_online && <details className="aufklapp"><summary>Text der Widerrufsbelehrung ansehen</summary><p style={{ whiteSpace: 'pre-line' }}>{alsText(belehrung({ ...firma, url: f.kunden_url }))}</p></details>}
      {einschalten && <label className="field check" style={{ marginTop: 10 }}><input type="checkbox" checked={geprueft} onChange={(e) => setGeprueft(e.target.checked)} /><span>Ich habe die Texte rechtlich prüfen lassen, und der automatische Mailversand (<code>kunden-bestaetigung</code>) ist eingerichtet.</span></label>}
    </Card>
  )
}
