import { useState } from 'react'
import { supabase, q } from './supabase'
import { Btn, Field, Modal, useAction } from './ui'
import { eur, isoDatum } from './lib/format'

const KEY = 'werkstatt-karte'
/** Beim Wechsel in die Karten-App lädt das Handy unsere App manchmal neu: Dann geht es hier weiter */
export const kasseOffen = (id) => { try { return sessionStorage.getItem(KEY) === id } catch { return false } }
const merken = (id) => { try { id ? sessionStorage.setItem(KEY, id) : sessionStorage.removeItem(KEY) } catch { /* nur Komfort */ } }

/**
 * Eigenes Handy als Kartenterminal, mit der App des Anbieters. Eine Web-App kann dieses Bezahlen nicht selbst starten und erfährt
 * kein Ergebnis: Gebucht wird deshalb erst, wenn jemand bestätigt, dass die Karten-App „bezahlt“ gezeigt hat.
 */
export default function KarteKassieren({ rechnungId, nummer, offen, brutto, onClose, onSaved }) {
  const [run, busy] = useAction(), [beleg, setBeleg] = useState('')
  useState(() => merken(rechnungId))
  const zu = () => { merken(null); onClose() }
  const kopieren = () => run(async () => { await navigator.clipboard.writeText(offen.toFixed(2).replace('.', ',')) }, 'Betrag kopiert')
  const bezahlt = () => run(async () => {
    // Auf einem anderen Gerät kann inzwischen schon gebucht worden sein
    const da = (await q(supabase.from('zahlung').select('betrag').eq('rechnung_id', rechnungId))).reduce((s, z) => s + Number(z.betrag), 0)
    if (Math.round((brutto - da) * 100) !== Math.round(offen * 100)) { onSaved(); throw new Error('Zu dieser Rechnung wurde gerade schon etwas gebucht. Bitte den offenen Betrag ansehen.') }
    await q(supabase.from('zahlung').insert({ rechnung_id: rechnungId, betrag: offen, art: 'karte', datum: isoDatum(), bemerkung: beleg.trim() ? `Kartenbeleg ${beleg.trim()}` : null }))
    zu(); onSaved()
  }, `${eur(offen)} mit Karte bezahlt`)
  return (
    <Modal title="Mit Karte kassieren" onClose={zu} footer={<><Btn onClick={zu} disabled={busy}>Nicht bezahlt</Btn><Btn variant="primary" onClick={bezahlt} disabled={busy}>Ist bezahlt</Btn></>}>
      <div className="karte-kassieren">
        <small className="muted">{nummer}</small>
        <strong>{eur(offen)}</strong>
        <Btn onClick={kopieren} disabled={busy}>Betrag kopieren</Btn>
        <ol><li>Karten-App auf diesem Handy öffnen und den Betrag eingeben.</li><li>Kunde hält Karte oder Handy an dein Handy.</li><li>Erst wenn die Karten-App „bezahlt“ zeigt, hier auf „Ist bezahlt“ tippen.</li></ol>
        <Field label="Belegnummer (freiwillig)"><input value={beleg} maxLength={60} autoComplete="off" onChange={(e) => setBeleg(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
