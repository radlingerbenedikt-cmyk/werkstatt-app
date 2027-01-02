import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { Btn, Modal } from './ui'
import { cockpitAn, gespiegelt, kameraMerken, kameraWahl, kameraWunsch } from './lib/halter'

/**
 * Barcode/QR scannen: Kamera live (wo erlaubt), Foto als Ausweichlösung,
 * oder Eingabe per Hand bzw. USB-/Bluetooth-Scanner (tippt wie eine Tastatur).
 */
export default function Scanner({ titel = 'Scannen', hinweis, onCode, onClose, bleibOffen }) {
  const video = useRef()
  const stopRef = useRef(null)
  const [status, setStatus] = useState('Kamera wird gestartet …')
  const [hand, setHand] = useState('')
  const [zuletzt, setZuletzt] = useState(null)
  const fotoRef = useRef()
  const [kamera, setKamera] = useState(kameraWahl), [spiegel, setSpiegel] = useState(kamera === 'vorne')
  const zuletztRef = useRef({ code: null, t: 0 })

  const treffer = (code, manuell) => {
    const c = String(code || '').trim()
    if (!c) return
    const jetzt = Date.now()
    if (!manuell && zuletztRef.current.code === c && jetzt - zuletztRef.current.t < 2500) return   // Kamera: dieselbe Packung nicht doppelt
    zuletztRef.current = { code: c, t: jetzt }
    try { navigator.vibrate?.(80) } catch { /* egal */ }
    setZuletzt(c)
    onCode(c)
    if (!bleibOffen) { stopRef.current?.(); onClose() }
  }

  useEffect(() => {
    let aus = false
    const bereit = () => {
      setSpiegel(gespiegelt(kamera, video.current?.srcObject?.getVideoTracks?.()[0]?.getSettings?.().facingMode))
      setStatus(kamera === 'vorne' ? 'Code mit etwas Abstand vor das Gerät halten' : 'Code in den Rahmen halten')
    }
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('keine Kamera')
        if ('BarcodeDetector' in window) {
          const det = new window.BarcodeDetector()
          const stream = await navigator.mediaDevices.getUserMedia(kameraWunsch(kamera))
          if (aus) { stream.getTracks().forEach((t) => t.stop()); return }
          video.current.srcObject = stream
          stopRef.current = () => stream.getTracks().forEach((t) => t.stop())
          await video.current.play()
          bereit()
          const schleife = async () => {
            if (aus) return
            try { const r = await det.detect(video.current); if (r[0]) treffer(r[0].rawValue) } catch { /* weiter */ }
            setTimeout(schleife, 250)
          }
          schleife()
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          const leser = new BrowserMultiFormatReader()
          const ctrl = await leser.decodeFromConstraints(kameraWunsch(kamera), video.current, (r) => { if (r) treffer(r.getText()) })
          if (aus) { ctrl.stop(); return }
          stopRef.current = () => ctrl.stop()
          bereit()
        }
      } catch {
        stopRef.current?.()
        if (aus) return
        setStatus('Kamera nicht verfügbar – Foto aufnehmen oder Code eintippen.')
      }
    })()
    return () => { aus = true; stopRef.current?.(); stopRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kamera])
  const wechseln = () => {
    const k = kamera === 'vorne' ? 'hinten' : 'vorne'
    setStatus('Kamera wird gestartet …'); kameraMerken(k); setKamera(k)
  }

  const fotoLesen = async (datei) => {
    setStatus('Lese Foto …')
    let url
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser')
      url = URL.createObjectURL(datei)
      const r = await new BrowserMultiFormatReader().decodeFromImageUrl(url)
      treffer(r.getText(), true)
      setStatus('Erkannt')
    } catch {
      setStatus('Kein Code im Foto erkannt – näher ran, scharf stellen oder eintippen.')
    } finally { if (url) URL.revokeObjectURL(url) }
  }

  return (
    <Modal title={titel} eingaben={false} onClose={() => { stopRef.current?.(); onClose() }}
      footer={<Btn onClick={() => { stopRef.current?.(); onClose() }}>{bleibOffen ? 'Fertig' : 'Abbrechen'}</Btn>}>
      {hinweis && <p className="muted" style={{ marginTop: 0 }}>{hinweis}</p>}
      <div className={`scanner ${spiegel ? 'gespiegelt' : ''}`}><video ref={video} muted playsInline /><div className="scanner-rahmen" /></div>
      <div className="muted" style={{ margin: '8px 0' }}>{status}{zuletzt && bleibOffen && <> · zuletzt: <b>{zuletzt}</b></>}</div>
      <div className="actions">
        <Btn onClick={wechseln}>{kamera === 'vorne' ? 'Rückkamera nehmen' : 'Frontkamera nehmen'}</Btn>
        <Btn onClick={() => fotoRef.current?.click()}><Icon name="kamera" /> Foto statt Kamera</Btn>
        <input ref={fotoRef} type="file" accept="image/*" capture={kamera === 'vorne' ? 'user' : 'environment'} hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) fotoLesen(f) }} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); treffer(hand, true); setHand('') }} style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <input value={hand} onChange={(e) => setHand(e.target.value)} placeholder="Code eintippen oder Hand-Scanner" aria-label="Code" autoFocus={!cockpitAn()} style={{ flex: 1 }} />
        <Btn type="submit">OK</Btn>
      </form>
    </Modal>
  )
}

/** Artikel zu einem gescannten Code finden (EAN, Artikelnr., Herstellernr.) */
export async function artikelZuCode(supabase, q, code) {
  const c = code.trim()
  for (const feld of ['ean', 'artikelnr', 'herstellernr']) {
    const r = await q(supabase.from('artikel').select('*').eq(feld, c).limit(1))
    if (r[0]) return r[0]
  }
  return null
}
