import { useState } from 'react'
import { Btn } from './ui'

/** Lange Listen: zuerst der Anfang, der Rest auf Knopfdruck. Es wird nie etwas verschwiegen, die Gesamtzahl steht am Knopf */
export default function KurzListe({ liste, erste = 6, name = 'Einträge', className, children }) {
  const [alle, setAlle] = useState(false)
  return <>
    <div className={className}>{(alle ? liste : liste.slice(0, erste)).map(children)}</div>
    {liste.length > erste && <Btn onClick={() => setAlle(!alle)} aria-expanded={alle}>{alle ? 'Weniger zeigen' : `Alle ${liste.length} ${name} zeigen`}</Btn>}
  </>
}
