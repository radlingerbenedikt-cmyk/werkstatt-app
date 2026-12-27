import { ordnungSetzen, useOrdnungStand } from './ordnungStand'

/** Lieblingsarbeiten von der Speisekarte, je Konto (liegt bei der eigenen Ordnung, Migration 112) */
export function useFavoriten() {
  const l = useOrdnungStand().seiten.paketfavoriten || []
  return { hat: (id) => l.some((x) => x.id === id), um: (id) => ordnungSetzen((s) => { const da = s.seiten.paketfavoriten || []; return { ...s, seiten: { ...s.seiten, paketfavoriten: da.some((x) => x.id === id) ? da.filter((x) => x.id !== id) : [...da, { id }] } } }) }
}
