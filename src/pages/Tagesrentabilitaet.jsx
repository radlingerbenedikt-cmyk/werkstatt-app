import { tagesrentabilitaet } from '../lib/tagesrentabilitaet'
import { datum, eur, isoDatum, num } from '../lib/format'
export default function Tagesrentabilitaet({k,u}) {
 const heute=isoDatum(), liste=k.liste.map(d=>tagesrentabilitaet(d,u.zielrate,heute))
 return <section><h2>Tagesrentabilität</h2><p className="muted">Tagesziel nach geplanter Anwesenheit und kalkulatorischem Zielrohertrag je Stunde. Rechnungsdatum und Arbeitstag können auseinanderfallen. Nur abgeschlossene Zeitbuchungen; keine Echtzeitmessung. Datenstand der Wochenkapazität.</p>
 {liste.map(d=><div className="halle-karte" key={d.tag}><h3>{datum(d.tag)} {d.zukunft?'· Planung':d.laufend?'· Laufender Tag':''}</h3><p>Rohertragsziel: {eur(d.ziel)}</p>{!d.zukunft&&<><p>Nettoumsatz: {eur(d.umsatz)} · Rohertrag: {eur(d.roh)}</p><p>Abweichung: {eur(d.abweichung)} · Zielerreichung: {d.quote===null?'–':num(d.quote)+' %'}</p><p>Erfasste Stunden: {d.ist===null?'–':num(d.ist/60)} · Rohertrag je erfasster Stunde: {eur(d.stundenrate)}</p>{d.fehlend!==0&&<p className="hinweis">Einkaufspreise fehlen oder Kostenstatus unbekannt. Vergleich nicht verfügbar.</p>}</>}</div>)}
 </section>
}
