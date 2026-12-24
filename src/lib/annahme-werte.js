// Eigene Datei, damit die Halle dafür nicht den ganzen PDF-Baustein lädt
export const TANK = ['leer', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'voll']
export const ja = (b) => (b === true ? 'ja' : b === false ? 'nein' : '–')

/** Wurde beim Check-in überhaupt ein Zustand festgehalten? Sonst darf nirgends „keine Vorschäden“ stehen. */
export const zustandErfasst = (a, fotos = []) => a.tank != null || !!a.warnleuchten?.length || a.felgenschloss != null || a.serviceheft != null || !!a.wertsachen
  || fotos.some((f) => ['annahme', 'schaden'].includes(f.art))
