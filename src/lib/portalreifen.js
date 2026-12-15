export function reifenProfil(row = {}) {
  const werte = ['profil_vl','profil_vr','profil_hl','profil_hr'].map(k => {
    const v = row[k]; if (v == null || !['number','string'].includes(typeof v) || String(v).trim()==='') return null
    const n=Number(v); return Number.isFinite(n) && n>=0 && n<=99.9 ? n : null
  })
  const known=werte.filter(v=>v!==null), min=known.length?Math.min(...known):null
  const grenze=row.saison==='sommer'?3:['winter','ganzjahr'].includes(row.saison)?4:null
  const status=min===null?'unbekannt':min<1.6?'kritisch':grenze!==null&&min<grenze?'pruefen':known.length<4||grenze===null?'unvollstaendig':'kein_hinweis'
  return {werte,min,status,vollstaendig:known.length===4}
}
