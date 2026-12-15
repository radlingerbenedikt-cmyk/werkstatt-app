// Read-only review queue; no external actions or durable execution claims.
export function reviewQueue(items, reviewed=[]){
 const seen=new Set(), done=new Set(reviewed), result=[]
 for(const a of items){if(!a||typeof a.id!=='string'||seen.has(a.id))continue;seen.add(a.id);result.push({...a,reviewed:done.has(a.id),priority:Number.isInteger(a.prioritaet)&&a.prioritaet>0?a.prioritaet:3})}
 return result.sort((a,b)=>Number(a.reviewed)-Number(b.reviewed)||a.priority-b.priority||a.id.localeCompare(b.id))
}
export function reviewSummary(rows){return {total:rows.length,open:rows.filter(a=>!a.reviewed).length,urgent:rows.filter(a=>!a.reviewed&&a.priority===1).length}}
export function reviewKey(a){return JSON.stringify([a.id,a.titel,a.text,a.ziel,a.prioritaet])}
export function reviewReport(rows,stand,unknown=[]){return JSON.stringify({stand,scope:'Manueller Prüflauf, keine Ausführung',unknown,summary:reviewSummary(rows),rows},null,2)}
