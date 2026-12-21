import { useState } from 'react'
import { Card } from './ui'
import { isoDatum, uhr } from './lib/format'
import { auslastung, feiertag, kalenderwoche, plusTage, tagStart, wochentag } from './lib/kalender'

const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const wt = (t) => TAGE[(wochentag(t) + 6) % 7]
const heute = (t) => isoDatum(t) === isoDatum()
const kurz = (t) => `${Number(isoDatum(t).slice(8))}.${Number(isoDatum(t).slice(5, 7))}.`
const tageVon = (von, bis) => { const l = []; for (let t = von; t < bis; t = plusTage(t, 1)) l.push(t); return l }
export const ART = { termin: 'Termin', anfrage: 'Online-Anfrage', ausgabe: 'Leihwagen Ausgabe', rueckgabe: 'Leihwagen Rückgabe', abholung: 'Abholung' }
const ZEICHEN = { anfrage: '?', ausgabe: '↗', rueckgabe: '↙', abholung: '✓' }
const ziehbar = (e) => e.art === 'termin' && ['angenommen', 'in_arbeit', 'fertig'].includes(e.daten.status)

/** Ein Tag als Ablageziel: Termin hierher ziehen behält Uhrzeit und Platz */
function ablage(tag, setUeber, onVerschieben) {
  const k = isoDatum(tag)
  return {
    onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setUeber(k) },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setUeber((u) => (u === k ? null : u)) },
    onDrop: (e) => { e.preventDefault(); setUeber(null); const id = e.dataTransfer.getData('text/plain'); if (id) onVerschieben(id, tag) },
  }
}

function Eintrag({ e, konflikte, onClick, lang, platz }) {
  const status = e.art === 'termin' ? `st-${e.daten.status}` : ''
  return (
    <button type="button" className={`kal-eintrag art-${e.art} ${status} ${konflikte.has(e.daten.id) && e.art === 'termin' ? 'konflikt' : ''} ${lang ? 'lang' : ''}`}
      draggable={ziehbar(e)} onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', e.daten.id); ev.dataTransfer.effectAllowed = 'move' }}
      onClick={() => onClick(e)} title={`${uhr(e.zeit)} ${ART[e.art]}: ${e.titel} ${e.sub}`}>
      <span className="mono">{uhr(e.zeit)}</span>
      <b>{ZEICHEN[e.art] && <i aria-hidden="true">{ZEICHEN[e.art]} </i>}{e.titel}</b>
      {lang && <span className="kal-sub">{[e.art === 'anfrage' && 'Online-Anfrage', e.sub, e.art === 'termin' && e.daten.kunde?.anzeigename, platz].filter(Boolean).join(' · ')}</span>}
    </button>
  )
}

const Balken = ({ p }) => p == null ? null : <div className="balken" title={`${p} % belegt`}><span style={{ width: `${p}%`, background: p > 90 ? 'var(--err)' : p > 70 ? 'var(--warn)' : 'var(--ok)' }} /></div>

export function MonatAnsicht({ tag, von, bis, jeTag, auftraege, zeiten, plaetze, konflikte, onTag, onEintrag, onVerschieben, onNeu }) {
  const [ueber, setUeber] = useState(null)
  const [gewaehlt, setGewaehlt] = useState(null)      // am Handy: Liste des angetippten Tages unter dem Monat
  const monat = isoDatum(tag).slice(0, 7)
  const wahl = gewaehlt?.startsWith(monat) ? gewaehlt : isoDatum().startsWith(monat) ? isoDatum() : `${monat}-01`
  const wahlTag = tagStart(`${wahl}T12:00:00Z`)
  return (
    <>
      <div className="kal-monat card" role="group" aria-label="Monatsansicht">
        <div className="kal-kw kal-kopf">KW</div>
        {TAGE.map((t) => <div key={t} className="kal-kopf">{t}</div>)}
        {tageVon(von, bis).map((t) => {
          const k = isoDatum(t), l = jeTag[k] || [], frei = feiertag(t), p = auslastung(auftraege, t, zeiten, plaetze)
          return [
            wochentag(t) === 1 && <div key={`kw${k}`} className="kal-kw">{kalenderwoche(t)}</div>,
            <div key={k} className={`kal-tag ${k.startsWith(monat) ? '' : 'fremd'} ${heute(t) ? 'heute' : ''} ${p == null ? 'zu' : ''} ${ueber === k ? 'ueber' : ''} ${wahl === k ? 'wahl' : ''}`} {...ablage(t, setUeber, onVerschieben)}>
              <div className="kal-tag-kopf">
                <button type="button" className="kal-zahl" aria-label={`${wt(t)} ${kurz(t)}${frei ? `, ${frei}` : ''}: ${l.length} Einträge, Tag öffnen`} onClick={() => onTag(t)}>{Number(k.slice(8))}</button>
                {frei && <small>{frei}</small>}
                <button type="button" className="kal-plus" aria-label={`Neuer Termin am ${kurz(t)}`} onClick={() => onNeu(t)}>+</button>
              </div>
              <div className="kal-eintraege">
                {l.slice(0, l.length > 4 ? 3 : 4).map((e) => <Eintrag key={e.schluessel} e={e} konflikte={konflikte} onClick={onEintrag} />)}
                {l.length > 4 && <button type="button" className="link kal-mehr" onClick={() => onTag(t)}>+ {l.length - 3} weitere</button>}
              </div>
              <Balken p={p} />
              <button type="button" className="kal-tippen" aria-label={`${wt(t)} ${kurz(t)}: ${l.length} Einträge anzeigen`} aria-pressed={wahl === k} onClick={() => setGewaehlt(k)}>
                <span>{Number(k.slice(8))}</span>{l.length > 0 && <b>{l.length}</b>}
              </button>
            </div>,
          ]
        })}
      </div>
      <Card className="kal-wahl" title={`${wt(wahlTag)} ${kurz(wahlTag)}${feiertag(wahlTag) ? ` · ${feiertag(wahlTag)}` : ''}`}
        actions={<><button type="button" className="btn small" onClick={() => onTag(wahlTag)}>Tag öffnen</button><button type="button" className="btn small primary" onClick={() => onNeu(wahlTag)}>+ Termin</button></>}>
        {(jeTag[wahl] || []).map((e) => <Eintrag key={e.schluessel} e={e} konflikte={konflikte} onClick={onEintrag} lang />)}
        {!jeTag[wahl] && <p className="muted">Nichts eingetragen.</p>}
      </Card>
    </>
  )
}

export function WocheAnsicht({ von, bis, jeTag, auftraege, buehnen, zeiten, konflikte, onTag, onEintrag, onVerschieben, onNeu }) {
  const [ueber, setUeber] = useState(null)
  // Sonntag nur, wenn etwas eingetragen oder geöffnet ist
  const tage = tageVon(von, bis).filter((t) => wochentag(t) !== 0 || jeTag[isoDatum(t)] || zeiten?.['7'])
  return (
    <div className="plan-woche" style={{ '--tage': tage.length }}>
      {tage.map((t) => {
        const k = isoDatum(t), l = jeTag[k] || [], p = auslastung(auftraege, t, zeiten, buehnen.length)
        return (
          <div key={k} className={`card plan-tag ${heute(t) ? 'heute' : ''} ${ueber === k ? 'ueber' : ''}`} {...ablage(t, setUeber, onVerschieben)}>
            <button className="plan-tag-kopf" onClick={() => onTag(t)}>
              <b>{wt(t)} {kurz(t)}</b><span className="muted">{feiertag(t) || (p == null ? 'geschlossen' : `${p} % belegt`)}</span>
            </button>
            <Balken p={p} />
            {l.map((e) => <Eintrag key={e.schluessel} e={e} konflikte={konflikte} onClick={onEintrag} lang platz={e.art === 'termin' && (buehnen.find((b) => b.id === e.daten.buehne_id)?.name || 'ohne Platz')} />)}
            <button type="button" className="link kal-neu" onClick={() => onNeu(t)}>+ Termin</button>
          </div>
        )
      })}
    </div>
  )
}

export function AgendaAnsicht({ von, bis, jeTag, buehnen, konflikte, onTag, onEintrag }) {
  const tage = tageVon(von, bis).filter((t) => jeTag[isoDatum(t)] || feiertag(t) || heute(t))
  return (
    <Card title="Die nächsten 14 Tage">
      {tage.map((t) => {
        const l = jeTag[isoDatum(t)] || []
        return (
          <section key={isoDatum(t)} className={`kal-agenda-tag ${heute(t) ? 'heute' : ''}`}>
            <button type="button" className="kal-agenda-datum" onClick={() => onTag(t)}><b>{Number(isoDatum(t).slice(8))}</b><span>{wt(t)}{heute(t) ? ' · heute' : ''}</span></button>
            <div>
              {feiertag(t) && <div className="muted">{feiertag(t)}</div>}
              {l.map((e) => <Eintrag key={e.schluessel} e={e} konflikte={konflikte} onClick={onEintrag} lang platz={e.art === 'termin' && (buehnen.find((b) => b.id === e.daten.buehne_id)?.name || 'ohne Platz')} />)}
              {!l.length && !feiertag(t) && <div className="muted">Keine Termine</div>}
            </div>
          </section>
        )
      })}
      {!tage.length && <p className="muted">Keine Termine in diesem Zeitraum.</p>}
    </Card>
  )
}
