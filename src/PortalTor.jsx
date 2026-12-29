import { useState } from 'react'
import { rpc } from './supabase'
import { useLoad } from './ui'
import { falls } from './lib/ladefehler'
import { nachweisText, sitzungLesen, sitzungMerken, sitzungVergessen } from './lib/portalsitzung'
import { RechtLinks } from './pages/Rechtliches'

const ALT = { alt: true }, OFFEN = { offen: true }
const Rahmen = ({ children }) => <div className="freigabe-seite"><div className="freigabe-box">{children}</div></div>

/** Vor dem Kundenportal: Der Link allein zeigt nur die Werkstatt. Erst der Nachweis öffnet eine Sitzung (Migration 118) */
export default function PortalTor({ link, children }) {
  const [sitzung, setSitzung] = useState(() => sitzungLesen(link)), [abgelaufen, setAbgelaufen] = useState(false)
  const oeffnen = (r, lang) => { sitzungMerken(link, r.sitzung, r.bis, lang); setAbgelaufen(false); setSitzung(r.sitzung) }
  const tor = useLoad(async () => {
    if (sitzung) return OFFEN
    const t = await falls(rpc('portal_tor', { p_token: link }), ALT)   // Datenbank noch ohne 118: wie bisher
    if (!t?.werkstatt) return t
    const r = await rpc('portal_anmelden', { p_token: link })           // Mitarbeiter und Demo sehen es ohne Nachweis
    if (r?.ok) { oeffnen(r, false); return OFFEN }
    return { ...t, werkstatt: false }
  }, [link, sitzung])
  const ende = (von) => {
    if (!von) rpc('portal_abmelden', { p_sitzung: sitzung }).catch(() => {})
    sitzungVergessen(link); setAbgelaufen(von ? 'zeit' : 'selbst'); setSitzung(null)
  }
  if (sitzung) return children(sitzung, ende)
  if (tor.data?.alt) return children(link, () => {})
  if (tor.error) return <Rahmen><h1>Verbindung nicht verfügbar</h1><p>Bitte prüfen Sie Ihre Internetverbindung.</p><button type="button" className="btn primary" onClick={tor.reload}>Erneut versuchen</button></Rahmen>
  if (tor.loading || tor.data?.offen) return <Rahmen><p role="status">Lädt …</p></Rahmen>
  if (!tor.data) return <Rahmen><h1>Link ungültig</h1><p>Dieser Link ist nicht (mehr) gültig. Bitte fragen Sie in der Werkstatt nach einem neuen.</p></Rahmen>
  return <Nachweis link={link} tor={tor.data} grund={abgelaufen} onOffen={oeffnen} onUngueltig={tor.reload} />
}

function Nachweis({ link, tor, grund, onOffen, onUngueltig }) {
  const arten = tor.arten || [], [art, setArt] = useState(arten[0]), [f, setF] = useState({ name: '', plz: '', nr: '', fin: '' }), [merken, setMerken] = useState(false), [fehler, setFehler] = useState(''), [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const pruefen = async (e) => {
    e.preventDefault(); if (busy) return
    setBusy(true); setFehler('')
    try {
      const r = await rpc('portal_anmelden', { p_token: link, p_merken: merken, ...(art === 'fin' ? { p_fin: f.fin.trim() } : { p_name: f.name.trim(), p_plz: f.plz.trim(), p_hausnummer: f.nr.trim() }) })
      if (!r) onUngueltig()
      else if (r.ok) onOffen(r, merken)
      else setFehler(r.gesperrt ? 'Zu viele falsche Eingaben. Bitte versuchen Sie es in einer Stunde noch einmal oder rufen Sie uns an.' : r.leer ? 'Bitte alles ausfüllen.' : `Das passt nicht zu unseren Daten. ${r.rest === 1 ? 'Noch ein Versuch' : `Noch ${r.rest} Versuche`}, dann ist eine Stunde Pause.`)
    } catch { setFehler('Das hat nicht geklappt. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es noch einmal.') } finally { setBusy(false) }
  }
  const Anruf = () => tor.telefon ? <a href={`tel:${tor.telefon.replace(/\s/g, '')}`}>{tor.telefon}</a> : null
  return <Rahmen>
    <div className="portal-firma">{tor.firma}</div>
    <h1>Ihr Kundenbereich</h1>
    {grund && <p role="status">{grund === 'zeit' ? 'Zu Ihrer Sicherheit ist Ihr Zugang abgelaufen. Bitte bestätigen Sie noch einmal.' : 'Sie sind abgemeldet.'}</p>}
    {!arten.length ? <><p>Für Ihren Kundenbereich fehlt uns noch eine Angabe, mit der Sie sich ausweisen können. Bitte melden Sie sich kurz bei uns, dann tragen wir Ihre Anschrift ein.</p><p><Anruf /></p></> : <>
      <p>Damit niemand anderes Ihre Daten sieht, bestätigen Sie bitte kurz, dass Sie es sind.</p>
      <form className="portal-karte portal-nachweis" onSubmit={pruefen}>
        {art === 'fin'
          ? <label className="field"><span>Letzte 4 Zeichen der Fahrgestellnummer</span><input value={f.fin} onChange={set('fin')} maxLength={17} autoComplete="off" autoCapitalize="characters" spellCheck={false} required /><small className="muted">Steht im Fahrzeugschein im Feld E.</small></label>
          : <><label className="field"><span>Nachname oder Firma</span><input value={f.name} onChange={set('name')} maxLength={100} autoComplete="family-name" required /></label>
            <label className="field"><span>Postleitzahl</span><input value={f.plz} onChange={set('plz')} maxLength={10} autoComplete="postal-code" inputMode="text" required /></label>
            <label className="field"><span>Hausnummer</span><input value={f.nr} onChange={set('nr')} maxLength={10} autoComplete="off" required /></label></>}
        <label className="field check"><input type="checkbox" checked={merken} onChange={(e) => setMerken(e.target.checked)} /><span>30 Tage auf diesem Gerät merken. Nur auf dem eigenen Gerät ankreuzen.</span></label>
        {fehler && <p className="hinweis" role="alert">{fehler}</p>}
        <button type="submit" className="btn primary gross voll" disabled={busy}>Weiter</button>
      </form>
      {arten.length > 1 && <p><button type="button" className="link" onClick={() => { setArt(art === 'fin' ? 'adresse' : 'fin'); setFehler('') }}>{art === 'fin' ? 'Lieber mit der Anschrift' : 'Umgezogen? Mit der Fahrgestellnummer bestätigen'}</button></p>}
      <p className="muted">Klappt es nicht? Rufen Sie uns an{tor.telefon ? <>: <Anruf /></> : '.'}</p>
    </>}
    <RechtLinks />
  </Rahmen>
}

/** Für die Werkstatt: womit sich dieser Kunde ausweist, oder was dafür noch fehlt */
export function NachweisHinweis({ link, stand }) {
  const t = useLoad(() => rpc('portal_tor', { p_token: link.split('/').pop() }).catch(() => null), [link, stand])
  if (!t.data) return null
  const text = nachweisText(t.data.arten)
  return text ? <p className="muted">{text}</p> : <p className="hinweis">Der Kunde kann sein Portal noch nicht öffnen: Es fehlen Postleitzahl und Straße mit Hausnummer oder die Fahrgestellnummer seines Autos.</p>
}
