import { useEffect, useState } from 'react'
import { aufTheme, firmenfarbe, setFirmenfarbe, setSkin, skinWahl } from './lib/theme'
import { firmenToene } from './lib/firmenfarbe'
import { aufOptik, MISCHUNG, optik, setOptik, setStufe, stufeVon, TEMPO } from './lib/optik'
import { SKINS } from './lib/skins'

/** Aussehen wählen: kleine Vorschau je Skin, wirkt sofort und nur auf diesem Gerät */
export default function SkinWahl() {
  const [an, setAn] = useState(skinWahl())
  const [farbe, setFarbe] = useState(firmenfarbe())
  useEffect(() => aufTheme(() => { setAn(skinWahl()); setFarbe(firmenfarbe()) }), [])
  const eigen = firmenToene(farbe).light
  return (<>
    <fieldset className="skin-wahl">
      <legend>Aussehen</legend>
      {SKINS.map((s) => (
        <label key={s.key} className={an === s.key ? 'an' : ''}>
          <input type="radio" name="skin" value={s.key} checked={an === s.key} onChange={() => setSkin(s.key)} />
          <span className="skin-bild" style={{ background: s.key === 'firma' ? eigen.bg : s.grund }} aria-hidden="true"><i style={{ background: s.key === 'firma' ? eigen.side : s.leiste }} /><b style={{ background: s.key === 'firma' ? eigen.accent : s.akzent }} /></span>
          <span><strong>{s.name}</strong><small>{s.text}</small></span>
        </label>
      ))}
    </fieldset>
    {an === 'firma' && <label className="firma-farbe">Firmenfarbe<input type="color" value={farbe} onChange={(e) => setFirmenfarbe(e.target.value)} />
      <small>Zu helle oder dunkle Farben werden angepasst, damit alles lesbar bleibt.</small></label>}
    <OptikWahl />
  </>)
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
