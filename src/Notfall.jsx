import { useState } from 'react'
import { supabase } from './supabase'
import { Badge, Btn, Field, Modal, useAction, useDialog, useToast } from './ui'
import { datum } from './lib/format'
import { autorName } from './lib/team'
import { codeFormen, codeVoll, nutzenText } from './lib/notfall'

const fehlt = (e) => ['PGRST202', '42883'].includes(e?.code)
const ruf = async (name, args) => {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(fehlt(error) ? 'Dafür fehlt noch Migration 107 in der Datenbank.' : error.message)
  return data
}
/** null: Migration 107 fehlt noch, dann bleibt alles wie bisher */
export async function schutzStand() {
  const { data, error } = await supabase.rpc('schutz_stand')
  if (fehlt(error)) return null
  if (error) throw new Error(error.message)
  return data
}

/** Anmeldeseite: Handy weg, mit ausgedrucktem Code hinein */
export default function NotfallAnmelden({ onFertig, zurueck }) {
  const [run, busy] = useAction()
  const toast = useToast()
  const [code, setCode] = useState('')
  const los = () => run(async () => {
    const r = await ruf('notfall_code_nutzen', { p_code: code })
    if (!r.ok && r.grund !== 'unnoetig') { if (r.grund === 'falsch') setCode(''); throw new Error(nutzenText(r)) }
    if (r.ok) toast.ok(nutzenText(r))
    onFertig()
  })
  return <>
    <p>Gib einen deiner ausgedruckten Notfall-Codes ein. Er gilt nur einmal. Die alte Code-App und alle anderen Geräte werden danach abgemeldet.</p>
    <Field label="Notfall-Code"><input className="notfall-feld" value={code} onChange={(e) => setCode(codeFormen(e.target.value))} placeholder="ABCD-EFGH-JKLM-NPQR" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus onKeyDown={(e) => e.key === 'Enter' && codeVoll(code) && !busy && los()} /></Field>
    <div className="actions" style={{ marginTop: 12 }}><Btn variant="primary" onClick={los} disabled={busy || !codeVoll(code)}>Mit Notfall-Code anmelden</Btn><Btn onClick={zurueck}>Zurück</Btn></div>
    <p className="muted">Keine Codes ausgedruckt? Wer Zugang zu Supabase hat, kann die Code-App dort unter Authentication → Users entfernen.</p>
  </>
}

/** Einstellungen: Chef-Konto, das niemand sperren, herabstufen oder löschen kann */
export function InhaberSchutz({ stand, konten, neu }) {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const [an, setAn] = useState('')
  const ich = konten.find((k) => k.ich), inhaber = konten.find((k) => k.id === stand.inhaber)
  const andere = konten.filter((k) => !k.ich && k.freigeschaltet && k.rolle === 'chef')
  const setzen = (k, frage, ok) => run(async () => {
    if (!(await dialog.confirm(frage, { ok }))) return false
    neu(await ruf('inhaber_setzen', { p_user: k.id })); setAn('')
  }, k.ich ? 'Dein Konto ist jetzt geschützt' : 'Inhaber-Schutz weitergegeben')
  return <div className="sperr-zeile inhaber-schutz">
    <div><b>Inhaber-Konto</b> {inhaber ? <Badge color="gruen">geschützt</Badge> : <Badge color="gelb">nicht festgelegt</Badge>}
      <div className="muted">{!inhaber ? 'Im Moment kann ein anderer Chef dein Konto sperren. Als Inhaber kann das niemand mehr, auch das Löschen in Supabase wird abgelehnt.'
        : inhaber.ich ? 'Dein Konto kann niemand sperren, herabstufen oder löschen. Weitergeben kannst nur du.' : `${autorName(inhaber.email)} (${inhaber.email}) kann niemand sperren, herabstufen oder löschen.`}</div>
      {inhaber?.ich && andere.length > 0 && <details><summary>Weitergeben</summary><div className="actions" style={{ marginTop: 8 }}>
        <select aria-label="Neuer Inhaber" value={an} onChange={(e) => setAn(e.target.value)}><option value="">Chef wählen …</option>{andere.map((k) => <option key={k.id} value={k.id}>{autorName(k.email)} ({k.email})</option>)}</select>
        <Btn className="small" disabled={busy || !an} onClick={() => { const k = andere.find((x) => x.id === an); if (k) setzen(k, `Inhaber-Schutz an ${k.email} weitergeben? Danach könnte dieses Konto deins sperren. Zurückgeben kann es nur der neue Inhaber.`, 'Weitergeben') }}>Weitergeben</Btn>
      </div></details>}
    </div>
    {!inhaber && <Btn className="small" variant="primary" disabled={busy} onClick={() => setzen(ich, `${ich.email} als Inhaber schützen? Es gibt nur einen Inhaber. Das sollte der Chef des Betriebs sein.`, 'Mein Konto schützen')}>Mein Konto schützen</Btn>}
  </div>
}

/** Einstellungen: acht Einmal-Codes für das eigene Konto */
export function NotfallCodes({ stand, konto, firma, neu }) {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const [codes, setCodes] = useState(null)
  const erstellen = () => run(async () => {
    if (stand.codes > 0 && !(await dialog.confirm('Neue Notfall-Codes erstellen? Die alten gelten dann nicht mehr. Bitte den alten Ausdruck vernichten.', { ok: 'Neue erstellen' }))) return false
    const r = await ruf('notfall_codes_neu')
    setCodes(r.codes); neu(r.stand)
  })
  const zu = async () => { if (await dialog.confirm('Sind die Codes gedruckt oder aufgeschrieben? Sie werden nie wieder angezeigt.', { ok: 'Ja, schließen' })) setCodes(null) }
  return <div className="sperr-zeile">
    <div><b>Deine Notfall-Codes</b> <Badge color={stand.codes > 2 ? 'gruen' : 'gelb'}>{stand.codes > 0 ? `${stand.codes} übrig` : 'keine'}</Badge>
      <div className="muted">{stand.codes > 0 ? `Vom ${datum(stand.codes_vom)}. ` : ''}Damit kommst du hinein, wenn das Handy mit der Code-App weg ist. Ausdrucken und wegschließen.</div></div>
    <Btn className="small" variant={stand.codes > 0 ? undefined : 'primary'} disabled={busy} onClick={erstellen}>{stand.codes > 0 ? 'Neue Codes' : 'Codes erstellen'}</Btn>
    {codes && <Modal title="Deine Notfall-Codes" onClose={zu} footer={<><Btn onClick={zu}>Schließen</Btn><Btn variant="primary" onClick={() => codesDrucken(codes, konto.email, firma)}>Drucken</Btn></>}>
      <p style={{ marginTop: 0 }}><b>Jetzt drucken oder aufschreiben.</b> Danach zeigt die App sie nie wieder. Jeder Code gilt einmal und nur zusammen mit deinem Passwort.</p>
      <ol className="notfall-codes">{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ol>
      <p className="muted" style={{ marginBottom: 0 }}>Nicht fotografieren und nicht neben das Passwort legen.</p>
    </Modal>}
  </div>
}

/** Nur das Blatt drucken, ohne die App dahinter */
function codesDrucken(codes, email, firma) {
  document.querySelectorAll('.druck-notfall').forEach((e) => e.remove())
  const blatt = document.createElement('div'), stil = document.createElement('style')
  blatt.className = 'druck-notfall'
  stil.textContent = `@media screen { .druck-notfall { display: none; } }
@media print { body > *:not(.druck-notfall) { display: none !important; } .druck-notfall, .druck-notfall * { visibility: visible !important; } .druck-notfall { font: 12pt sans-serif; } .druck-notfall li { margin: 3mm 0; } .druck-notfall code { font: bold 15pt monospace; } }`
  const dazu = (art, text, in_ = blatt) => { const e = document.createElement(art); if (text) e.textContent = text; in_.append(e); return e }
  blatt.append(stil)
  dazu('h1', `Notfall-Codes${firma ? ` – ${firma}` : ''}`)
  dazu('p', `Konto: ${email}. Erstellt am ${datum(new Date())}. Jeder Code gilt einmal. Benutzte bitte durchstreichen.`)
  const ol = dazu('ol'); codes.forEach((c) => dazu('code', c, dazu('li', '', ol)))
  dazu('h2', 'Wenn das Handy mit der Code-App weg ist')
  const w = dazu('ol')
  for (const t of [`${window.location.origin} öffnen und mit E-Mail und Passwort anmelden.`, 'Bei „Code eingeben“ auf „Handy verloren?“ tippen und einen Code von oben eingeben.', 'Unter Einstellungen → Zugänge die Code-App auf dem neuen Handy einrichten und neue Notfall-Codes drucken.', 'Wurde das Handy gestohlen: auch das Passwort ändern.']) dazu('li', t, w)
  dazu('p', 'Im Tresor aufbewahren, nicht zusammen mit dem Passwort.')
  document.body.append(blatt)
  // Am Handy kommt print() sofort zurück: erst nach dem Drucken aufräumen
  window.addEventListener('afterprint', () => setTimeout(() => blatt.remove(), 1000), { once: true })
  window.print()
}
