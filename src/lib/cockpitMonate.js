import { rpc } from '../supabase'
import { gemeinsam } from './gemeinsam'

/** Monatswerte eines Jahres. Im Unternehmer-Cockpit brauchen sie acht Karten auf einmal, gefragt wird je Jahr nur einmal */
export const cockpitMonate = (jahr) => gemeinsam(`cockpit_monate ${jahr}`, () => rpc('cockpit_monate', { p_jahr: jahr }))
