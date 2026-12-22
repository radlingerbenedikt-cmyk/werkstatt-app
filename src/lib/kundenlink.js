/**
 * Gilt der Kundenlink noch (mindestens `tage` Tage)? Durchgesetzt wird das in der Datenbank (Migration 075).
 * Fehlt die Spalte noch (undefined), gilt der Link wie bisher unbegrenzt.
 */
export const portalAktiv = (k, tage = 0, jetzt = Date.now()) => !!k?.portal_token
  && (k.portal_bis === undefined || Date.parse(k.portal_bis || 0) > jetzt + tage * 86400000)
