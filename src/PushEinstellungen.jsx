import { supabase, q, demoMode } from './supabase'
import { Badge, Btn, Card, Table, useAction, useLoad } from './ui'
import { datum } from './lib/format'
import { geraeteHinweis, pushAktivieren, pushStatus } from './Meldungen'

export default function PushEinstellungen() {
  const [run, busy] = useAction()
  const geraete = useLoad(() => q(supabase.from('push_abo').select('*').order('erstellt_am', { ascending: false })).catch(() => []), [])
  const st = demoMode ? 'demo' : pushStatus()
  const test = () => run(async () => {
    if (demoMode || st !== 'bereit') {
      if (typeof Notification === 'undefined') throw new Error('Dieser Browser kann keine Benachrichtigungen anzeigen.')
      if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt (oder sind in dieser Ansicht gesperrt).')
      if (!(await geraeteHinweis('🔔 Test', 'So sehen Meldungen der Werkstatt-App aus.', '#/halle'))) throw new Error('Benachrichtigung konnte nicht angezeigt werden.')
      return
    }
    const { data, error } = await supabase.functions.invoke('push-senden', { body: { titel: '🔔 Test', text: 'Push-Nachrichten funktionieren.', link: '#/halle' } })
    if (error || data?.error) throw new Error(data?.error || 'Funktion „push-senden“ nicht erreichbar – eingerichtet?')
    if (!data.gesendet) throw new Error('Kein aktives Gerät – erst „Auf diesem Gerät aktivieren“.')
  }, 'Test-Nachricht geschickt')
  return (
    <Card title="Push-Nachrichten aufs Handy" actions={<>
      <Btn onClick={test} disabled={busy}>Test-Nachricht</Btn>
      {st === 'bereit' && <Btn variant="primary" onClick={() => run(async () => { await pushAktivieren(); geraete.reload() }, 'Dieses Gerät bekommt jetzt Push-Nachrichten')} disabled={busy}>Auf diesem Gerät aktivieren</Btn>}
    </>}>
      <p style={{ marginTop: 0 }}>Du bekommst eine Nachricht aufs Handy, wenn ein Kunde eine Freigabe erteilt oder ablehnt und wenn eine Rechnung im Posteingang ankommt – auch wenn die App geschlossen ist. Solange die App offen ist, erscheinen Meldungen sowieso oben rechts.</p>
      {st === 'demo' && <div className="hinweis">Demo: Echte Push-Nachrichten brauchen deine installierte App mit Supabase. Hier kannst du testen, wie eine Benachrichtigung aussieht.</div>}
      {st === 'nicht_eingerichtet' && <div className="hinweis">Noch nicht eingerichtet: VAPID-Schlüssel erzeugen und eintragen (Anleitung, Abschnitt „Push-Nachrichten“).</div>}
      {st === 'nicht_unterstuetzt' && <div className="hinweis">Dieser Browser kann keine Push-Nachrichten. Auf dem iPhone: App erst über „Teilen → Zum Home-Bildschirm“ installieren (ab iOS 16.4), dann hier aktivieren.</div>}
      {st === 'blockiert' && <div className="hinweis">Benachrichtigungen sind für diese Seite blockiert – in den Browser-/Handy-Einstellungen wieder erlauben.</div>}
      <Table rows={geraete.data} empty="Noch kein Gerät angemeldet" cols={[
        { key: 'geraet', label: 'Gerät' },
        { key: 'benutzer', label: 'Benutzer' },
        { key: 'erstellt_am', label: 'Seit', render: (g) => datum(g.erstellt_am) },
        { key: 'aktiv', label: '', render: (g) => g.aktiv ? <Badge color="gruen">aktiv</Badge> : <Badge>abgemeldet</Badge> },
        { key: 'x', label: '', render: (g) => g.aktiv && <Btn className="small" onClick={() => run(async () => { await q(supabase.from('push_abo').update({ aktiv: false }).eq('id', g.id)); geraete.reload() })}>abmelden</Btn> },
      ]} />
    </Card>
  )
}
