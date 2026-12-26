import { useEffect, useSyncExternalStore } from 'react'
import { rpc } from './supabase'
import { teamAuswahl, teamHoeren, teamMerken, teamStand } from './lib/team'

export const useTeam = () => useSyncExternalStore(teamHoeren, teamStand)
/** Einmal nach dem Anmelden. Scheitert es, stehen überall die Namen aus der E-Mail */
export function useTeamLaden() {
  useEffect(() => { rpc('team_liste').then(teamMerken).catch(() => {}) }, [])
  return useTeam()
}
/** Vorschläge für „zuständig“, Mechaniker, Berater */
export function TeamVorschlaege({ id }) {
  return <datalist id={id}>{teamAuswahl(useTeam()).map((n) => <option key={n} value={n} />)}</datalist>
}
