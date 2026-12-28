// Terminerinnerung am Vortag. Reine Logik, testbar. Der Text ist derselbe wie auf dem Server.
import { isoDatum } from './format.js'
import { teileBis } from './teilebedarf.js'
export { terminText } from '../../supabase/functions/termin-erinnern/text.js'

/** Kennung im Nachrichtenverlauf, gleich wie werkstatt_intern.termin_bezug(): Ein verlegter Termin zählt als neuer */
export const terminBezug = (a) => `termin:${a.id}:${new Date(a.termin).toISOString().replace(/[-:]/g, '').slice(0, 13)}`
/** Termine ab morgen bis zum nächsten Arbeitstag, das Auto ist noch nicht da */
export function anstehend(auftraege, tag = isoDatum()) {
  const bis = teileBis(tag)
  return auftraege.filter((a) => { const t = a.termin && isoDatum(new Date(a.termin)); return a.status === 'angenommen' && !a.da_seit && !a.unterschrieben_am && t > tag && t <= bis }).sort((a, b) => new Date(a.termin) - new Date(b.termin))
}
