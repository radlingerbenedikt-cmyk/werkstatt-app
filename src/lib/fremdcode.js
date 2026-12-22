/**
 * Browser-Sperre gegen eingeschleusten Code (Trusted Types, siehe scripts/sicherheitsheader.mjs).
 * Der Browser lehnt HTML und Skriptadressen aus Text ab, auch wenn später jemand versehentlich innerHTML benutzt.
 * Erlaubt bleiben: eigene Dateien der App als Worker und das Lesen von XML (Bank, E-Rechnung), das nie ausgeführt wird.
 * Muss vor allen anderen Modulen geladen werden.
 */
export function skriptAdresse(u, basis) {
  const x = new URL(u, basis)
  if (x.origin !== new URL(basis).origin || !/^https?:$/.test(x.protocol)) throw new TypeError('Fremder Code gesperrt')
  return String(u)
}
export function nurXmlLesen(text, _art, stelle) {
  if (stelle !== 'DOMParser parseFromString') throw new TypeError('HTML aus Text ist gesperrt')
  return text
}
if (typeof window !== 'undefined' && window.trustedTypes?.createPolicy) {
  try { window.trustedTypes.createPolicy('default', { createHTML: nurXmlLesen, createScriptURL: (u) => skriptAdresse(u, document.baseURI) }) } catch { /* schon angelegt */ }
}
