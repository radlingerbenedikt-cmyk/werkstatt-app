export function portalHistorie(rows) {
  return (Array.isArray(rows) ? rows : []).filter(r => r?.id && r.fahrzeug_id).map(r => ({
    id:r.id, rechnungsnr:r.rechnungsnr, fahrzeug_id:r.fahrzeug_id,
    kennzeichen:r.kennzeichen || 'Kennzeichen nicht hinterlegt', datum:r.datum || null,
    km:r.km_stand != null && r.km_stand !== '' && Number.isInteger(Number(r.km_stand)) && Number(r.km_stand)>=0 ? Number(r.km_stand):null,
    arbeiten:Array.isArray(r.arbeiten)?r.arbeiten.filter(a=>typeof a==='string' && a.trim()):[]
  })).sort((a,b)=>String(b.datum||'').localeCompare(String(a.datum||'')) || String(b.rechnungsnr||'').localeCompare(String(a.rechnungsnr||'')))
}
