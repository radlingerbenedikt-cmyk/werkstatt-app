// Startet die Texterkennung. Trusted Types gelten auch hier: erlaubt sind nur Dateien aus diesem Ordner.
if (self.trustedTypes?.createPolicy) {
  self.trustedTypes.createPolicy('default', { createScriptURL: (u) => {
    if (!new URL(u, self.location.href).href.startsWith(new URL('./', self.location.href).href)) throw new TypeError('Fremder Code gesperrt')
    return u
  } })
}
importScripts('./worker.min.js')
