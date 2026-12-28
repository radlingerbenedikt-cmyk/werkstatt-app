/** Eine Anleitung als eigenes Blatt drucken, ohne die App dahinter. teile: [Überschrift | null, [Schritte]] */
export function blattDrucken(titel, teile, fuss) {
  document.querySelectorAll('.druck-blatt').forEach((e) => e.remove())
  const blatt = document.createElement('div'), stil = document.createElement('style')
  blatt.className = 'druck-blatt'
  stil.textContent = `@media screen { .druck-blatt { display: none; } }
@media print { body > *:not(.druck-blatt) { display: none !important; } .druck-blatt, .druck-blatt * { visibility: visible !important; } .druck-blatt { font: 11.5pt/1.45 sans-serif; color: #000; } .druck-blatt li { margin: 2.5mm 0; overflow-wrap: anywhere; } .druck-blatt h2 { font-size: 13pt; margin: 6mm 0 2mm; } }`
  const dazu = (art, text, wo = blatt) => { const e = document.createElement(art); if (text) e.textContent = text; wo.append(e); return e }
  blatt.append(stil); dazu('h1', titel)
  for (const [kopf, schritte] of teile) { if (kopf) dazu('h2', kopf); const ol = dazu('ol'); for (const t of schritte) dazu('li', t, ol) }
  if (fuss) dazu('p', fuss)
  document.body.append(blatt)
  // Am Handy kommt print() sofort zurück: erst nach dem Drucken aufräumen
  window.addEventListener('afterprint', () => setTimeout(() => blatt.remove(), 1000), { once: true })
  window.print()
}
