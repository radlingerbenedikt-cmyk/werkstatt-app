import { useEffect, useState } from 'react'
import { aufTheme, setSkin, skinWahl } from './lib/theme'
import { SKINS } from './lib/skins'

/** Aussehen wählen: kleine Vorschau je Skin, wirkt sofort und nur auf diesem Gerät */
export default function SkinWahl() {
  const [an, setAn] = useState(skinWahl())
  useEffect(() => aufTheme(() => setAn(skinWahl())), [])
  return (
    <fieldset className="skin-wahl">
      <legend>Aussehen</legend>
      {SKINS.map((s) => (
        <label key={s.key} className={an === s.key ? 'an' : ''}>
          <input type="radio" name="skin" value={s.key} checked={an === s.key} onChange={() => setSkin(s.key)} />
          <span className="skin-bild" style={{ background: s.grund }} aria-hidden="true"><i style={{ background: s.leiste }} /><b style={{ background: s.akzent }} /></span>
          <span><strong>{s.name}</strong><small>{s.text}</small></span>
        </label>
      ))}
    </fieldset>
  )
}
