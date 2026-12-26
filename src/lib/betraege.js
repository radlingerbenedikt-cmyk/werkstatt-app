/** Beträge auf diesem Gerät unscharf zeigen, z. B. wenn ein Kunde mit auf den Bildschirm schaut. Reine Anzeige: Wer etwas gar nicht sehen soll, bekommt das Recht dazu nicht */
const K = 'werkstatt-betraege-aus'
export const betraegeAus = () => { try { return localStorage.getItem(K) === '1' } catch { return false } }
export function betraegeSetzen(aus) {
  try { if (aus) localStorage.setItem(K, '1'); else localStorage.removeItem(K) } catch { /* Speicher gesperrt */ }
  document.documentElement.toggleAttribute('data-betraege-aus', aus)
}
