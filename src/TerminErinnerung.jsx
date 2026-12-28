import { useState } from 'react'
import { supabase, q, demoMode } from './supabase'
import { useFirma } from './App'
import { Btn, Card, Loading, useAction, useDialog, useLoad, useToast } from './ui'
import { signatur, mailSenden } from './MailVersand'
import { isoDatum, zeitText } from './lib/format'
import { kontaktLinks } from './lib/kontakt'
import { OHNE_VERMERK, mitVermerk } from './lib/versand'
import { anstehend, terminBezug, terminText } from './lib/terminerinnerung'

/** Termine bis zum nächsten Arbeitstag, mit Vermerk, wer schon erinnert ist. Wer keine Erinnerungen will, bleibt außen vor */
export async function erinnernLaden() {
  const heute = isoDatum()
  const l = anstehend(await q(supabase.from('auftrag').select('id, status, termin, da_seit, unterschrieben_am, kunde_id, fahrzeug_id, kundenwunsch, kunde(*), fahrzeug(kennzeichen, marke, modell)')
    .eq('status', 'angenommen').gte('termin', new Date().toISOString()).lt('termin', new Date(Date.now() + 5 * 86400000).toISOString()).order('termin').limit(300)), heute)
  const da = l.length ? await q(supabase.from('kunde_nachricht').select('bezug, kanal').in('bezug', l.map(terminBezug)).eq('status', 'gesendet')) : []
  const wie = new Map(da.map((n) => [n.bezug, n.kanal]))
  return l.map((a) => ({ ...a, erinnert: wie.get(terminBezug(a)) || null, will: a.kunde?.erinnerung_ok !== false }))
}
export const nochErinnern = (l) => l.filter((a) => a.will && !a.erinnert).length
const KANAL = { email: 'per E-Mail', whatsapp: 'per WhatsApp', sms: 'per SMS', telefon: 'am Telefon' }

export default function TerminErinnerung({ onChange }) {
  const { firma } = useFirma()
  const [run, busy] = useAction(), dialog = useDialog(), toast = useToast()
  const [geoeffnet, setGeoeffnet] = useState({})
  const state = useLoad(erinnernLaden)
  const text = (a) => terminText({ ...a.kunde, termin: a.termin, kennzeichen: a.fahrzeug?.kennzeichen }, firma, signatur(firma))
  const zeile = (a, kanal, t) => ({ kunde_id: a.kunde_id, fahrzeug_id: a.fahrzeug_id, typ: 'termin', bezug: terminBezug(a), kanal, empfaenger: kanal === 'email' ? a.kunde.email : a.kunde.mobil || a.kunde.telefon, betreff: t.betreff, text: kanal === 'telefon' ? 'angerufen' : t.text })
  const neu = () => { state.reload(); onChange?.() }
  const vermerken = (a, kanal) => run(async () => { await q(supabase.from('kunde_nachricht').insert({ ...zeile(a, kanal, text(a)), status: 'gesendet' })); neu() }, `${a.kunde.anzeigename}: ${KANAL[kanal]} erinnert`)
  const mailen = (a) => run(async () => {
    const t = text(a)
    if (!(await dialog.confirm(`An: ${a.kunde.email}\n\n${t.text}`, { title: t.betreff, ok: demoMode ? 'In der Demo vermerken' : 'E-Mail senden' }))) return false
    const { vermerkt } = await mitVermerk(async () => demoMode ? null : mailSenden({ an: a.kunde.email, betreff: t.betreff, text: t.text, antwortAn: firma?.email, anhaenge: [] }),
      ({ status, fehler }) => q(supabase.from('kunde_nachricht').insert({ ...zeile(a, 'email', t), status, ...(fehler ? { fehler } : {}) })))
    if (!vermerkt) toast.err(new Error(OHNE_VERMERK))
    neu()
  }, demoMode ? 'Demo: vermerkt, nichts verschickt' : 'E-Mail gesendet')
  const l = state.data
  return (
    <Card title="An den Termin erinnern">
      <p className="muted" style={{ marginTop: 0 }}>Termine bis zum nächsten Arbeitstag.{firma?.termin_erinnerung ? ' Kunden mit E-Mail-Adresse erinnert die App am Vortag von selbst.' : ''}</p>
      <Loading state={state} />
      {l && !l.length && <p className="muted">Bis zum nächsten Arbeitstag steht kein Termin an.</p>}
      {l?.map((a) => { const K = a.kunde || {}, w = kontaktLinks(K, text(a).text), offen = geoeffnet[a.id]; return (
        <div key={a.id} className="freigabe-zeile" role="group" aria-label={K.anzeigename}>
          <div style={{ flex: 1, minWidth: 200 }}><b>{zeitText(a.termin, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b> · {K.anzeigename}{a.fahrzeug?.kennzeichen && ` · ${a.fahrzeug.kennzeichen}`}
            <div className="muted" style={{ fontSize: '.85rem' }}>{a.erinnert ? `✓ ${KANAL[a.erinnert] || ''} erinnert` : !a.will ? 'Möchte keine Erinnerungen' : a.kundenwunsch?.split('\n')[0]}</div></div>
          {a.will && !a.erinnert && <div className="actions">
            {offen ? <><Btn className="small" variant="primary" disabled={busy} onClick={() => vermerken(a, offen)}>Ja, {offen === 'telefon' ? 'angerufen' : 'verschickt'}</Btn><Btn className="small" onClick={() => setGeoeffnet((g) => ({ ...g, [a.id]: null }))}>Nein</Btn></> : <>
              {w.whatsapp && <a className="btn small" href={w.whatsapp} target="_blank" rel="noreferrer" onClick={() => setGeoeffnet((g) => ({ ...g, [a.id]: 'whatsapp' }))}>WhatsApp</a>}
              {w.sms && <a className="btn small" href={w.sms} onClick={() => setGeoeffnet((g) => ({ ...g, [a.id]: 'sms' }))}>SMS</a>}
              {K.email && <Btn className="small" disabled={busy} onClick={() => mailen(a)}>E-Mail</Btn>}
              {w.telefon && <a className="btn small" href={w.telefon} onClick={() => setGeoeffnet((g) => ({ ...g, [a.id]: 'telefon' }))}>Anrufen</a>}
              {!w.telefon && !K.email && <span className="muted">Keine Nummer und keine E-Mail</span>}</>}
          </div>}
        </div>) })}
    </Card>
  )
}

/** Einstellungen → Kunden und E-Mail: Erinnerung am Vortag von selbst */
export function TerminErinnerungSchalter() {
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  if (!firma || !('termin_erinnerung' in firma)) return null   // Migration 116 fehlt noch
  const setzen = (an) => run(async () => { await q(supabase.from('firma').update({ termin_erinnerung: an }).eq('id', firma.id).select('id')); await reloadFirma() }, an ? 'Erinnerung eingeschaltet' : 'Erinnerung ausgeschaltet')
  return (
    <Card title="Terminerinnerung">
      <label className="field check"><input type="checkbox" checked={firma.termin_erinnerung} disabled={busy} onChange={(e) => setzen(e.target.checked)} /><span>Kunden am Vortag von selbst per E-Mail erinnern</span></label>
      <p className="muted" style={{ marginBottom: 0 }}>Dafür müssen das Postfach und der Zeitplan auf dem Server eingerichtet sein (Anleitung, „Terminerinnerung“). Ohne das erinnerst du mit einem Tipp unter Terminplan → Erinnern.</p>
    </Card>
  )
}
