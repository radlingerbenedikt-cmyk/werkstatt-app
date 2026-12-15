import { useEffect, useRef } from 'react'
import * as pdfjs from 'pdfjs-dist/build/pdf'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'
import { Btn, Modal } from './ui'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Zeigt ein PDF direkt in der Seite an (funktioniert auch dort, wo neue Fenster blockiert sind) */
export default function PdfViewer({ bytes, titel, onClose, onSave }) {
  const ref = useRef()
  useEffect(() => {
    let abbruch = false
    const ziel = ref.current
    ;(async () => {
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise
      if (abbruch) return
      ziel.textContent = ''
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const vp = page.getViewport({ scale: 2 })
        const c = document.createElement('canvas')
        c.width = vp.width
        c.height = vp.height
        c.className = 'pdf-seite'
        ziel.appendChild(c)
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
        if (abbruch) return
      }
    })().catch((e) => { if (ziel) ziel.textContent = 'Vorschau nicht möglich: ' + e.message })
    return () => { abbruch = true }
  }, [bytes])
  return (
    <Modal title={titel} onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Schließen</Btn>{onSave && <Btn variant="primary" onClick={onSave}>PDF speichern</Btn>}</>}>
      <div ref={ref} className="pdf-view">Lädt …</div>
    </Modal>
  )
}
