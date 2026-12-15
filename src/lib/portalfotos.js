export const fotoArt = art => ({schaden:'Schadensdokumentation',fertig:'Nach der Reparatur',sonstiges:'Werkstattfoto'})[art] || null
export const fotoTeilbar = f => Boolean(fotoArt(f?.art) && typeof f.bild === 'string' && f.bild.length <= 1000000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(f.bild))
export const portalFotos = rows => (Array.isArray(rows) ? rows : []).filter(fotoTeilbar).slice(0,20)
