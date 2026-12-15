const n=v=>typeof v==='number'&&Number.isFinite(v)?v:null
export function empfehlungen(r,{satz=null,stunden=null}={}){
 if(!r)return []
 const out=[],add=(id,prioritaet,titel,massnahme,potenzial=null)=>out.push({id,prioritaet,titel,massnahme,potenzial})
 const roh=n(r.roh),saldo=n(r.saldo),ziel=n(r.abweichung),v=n(r.v),i=n(r.i),u=n(r.u),delta=n(r.umsatzDelta)
 if(roh===null)add('daten',1,'Ertragsdaten prüfen','Fehlende Einkaufspreise und Rechnungsdaten vervollständigen. Keine ertragsbezogene Preisentscheidung treffen.')
 if(roh!==null&&saldo!==null&&saldo<0)add('kosten',1,'Kostendeckung verfehlt','Fixkosten und Auftragsmix prüfen; zusätzlichen Rohertrag zur Kostendeckung einplanen.',-saldo)
 if(roh!==null&&ziel!==null&&ziel<0)add('ziel',2,'Rohertragsziel verfehlt','Auftragsmix, Auslastung und Teilemargen prüfen.',-ziel)
 if(v!==null&&i!==null&&i>0&&v>=0&&v/i<0.9)add('zeit',2,'Abrechnungsquote unter 90 %','Rechnungs- und Arbeitszeitraum abgleichen; nicht berechnete Leistungen prüfen.',n(satz)>0?(i-v)*satz:null)
 if(u!==null&&delta!==null&&u-delta>0&&delta/(u-delta)<=-0.1)add('umsatz',2,'Umsatz mindestens 10 % gesunken','Saison, Auftragsbestand und Kundenfrequenz mit dem Vormonat vergleichen.')
 if(roh!==null&&ziel!==null&&ziel<0&&n(stunden)>0)add('preis',3,'Preis- und Kapazitätsszenario prüfen',`Rechnerischer zusätzlicher Rohertrag je geplanter Anwesenheitsstunde: ${(-ziel/stunden).toFixed(2)} EUR. Keine automatische Preiserhöhung.`)
 return out.sort((a,b)=>a.prioritaet-b.prioritaet)
}
