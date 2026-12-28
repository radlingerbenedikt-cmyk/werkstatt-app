import { useEffect } from 'react'
import { Badge, Btn, Card, useAction, useDialog } from './ui'
import { useRechte } from './Rechte'
import { ablageLaden, ablageStarten, ablegen, freigeben, kannOrdner, ordnerVergessen, ordnerWaehlen, useAblage } from './ablage'
import { ZIELE } from './lib/rechnungsordner'
import { datumZeit } from './lib/format'

/** Läuft unsichtbar mit, solange die App offen ist. Nur für Konten, die Rechnungen sehen dürfen */
export default function AblageLauf() {
  const darf = useRechte()('rechnungen')
  useEffect(() => (darf ? ablageStarten() : undefined), [darf])
  return null
}

/** Übersicht und Rechnungen: meldet sich nur, wenn die Ablage eingerichtet ist und gerade nicht klappt */
export function AblageHinweis() {
  const s = useAblage(), [run, busy] = useAction()
  const l = ZIELE.filter(([k]) => s.ziele[k]), zu = l.filter(([k]) => !s.ziele[k].erlaubt), kaputt = l.filter(([k]) => s.ziele[k].erlaubt && s.ziele[k].fehler)
  if (!zu.length && !kaputt.length) return null
  return (
    <div className="hinweis ablage-hinweis" role="status">
      {zu.length > 0 && <><span>Neue Rechnungen werden gerade nicht abgelegt ({zu.map(([, n]) => n).join(' und ')}). Der Browser braucht einmal deine Freigabe.</span> <Btn className="small" disabled={busy} onClick={() => run(async () => { if (!(await freigeben())) throw new Error('Der Zugriff wurde nicht erlaubt.') }, 'Ordner freigegeben')}>Ordner freigeben</Btn></>}
      {kaputt.map(([k, n]) => <span key={k}>Rechnungsablage {n}: {s.ziele[k].fehler}</span>)}
    </div>
  )
}

const HILFE = { lokal: 'Zum Beispiel ein Ordner „Rechnungen“ unter Dokumente.', drive: 'Dafür muss das Programm „Google Drive für den Desktop“ auf diesem Computer laufen. Wähle dann dort einen Ordner, Google lädt ihn von selbst hoch.' }
/** Einstellungen → Datensicherung */
export function RechnungsAblage() {
  const s = useAblage(), [run, busy] = useAction(), dialog = useDialog(), darf = useRechte()('rechnungen')
  useEffect(() => { ablageLaden().catch(() => {}) }, [])
  if (!darf) return null
  const eingerichtet = ZIELE.some(([k]) => s.ziele[k])
  const waehlen = (k) => run(() => ordnerWaehlen(k), 'Ordner gemerkt, die Rechnungen werden jetzt abgelegt')
  const vergessen = (k, n) => run(async () => { if (!(await dialog.confirm(`Neue Rechnungen kommen dann nicht mehr in „${s.ziele[k].name}“ (${n}). Was schon im Ordner liegt, bleibt dort.`, { ok: 'Nicht mehr ablegen' }))) return false; await ordnerVergessen(k) }, 'Ordner wird nicht mehr benutzt')
  const pruefen = () => run(async () => {
    const e = await ablegen(true); if (!e) throw new Error('Gerade nicht möglich. Bitte Internet und Ordner prüfen, oder kurz warten, falls schon ein Abgleich läuft.')
    if (Object.values(e).some((x) => x.kaputt || x.fehler.length || x.abweichend.length)) throw new Error('Nicht alles in Ordnung. Einzelheiten stehen beim Ordner.')
  }, 'Alle Rechnungen liegen richtig im Ordner')
  return (
    <Card title="Ausgangsrechnungen automatisch ablegen" actions={eingerichtet && <Btn className="small" disabled={busy || !!s.laeuft} onClick={pruefen}>Alles prüfen</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Jede festgeschriebene Rechnung und jedes Storno landet als PDF und, wo möglich, als E-Rechnung (XML) in deinem Ordner, sortiert nach Jahr und Monat. Überschrieben oder gelöscht wird dort nie etwas.</p>
      {!kannOrdner() ? <p className="hinweis">Das geht nur am Computer mit Chrome oder Edge. Richte es dort ein, dann kommen auch Rechnungen vom Handy an.</p> : <>
        <ul className="nachweis-liste">{ZIELE.map(([k, n]) => { const z = s.ziele[k]; return <li key={k}><div><b>{n}</b>{z && <Badge color={!z.erlaubt ? 'gelb' : z.fehler || z.abweichend?.length ? 'rot' : 'gruen'}>{!z.erlaubt ? 'Freigabe fehlt' : z.fehler || z.abweichend?.length ? 'bitte ansehen' : 'an'}</Badge>}
          <small className="muted">{z ? `Ordner „${z.name}“${z.zuletzt ? ` · ${z.anzahl} Rechnungen, zuletzt abgeglichen ${datumZeit(z.zuletzt)}` : ''}` : HILFE[k]}</small>
          {z?.zuletzt && z.ohneXml > 0 && <small className="muted">{z.ohneXml} davon nur als PDF: Für eine E-Rechnung fehlten beim Festschreiben Angaben, meist die Adresse oder E-Mail des Kunden.</small>}
          {z?.fehler && <small className="ablage-fehler">{z.fehler}</small>}
          {z?.abweichend?.length > 0 && <small className="ablage-fehler">Im Ordner verändert: {z.abweichend.slice(0, 5).join(', ')}{z.abweichend.length > 5 && ` und ${z.abweichend.length - 5} weitere`}. Die App überschreibt nichts. Lösche die Datei im Ordner selbst, dann legt sie das Original neu ab.</small>}</div>
          <span className="actions">{z && !z.erlaubt && <Btn className="small" variant="primary" disabled={busy} onClick={() => run(async () => { if (!(await freigeben())) throw new Error('Der Zugriff wurde nicht erlaubt.') }, 'Ordner freigegeben')}>Freigeben</Btn>}
            <Btn className="small" variant={z ? undefined : 'primary'} disabled={busy || !!s.laeuft} aria-label={`Ordner wählen: ${n}`} onClick={() => waehlen(k)}>{z ? 'Anderer Ordner' : 'Ordner wählen'}</Btn>{z && <Btn className="small" disabled={busy} aria-label={`Nicht mehr ablegen: ${n}`} onClick={() => vergessen(k, n)}>Aus</Btn>}</span></li> })}</ul>
        {s.laeuft && <p role="status">{s.laeuft}</p>}
        <p className="muted" style={{ marginBottom: 0 }}>Gilt für diesen Computer, solange die App in Chrome oder Edge offen ist. Rechnungen, die inzwischen am Handy entstanden sind, kommen beim nächsten Öffnen dazu. Fragt der Browser nach dem Zugriff, wähle „Bei jedem Besuch zulassen“.</p>
      </>}
    </Card>
  )
}
