import { useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Btn, useAction } from './ui'
import { download } from './lib/format'
import { satzVon } from './Durchsicht'
import Icon from './Icon'
import PdfViewer from './PdfViewer'

/** Annahmeprotokoll ansehen. Erscheint nur, wenn der Kunde unterschrieben hat. auftrag samt kunde und fahrzeug */
export function ProtokollKnopf({ auftrag: a, className = '' }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [pdf, setPdf] = useState(null)
  if (!a.unterschrieben_am) return null
  const zeigen = () => run(async () => {
    const [fotos, [check]] = await Promise.all([
      q(supabase.from('auftrag_foto').select('art, bild, notiz').eq('auftrag_id', a.id).in('art', ['annahme', 'schaden', 'tacho']).lte('erstellt_am', a.unterschrieben_am).order('erstellt_am')),
      q(supabase.from('fahrzeugcheck').select('punkte, angebote').eq('auftrag_id', a.id).eq('art', 'annahme')),
    ])
    const { annahmePdf } = await import('./lib/annahme-pdf')
    setPdf(await annahmePdf({ F: firma, a, K: a.kunde, FZ: a.fahrzeug, fotos, check, satz: satzVon(firma) }))
  })
  return <>
    <Btn className={className} onClick={zeigen} disabled={busy}><Icon name="rechnung" /> Annahmeprotokoll</Btn>
    {pdf && <PdfViewer bytes={pdf} titel={`Annahme ${a.auftragsnr}`} onClose={() => setPdf(null)} onSave={() => download(pdf, `Annahme_${a.auftragsnr}.pdf`, 'application/pdf')} />}
  </>
}
