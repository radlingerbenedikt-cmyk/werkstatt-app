import { useEffect, useState } from 'react'
import { altesProgramm, aufTheme, firmenfarbe, setAltesProgramm, setFirmenfarbe, setSkin, skinWahl } from './lib/theme'
import { altToene, ROHR } from './lib/rohrfarbe'
import { firmenToene } from './lib/firmenfarbe'
import { aufOptik, MISCHUNG, optik, setOptik, setStufe, stufeVon, TEMPO } from './lib/optik'
import { SKINS } from './lib/skins'

/** Aussehen wählen: kleine Vorschau je Skin, wirkt sofort und nur auf diesem Gerät */
export default function SkinWahl() {
  const [an, setAn] = useState(skinWahl())
  const [farbe, setFarbe] = useState(firmenfarbe())
  useEffect(() => aufTheme(() => { setAn(skinWahl()); setFarbe(firmenfarbe()) }), [])
  const bild = (s) => (s.key === 'firma' ? firmenToene(farbe).light : s.key === 'terminal' ? altToene(altesProgramm()).dark : { bg: s.grund, side: s.leiste, accent: s.akzent })
  return (<>
    <fieldset className="skin-wahl">
      <legend>Aussehen</legend>
      {SKINS.map((s) => (
        <label key={s.key} className={an === s.key ? 'an' : ''}>
          <input type="radio" name="skin" value={s.key} checked={an === s.key} onChange={() => setSkin(s.key)} />
          <span className="skin-bild" style={{ background: bild(s).bg }} aria-hidden="true"><i style={{ background: bild(s).side }} /><b style={{ background: bild(s).accent }} /></span>
          <span><strong>{s.name}</strong><small>{s.text}</small></span>
        </label>
      ))}
    </fieldset>
    {an === 'firma' && <label className="firma-farbe">Firmenfarbe<input type="color" value={farbe} onChange={(e) => setFirmenfarbe(e.target.value)} />
      <small>Zu helle oder dunkle Farben werden angepasst, damit alles lesbar bleibt.</small></label>}
    {an === 'terminal' && <AltWahl />}
    <OptikWahl />
  </>)
}

/** Farbe, Farbigkeit, Schrift und Bildröhre für „Altes Programm“ */
function AltWahl() {
  const [o, setO] = useState(altesProgramm())
  useEffect(() => aufTheme(() => setO(altesProgramm())), [])
  const eigen = !ROHR.some(([f]) => f === o.farbe)
  const zeile = (name, k, liste) => (
    <div className="optik-zeile" role="group" aria-label={name}><b>{name}</b>
      {liste.map(([w, t]) => <button key={t} type="button" className={`btn ${o[k] === w ? 'primary' : ''}`} aria-pressed={o[k] === w} onClick={() => setAltesProgramm({ [k]: w })}>{t}</button>)}
    </div>
  )
  return (
    <section className="optik-wahl" aria-label="Altes Programm einstellen">
      <div className="optik-zeile" role="group" aria-label="Farbe"><b>Farbe</b>
        {ROHR.map(([f, t]) => <button key={f} type="button" className={`btn rohr ${o.farbe === f ? 'primary' : ''}`} aria-pressed={o.farbe === f} onClick={() => setAltesProgramm({ farbe: f })}><i style={{ background: f }} aria-hidden="true" />{t}</button>)}
        <label className={`btn rohr ${eigen ? 'primary' : ''}`}>Eigene<input type="color" value={o.farbe} onChange={(e) => setAltesProgramm({ farbe: e.target.value })} /></label>
      </div>
      {zeile('Farbigkeit', 'bunt', [[false, 'Einfarbig'], [true, 'Mehrfarbig']])}
      <div className="rohr-probe" role="group" aria-label="So sehen die Zustände aus"><span className="badge gruen">Fertig</span> <span className="badge gelb">Wartet</span> <span className="badge rot">Storniert</span> <span className="badge blau">Termin</span></div>
      {zeile('Schrift', 'gross', [[false, 'Normal'], [true, 'Groß']])}
      <label className="optik-schalter"><span><strong>Bildröhre</strong><small>Feine Zeilen und leichtes Leuchten, nur im Dunkeln</small></span>
        <input type="checkbox" checked={o.roehre} onChange={(e) => setAltesProgramm({ roehre: e.target.checked })} /></label>
    </section>
  )
}

/** Effekte: Stufe wählen oder einzeln mischen */
function OptikWahl() {
  const [o, setO] = useState(optik())
  useEffect(() => aufOptik(setO), [])
  const stufe = stufeVon(o)
  const knoepfe = (name, liste, an, setzen) => (
    <div className="optik-zeile" role="group" aria-label={name}><b>{name}</b>
      {liste.map(([k, text]) => <button key={k} type="button" className={`btn ${an === k ? 'primary' : ''}`} aria-pressed={an === k} onClick={() => setzen(k)}>{text}</button>)}
    </div>
  )
  return (
    <section className="optik-wahl" aria-label="Effekte">
      {knoepfe('Effekte', [['voll', 'Voll'], ['dezent', 'Dezent'], ['aus', 'Aus']], stufe, setStufe)}
      {MISCHUNG.map(([k, name, text]) => (
        <label key={k} className="optik-schalter"><span><strong>{name}</strong><small>{text}</small></span>
          <input type="checkbox" checked={o[k]} onChange={(e) => setOptik({ [k]: e.target.checked })} /></label>
      ))}
      {o.bewegung && knoepfe('Tag und Nacht', Object.entries(TEMPO).map(([k, t]) => [k, t.name]), o.tempo, (tempo) => setOptik({ tempo }))}
      <label className="optik-schalter"><span><strong>Kurzbefehle</strong><small>Am PC unten eine Leiste: Ziffer drücken statt klicken</small></span>
        <input type="checkbox" checked={o.leiste} onChange={(e) => setOptik({ leiste: e.target.checked })} /></label>
    </section>
  )
}
