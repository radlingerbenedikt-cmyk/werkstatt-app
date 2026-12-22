import { supabase, demoMode } from '../supabase'

/** Foto vom Handy verkleinern → JPEG als data-URL (spart Speicher, ~100–200 KB) */
export async function verkleinern(datei, max = 1280, qualitaet = 0.72) {
  const url = URL.createObjectURL(datei)
  try {
    const img = await new Promise((ok, fehler) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => fehler(new Error('Bild konnte nicht gelesen werden'))
      i.src = url
    })
    const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * f)
    c.height = Math.round(img.naturalHeight * f)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', qualitaet)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const dataUrlBytes = (u) => Uint8Array.from(atob(u.split(',')[1]), (c) => c.charCodeAt(0))

/**
 * Foto per Claude auslesen (Edge Function „lieferschein-lesen“).
 * modus: 'kennzeichen' | 'fahrzeugschein' | 'tacho'
 */
export async function kiLesen(modus, dataUrl) {
  if (demoMode) throw new Error('Das Auslesen per KI braucht Supabase – in der Demo bitte von Hand eintragen.')
  const [kopf, daten] = dataUrl.split(',')
  const { data, error } = await supabase.functions.invoke('lieferschein-lesen', {
    body: { datei_base64: daten, media_type: kopf.match(/data:([^;]+)/)?.[1] || 'image/jpeg', modus },
  })
  const grund = error ? (await error.context?.json?.().catch(() => null))?.error || error.message : data?.error
  if (grund) throw new Error('Auslesen fehlgeschlagen: ' + grund)
  return data
}
