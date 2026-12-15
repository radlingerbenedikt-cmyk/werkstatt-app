import { useState } from 'react'
import { Card, Field, Btn } from '../ui'
import { PRUEFPUNKTE, ZUSTAENDE, zustandsbericht } from '../lib/zustandscheck'
export default function Zustandscheck() {
  const [punkte, setPunkte] = useState({})
  const [meldung, setMeldung] = useState('')
  const set = (name, key, value) => setPunkte(old => ({...old, [name]: {...old[name], [key]: value}}))
  let bericht = '', fehler = ''
  try { bericht = zustandsbericht(punkte) } catch(e) { fehler = e.message }
  return <Card title="Technischer Fahrzeugcheck – Entwurf">
    <p className="muted">Separater Check, nicht Teil des unterschriebenen Annahmeprotokolls. Eingaben werden nicht gespeichert. Fotos können separat am Auftrag hinterlegt werden.</p>
    {PRUEFPUNKTE.map(name => <fieldset key={name} style={{marginBottom:12}}><legend>{name}</legend><div className="form">
      <Field label="Zustand"><select value={punkte[name]?.status || ZUSTAENDE[0]} onChange={e=>set(name,'status',e.target.value)}>{ZUSTAENDE.map(s=><option key={s}>{s}</option>)}</select></Field>
      {name.startsWith('Reifen') && <Field label="Profiltiefe (mm)"><input type="number" min="0" max="30" step="0.1" value={punkte[name]?.profil ?? ''} onChange={e=>set(name,'profil',e.target.value)}/></Field>}
      <Field label="Befund / Empfehlung" wide><textarea rows={2} value={punkte[name]?.notiz || ''} onChange={e=>set(name,'notiz',e.target.value)}/></Field>
    </div></fieldset>)}
    {fehler && <p role="alert">{fehler}</p>}
    <Field label="Bericht zum manuellen Übernehmen"><textarea readOnly rows={12} value={bericht}/></Field>
    <Btn disabled={!!fehler} onClick={async()=>{try {await navigator.clipboard.writeText(bericht);setMeldung('Bericht kopiert')} catch {setMeldung('Bitte Bericht im Textfeld manuell kopieren')}}}>Bericht kopieren</Btn><p role="status">{meldung}</p>
  </Card>
}
