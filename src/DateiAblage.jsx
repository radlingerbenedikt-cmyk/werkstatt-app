import { useEffect, useState } from 'react'
import { useToast } from './ui'
import { feldFinden } from './lib/dateiziel'

const GRUND = {
  keins: 'Hier passt diese Datei nicht. Auf der Seite gibt es kein Feld dafür.',
  mehrere: 'Hier gibt es mehrere Felder. Bitte genau auf den gewünschten Knopf ziehen.',
  viele: 'Hier geht nur eine Datei auf einmal.',
}

// Beim Einfügen gibt es keinen Mauszeiger: gemeint ist der zuletzt angeklickte Bereich
const GRUND_EINFUEGEN = { ...GRUND, mehrere: 'Hier gibt es mehrere Felder. Bitte erst in den gewünschten Bereich klicken, dann einfügen.' }

/**
 * Dateien vom Computer in die App ziehen. Gilt für jedes Datei-Feld, ohne dass die Seiten etwas dafür tun:
 * Die Datei landet im Feld, als wäre sie dort ausgewählt worden. Daneben abgelegt passiert nichts,
 * sonst würde der Browser die App verlassen und die Datei öffnen.
 */
export default function DateiAblage() {
  const toast = useToast()
  const [ziel, setZiel] = useState(null)
  useEffect(() => {
    let eigen = false, markiert = null
    const zeigen = (r) => {
      if (markiert !== (r?.bereich || null)) { markiert?.classList.remove('datei-ziel'); markiert = r?.bereich || null; markiert?.classList.add('datei-ziel') }
      const text = !r ? null : r.feld ? 'Hier loslassen' : GRUND[r.grund]
      setZiel((z) => (z?.text === text ? z : text && { text, geht: !!r.feld }))
    }
    const uebergeben = (dateien, start, grund) => {
      const r = feldFinden(start, dateien)
      if (!r.feld) return toast.err(grund[r.grund])
      if (dateien.length > 1 && !r.feld.multiple) return toast.err(grund.viele)
      const d = new DataTransfer()
      dateien.forEach((f) => d.items.add(f))
      r.feld.files = d.files
      r.feld.dispatchEvent(new Event('change', { bubbles: true }))
    }
    const mitDatei = (e) => !eigen && [...(e.dataTransfer?.types || [])].includes('Files')
    const start = () => { eigen = true }      // Bild oder Text aus der App selbst
    const schluss = () => { eigen = false }
    const ueber = (e) => {
      if (!mitDatei(e)) return
      e.preventDefault()
      const teile = [...e.dataTransfer.items].filter((i) => i.kind === 'file').map((i) => ({ type: i.type }))
      const r = feldFinden(e.target, teile)
      e.dataTransfer.dropEffect = r.feld ? 'copy' : 'none'
      zeigen(r)
    }
    const raus = (e) => { if (!e.relatedTarget) zeigen(null) }
    const ablegen = (e) => {
      if (!mitDatei(e)) return
      e.preventDefault(); zeigen(null)
      const dateien = [...e.dataTransfer.files]
      if (!dateien.length) return
      uebergeben(dateien, e.target, GRUND)
    }
    let zuletzt = null
    const merken = (e) => { zuletzt = e.target }
    // Strg+V: Bildschirmfoto oder kopierte Datei. Steht auch Text in der Zwischenablage, bleibt Einfügen im Textfeld wie gewohnt
    const einfuegen = (e) => {
      const dateien = [...(e.clipboardData?.files || [])]
      if (!dateien.length || e.defaultPrevented) return
      const imFeld = e.target.closest?.('input:not([type=file]), textarea, [contenteditable]')
      if (imFeld && e.clipboardData.getData('text/plain')) return
      e.preventDefault()
      uebergeben(dateien, imFeld || (zuletzt?.isConnected ? zuletzt : e.target), GRUND_EINFUEGEN)
    }
    const paare = [['pointerdown', merken], ['paste', einfuegen], ['dragstart', start], ['dragend', schluss], ['dragover', ueber], ['dragleave', raus], ['drop', ablegen]]
    paare.forEach(([n, f]) => window.addEventListener(n, f))
    return () => { paare.forEach(([n, f]) => window.removeEventListener(n, f)); markiert?.classList.remove('datei-ziel') }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return ziel && <div className={`datei-hinweis ${ziel.geht ? '' : 'nein'}`} role="status">{ziel.text}</div>
}
