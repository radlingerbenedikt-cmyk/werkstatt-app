import { zahlOder } from './lib/zahl'
import { isoDatum, uhr as uhrzeit, zeitText } from './lib/format'
import Icon from './Icon'
import { useEffect, useState } from 'react'
import { supabase, q } from './supabase'
import { Btn, useAction, useDialog, useLoad } from './ui'
import { versuche, mitCache } from './lib/offline'
import './lib/offline-jobs'
import useStempel from './useStempel'
import { jeArbeit, jeTag, laufende, werIstDran } from './lib/stempel'
import ArbeitWahl, { ArbeitFuer, arbeitenLaden } from './ArbeitWahl'
import { darf } from './lib/rechte'
import { autorName } from './ChatThread'

export const dauer = (min) => (min == null ? '–' : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')} h`)
const tag = (t) => zeitText(t, { day: '2-digit', month: '2-digit' })
const minuten = (z, jetzt) => Math.max(0, ((z.ende ? new Date(z.ende) : jetzt) - new Date(z.start)) / 60000)

/** Start/Stopp-Uhr für einen Auftrag. Funktioniert auch offline (Zeitpunkt vom Handy). ohneStart: darüber startet schon „Arbeit beginnen“ die Uhr */
export default function ZeitUhr({ auftragId, kennzeichen, gesperrt, gross, ohneStart, onChange }) {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const [jetzt, setJetzt] = useState(new Date())
  const [lokal, setLokal] = useState(null)       // offline gestartet/gestoppt
  const state = useLoad(() => mitCache(`zeit-${auftragId}`, async () => ({ liste: await q(supabase.from('auftrag_zeit').select('*').eq('auftrag_id', auftragId).order('start')) })), [auftragId])
  const liste = state.data?.liste || []
  // Kollegen am selben Auto haben ihre eigene Uhr. Hier startet und stoppt man nur die eigene
  const { liste: stempel } = useStempel(), [wahl, setWahl] = useState(false)
  const arbeiten = useLoad(() => (gesperrt ? Promise.resolve([]) : arbeitenLaden(auftragId).catch(() => [])), [auftragId, wahl, gesperrt])
  const eigen = new Set(stempel.filter((z) => z.eigen).map((z) => z.id))
  const fremd = new Set(laufende(stempel).filter((z) => !z.eigen).map((z) => z.id)), meine = (z) => !z.ende && !fremd.has(z.id)
  const kollegen = werIstDran(stempel.filter((z) => !z.eigen), auftragId, autorName)
  let zeiten = liste
  if (lokal?.start) zeiten = [...zeiten.map((z) => (meine(z) ? { ...z, ende: lokal.start } : z)), { id: 'lokal', start: lokal.start, ende: null, position_id: lokal.position_id, arbeit: lokal.arbeit }]
  if (lokal?.stopp) zeiten = zeiten.map((z) => (!meine(z) ? z : { ...z, ende: lokal.stopp }))
  const laeuft = zeiten.find(meine), jemand = zeiten.some((z) => !z.ende)
  useEffect(() => { if (!jemand) return; const t = setInterval(() => setJetzt(new Date()), 15000); return () => clearInterval(t) }, [jemand])
  const summe = zeiten.reduce((s, z) => s + minuten(z, jetzt), 0)

  const start = () => run(async () => {
    const zeit = new Date().toISOString()
    const r = await versuche('zeit_start', { auftrag_id: auftragId, zeit }, `${kennzeichen || 'Auftrag'}: Uhr gestartet`)
    if (r.offline) setLokal({ start: zeit }); else { setLokal(null); state.reload() }
    onChange?.()
  })
  const stopp = () => run(async () => {
    const zeit = new Date().toISOString()
    const r = await versuche('zeit_stopp', { auftrag_id: auftragId, zeit }, `${kennzeichen || 'Auftrag'}: Uhr gestoppt`)
    if (r.offline) setLokal((l) => ({ ...l, stopp: zeit })); else { setLokal(null); state.reload() }
    onChange?.()
  })
  const loeschen = (z) => run(async () => {
    if (!(await dialog.confirm(`Zeit ${tag(z.start)} ${uhrzeit(z.start)}–${z.ende ? uhrzeit(z.ende) : 'läuft'} löschen?`, { ok: 'Löschen', danger: true }))) return false
    await q(supabase.from('auftrag_zeit').delete().eq('id', z.id))
    state.reload(); onChange?.()
  })
  const nachtragen = () => run(async () => {
    const eingabe = await dialog.prompt('Wie lange hast du an dem Auftrag gearbeitet? (z. B. 45 oder 1:30)', { label: 'Dauer', title: 'Zeit nachtragen' })
    if (!eingabe) return false
    const m = /^(\d+):(\d{1,2})$/.exec(eingabe.trim())
    const min = m ? Number(m[1]) * 60 + Number(m[2]) : zahlOder(eingabe.replace(/h/i, ''), NaN) * (/[h,.]/i.test(eingabe) && zahlOder(eingabe.replace(/h/i, ''), NaN) < 12 ? 60 : 1)
    if (!(min >= 1 && min <= 24 * 60)) throw new Error('Bitte Minuten (45) oder Stunden:Minuten (1:30) eingeben')
    const ende = new Date()
    await q(supabase.from('auftrag_zeit').insert({ auftrag_id: auftragId, start: new Date(ende - min * 60000).toISOString(), ende: ende.toISOString(), notiz: 'nachgetragen' }))
    state.reload(); onChange?.()
  }, 'Zeit nachgetragen')

  const zeile = (z) => (
    <li key={z.id}>
      <span>{tag(z.start)} · {uhrzeit(z.start)}–{z.ende ? uhrzeit(z.ende) : 'läuft'}{z.notiz ? ` · ${z.notiz}` : ''}{!gesperrt && z.id !== 'lokal' && 'position_id' in z && (darf('chef') || eigen.has(z.id)) ? <ArbeitFuer z={z} arbeiten={arbeiten.data || []} onChange={() => { state.reload(); onChange?.() }} /> : z.arbeit && ` · ${z.arbeit}`}</span>
      <span>{dauer(minuten(z, jetzt))}{!gesperrt && z.id !== 'lokal' && !gross && <button className="link" style={{ marginLeft: 8 }} onClick={() => loeschen(z)} aria-label="Zeit löschen">✕</button>}</span>
    </li>
  )

  return (
    <div className={gross ? 'halle-karte' : 'card'}>
      <div className="zeituhr">
        <div>
          <h3 style={{ margin: 0 }}><Icon name="uhr" /> Arbeitszeit</h3>
          <div className={`uhr ${laeuft ? 'laeuft' : ''}`}>{dauer(summe)}</div>
          {kollegen && <div className="dran"><i className="puls" aria-hidden="true" /> {kollegen}</div>}
          {laeuft && <div className="muted">deine Uhr läuft seit {uhrzeit(laeuft.start)} Uhr{laeuft.arbeit && `: ${laeuft.arbeit}`}{lokal?.start ? ' (offline)' : ''}</div>}
        </div>
        {!gesperrt && (
          <div className="actions">
            {laeuft
              ? <Btn className={gross ? 'gross' : ''} variant="danger" onClick={stopp} disabled={busy}>■ Stopp</Btn>
              : !ohneStart && <Btn className={gross ? 'gross' : ''} onClick={start} disabled={busy}>▶ Start</Btn>}
            <Btn aria-expanded={wahl} onClick={() => setWahl(!wahl)}>{wahl ? 'Zuklappen' : 'Woran genau?'}</Btn>
            {!gross && <Btn onClick={nachtragen} disabled={busy}>Nachtragen</Btn>}
          </div>
        )}
      </div>
      {wahl && !gesperrt && <ArbeitWahl auftrag={{ id: auftragId, auftragsnr: kennzeichen || 'Auftrag' }} laeuft={laeuft} onChange={(wartet) => { setLokal(wartet || null); if (!wartet) state.reload(); onChange?.() }} />}
      {jeArbeit(zeiten, jetzt).length > 0 && <dl className="je-arbeit" aria-label="Zeit je Arbeit">{jeArbeit(zeiten, jetzt).map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{dauer(x.minuten)}</dd></div>)}</dl>}
      {jeTag(zeiten, jetzt, (d) => isoDatum(new Date(d))).map((t) => (t.zeiten.length === 1
        ? <ul key={t.tag} className="zeitliste">{t.zeiten.map(zeile)}</ul>
        : <details key={t.tag} className="zeit-tag">
          <summary><span>{tag(t.zeiten[0].start)} · {t.zeiten.length} Zeiten{t.laeuft ? ' · läuft' : ''}</span><b>{dauer(t.minuten)}</b></summary>
          <ul className="zeitliste">{t.zeiten.map(zeile)}</ul>
        </details>))}
    </div>
  )
}
