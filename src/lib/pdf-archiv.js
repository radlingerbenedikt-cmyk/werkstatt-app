// Archivierte Originale niemals durch neu erzeugte PDFs ersetzen.
export async function archivOriginal(r, laden, hash) {
  if (!r.pdf_pfad && !r.pdf_sha256) return null
  if (archivStatus(r) !== 'Metadaten vorhanden – ungeprüft') throw new Error('PDF-Archiv: unvollständige oder ungültige Metadaten.')
  const bytes = await laden(r.pdf_pfad)
  if (!bytes) throw new Error('PDF-Archiv: Original nicht abrufbar.')
  if (await hash(bytes) !== r.pdf_sha256) throw new Error('PDF-Archiv: Prüfsumme stimmt nicht. Original nicht verwenden.')
  return bytes
}

// Metadaten allein sind kein Integritätsnachweis.
export function archivStatus(r) {
  if (!r.pdf_pfad && !r.pdf_sha256) return 'Noch nicht abgelegt'
  if (typeof r.pdf_pfad !== 'string' || !r.pdf_pfad.trim() || typeof r.pdf_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(r.pdf_sha256)) return 'Metadaten fehlerhaft'
  return 'Metadaten vorhanden – ungeprüft'
}

/**
 * PDF einmalig ablegen und an der Rechnung vermerken. Bricht das Netz zwischen Ablegen und Vermerken ab, liegt die Datei
 * schon da: Dann wird sie übernommen, aber nur, wenn sie Byte für Byte der neu erzeugten gleicht (das PDF entsteht immer gleich).
 */
export async function archivAblegen({ pfad, bytes, hochladen, laden, vermerken, hash }) {
  const h = await hash(bytes)
  if (!(await hochladen(pfad, bytes))) {
    const da = await laden(pfad).catch(() => null)
    if (!da) throw new Error('PDF-Archiv: Ablage fehlgeschlagen. Bitte Internet prüfen und nochmal versuchen.')
    if (await hash(da) !== h) throw new Error('PDF-Archiv: Zu dieser Rechnung liegt schon ein anderes PDF. Es wird nicht überschrieben. Bitte Archivbestand prüfen.')
  }
  await vermerken({ pdf_pfad: pfad, pdf_sha256: h })
}
