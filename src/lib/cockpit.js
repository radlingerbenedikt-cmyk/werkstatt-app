export function zielstand(ist, ziel) {
  if (ist == null || !Number.isFinite(Number(ist)) || !Number.isFinite(Number(ziel)) || Number(ziel) <= 0) return null
  const prozent = Math.round(Number(ist) / Number(ziel) * 100)
  return { prozent, balken: Math.max(0, Math.min(100, prozent)), erreicht: Number(ist) >= Number(ziel) }
}
