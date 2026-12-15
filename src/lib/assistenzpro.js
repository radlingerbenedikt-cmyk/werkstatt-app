// Deterministische lokale Assistenz; keine KI-Aussagen oder Schreibaktionen.
export function kalkulation({minuten,satz,material,aufschlag,puffer}) {
 const vals=[minuten,satz,material,aufschlag,puffer].map(v=>String(v??'').trim()===''?NaN:Number(String(v).replace(',','.')))
 if(vals.some(v=>!Number.isFinite(v)||v<0||v>1000000)||vals[3]>1000||vals[4]>100) throw Error('Bitte gültige nichtnegative Kalkulationswerte eingeben.')
 const [m,s,e,a,p]=vals, cent=v=>Math.round(v*100)/100
 const arbeit=cent(m/60*s), teile=cent(e*(1+a/100)), netto=cent(arbeit+teile), ober=cent(netto*(1+p/100))
 return {arbeit,teile,netto,brutto:cent(netto*1.19),oberBrutto:cent(ober*1.19)}
}
export function navigation(text){
 const t=String(text).toLowerCase().trim()
 const routes=[[/^(öffne |zeige )?(leitstand|aufträge|werkstatt)$/,'/leitstand'],[/^(öffne |zeige )?(mahnwesen|offene posten)$/,'/mahnwesen'],[/^(öffne |zeige )?(bestellungen|einkauf)$/,'/bestellungen'],[/^(öffne |zeige )?(kunden|kundenakte)$/,'/kunden']]
 return routes.find(([r])=>r.test(t))?.[1]??null
}
export function diagnoseCheck({symptom,code,quelle}){
 return [!String(symptom??'').trim()&&'Beanstandung dokumentieren',!String(code??'').trim()&&'Fehlerspeicher und Umgebungsdaten erfassen',!String(quelle??'').trim()&&'Fahrzeugspezifische Prüfanleitung nachschlagen','Messwerte und Befund dokumentieren; keine Teilefreigabe ohne Prüfung'].filter(Boolean)
}
export function nachfrage(werte){
 if(!Array.isArray(werte)||werte.length<3||werte.some(v=>v==null||String(v).trim()===''||!Number.isSafeInteger(Number(v))||Number(v)<0))return null
 const a=werte.map(Number).slice(-3), mittel=a.reduce((s,v)=>s+v,0)/3
 return {mittel,minimum:Math.min(...a),maximum:Math.max(...a)}
}
export function kundenentwurf(art){
 return ({termin:'Guten Tag, bitte bestätigen Sie Ihren vereinbarten Werkstatttermin. Vielen Dank!',abholung:'Guten Tag, Ihr Fahrzeug ist zur Abholung bereit. Bitte stimmen Sie die Abholzeit mit uns ab.',freigabe:'Guten Tag, bei der Prüfung Ihres Fahrzeugs hat sich zusätzlicher Arbeitsbedarf ergeben. Wir besprechen die Details und Kosten vor Ausführung mit Ihnen.'})[art]??''
}
export function wissenssuche(rows,text){
 const t=String(text??'').trim().toLowerCase(); if(!t)return []
 return (rows||[]).filter(r=>[r.titel,r.inhalt,r.quelle].some(v=>String(v??'').toLowerCase().includes(t)))
}
export function analyse(u){
 if(!u||u.rate==null||u.zielrate==null||u.fehlend!==0)return 'Keine belastbare Bewertung: Daten oder Planwerte fehlen.'
 return u.rate>=u.zielrate?'Erfasste Stundenrate erreicht den kalkulatorischen Zielwert.':'Erfasste Stundenrate liegt unter dem Zielwert. Auslastung, Preise und Teilemargen prüfen.'
}
