import { useEffect, useState } from 'react'
import Icon from './Icon'
import { betraegeAus, betraegeSetzen } from './lib/betraege'

export default function BetraegeKnopf({ className = 'link' }) {
  const [aus, setAus] = useState(betraegeAus)
  useEffect(() => betraegeSetzen(aus), [aus])
  return <button type="button" className={className} aria-pressed={aus} onClick={() => setAus(!aus)}><Icon name="auge" size={16} />{aus ? 'Beträge zeigen' : 'Beträge verbergen'}</button>
}
