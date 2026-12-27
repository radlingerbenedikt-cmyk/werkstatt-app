import { useState } from 'react'
import { rpc, demoMode } from './supabase'
import { Badge, Btn, useAction } from './ui'
import { Belehrung, bestaetigungAnstossen } from './pages/Rechtliches'
import { datum, eur, isoDatum, num } from './lib/format'
import { ANGEBOT_STAND, angebotsDaten } from './lib/portalangebot'
import { SOFORT_TEXT } from '../supabase/functions/_shared/recht.js'

/** Ein Angebot im Kundenportal: Positionen lesen, als PDF ansehen, bestätigen oder ablehnen (Migration 110) */
export function PortalAngebot({ n, d, token, onPdf, onFertig }) {
  const [run, busy] = useAction()
  const [name, setName] = useState('')
  const [frage, setFrage] = useState(null)
  const [sofort, setSofort] = useState(false)
  const daten = angebotsDaten(n, d), offen = n.status === 'offen'
  const [text, farbe] = ANGEBOT_STAND[n.status] || ANGEBOT_STAND.erledigt
  const pdf = () => run(async () => onPdf({ bytes: await (await import('./lib/pdf')).rechnungPdf(daten), name: `Kostenvoranschlag_${n.nr}.pdf`, titel: `Angebot ${n.nr}` }))
  const weiter = (art) => run(async () => { if (name.trim().length < 2) throw new Error('Bitte Ihren Namen eingeben'); setFrage(art) })
  const antworten = () => run(async () => {
    const ok = frage === 'ja'
    try {
      const r = await rpc('portal_angebot_entscheiden', { p_token: token, p_angebot: n.id, p_ok: ok, p_name: name.trim(), p_brutto: Number(n.brutto), p_sofort: sofort })
      if (ok && r?.vertrag?.aktiv && r.vertrag.hat_email) await bestaetigungAnstossen('auftrag', r.freigabe).catch(() => false)
    } finally { setFrage(null); onFertig() }      // auch nach einem Fehler: vielleicht hat die Werkstatt es gerade geändert
  }, frage === 'ja' ? 'Danke, Ihr Auftrag ist bei uns' : 'Danke für Ihre Antwort')
  return (
    <article className="portal-angebot">
      <div className="portal-angebot-kopf"><div><h3>{[n.fahrzeug?.kennzeichen, [n.fahrzeug?.marke, n.fahrzeug?.modell].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || 'Angebot'}</h3>
        <div className="muted">{n.nr} vom {datum(isoDatum(new Date(n.erstellt_am)))}</div></div><Badge color={farbe}>{text}</Badge></div>
      {n.wunsch && <p>{n.wunsch}</p>}
      <ul className="portal-angebot-liste">
        {daten.pos.map((p, i) => <li key={i}><span>{p.bezeichnung}<small className="muted">{num(p.menge)} {p.einheit}</small></span><span className="num">{eur(p.netto)}</span></li>)}
      </ul>
      <dl className="portal-angebot-summe">
        {!n.klein && <><dt>Netto</dt><dd>{eur(daten.netto)}</dd><dt>MwSt.</dt><dd>{eur(daten.ust)}</dd></>}
        <dt><b>Gesamt</b></dt><dd><b>{eur(n.brutto)}</b></dd>
      </dl>
      <Btn onClick={pdf} disabled={busy}>Als PDF ansehen</Btn>
      {offen && <>
        <p className="muted">Gültig bis {datum(n.gueltig_bis)}. Kostenvoranschlag: Wird es bei der Arbeit wesentlich teurer, fragen wir Sie vorher.</p>
        {d.widerruf && <Belehrung />}
        <label className="field"><span>Ihr Name</span><input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        {!frage ? <div className="freigabe-knoepfe">
          <Btn variant="primary" className="gross" onClick={() => weiter('ja')} disabled={busy}>Angebot bestätigen</Btn>
          <Btn className="gross" onClick={() => weiter('nein')} disabled={busy}>Nicht machen</Btn>
        </div> : <div className="hinweis">
          {frage === 'ja' ? `Arbeiten für ${eur(n.brutto)} verbindlich beauftragen?` : 'Angebot ablehnen?'}
          {frage === 'ja' && d.widerruf && <label className="field check" style={{ margin: '12px 0' }}><input type="checkbox" checked={sofort} onChange={(e) => setSofort(e.target.checked)} /><span>{SOFORT_TEXT}<br /><small className="muted">Freiwillig. Ohne Haken beginnen wir erst nach 14 Tagen.</small></span></label>}
          <div className="freigabe-knoepfe"><Btn variant="primary" className="gross" onClick={antworten} disabled={busy}>{frage === 'ja' ? 'Ja, kostenpflichtig beauftragen' : 'Ja, ablehnen'}</Btn><Btn className="gross" onClick={() => setFrage(null)} disabled={busy}>Zurück</Btn></div>
        </div>}
      </>}
      {n.status === 'bestaetigt' && <p className="muted">Bestätigt am {datum(isoDatum(new Date(n.entschieden_am)))}. {n.freigabe && <a href={`#/freigabe/${n.freigabe}`}>Ihre Bestätigung ansehen</a>}{demoMode && d.widerruf && ' Demo: Die Auftragsbestätigung käme per E-Mail.'}</p>}
      {n.status === 'abgelaufen' && <p>Das Angebot gilt nicht mehr. Schreiben Sie uns, dann bekommen Sie ein neues.</p>}
    </article>
  )
}
