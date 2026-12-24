import Planungsarchiv from "./Planungsarchiv"
import MasterCockpit from "./MasterCockpit"
import LifePro from "./LifePro"
import WorkshopIoT from "./WorkshopIoT"
import FleetPro from "./FleetPro"
import HRPro from "./HRPro"
import CRMPro from "./CRMPro"
import FinancePro from "./FinancePro"
import AssistenzPro from './AssistenzPro'
import { Link } from 'react-router-dom'
import { eur, num } from '../lib/format'
import { unternehmer } from '../lib/unternehmer'
import BusinessIntelligence from './BusinessIntelligence'
import BIQualitaet from './BIQualitaet'
import Produktivitaet from './Produktivitaet'
import Kundenwert from './Kundenwert'
import Leistungswert from './Leistungswert'
import Umsatzanalyse from './Umsatzanalyse'
import Jahresplanung from './Jahresplanung'
import Jahresprognose from './Jahresprognose'
import BreakEven from './BreakEven'
import Monatsbericht from './Monatsbericht'
import Unternehmensberater from './Unternehmensberater'
import Monatsvergleich from './Monatsvergleich'
import Liquiditaet from './Liquiditaet'
import Wochenliquiditaet from './Wochenliquiditaet'
import Kooperation from './Kooperation'
import Preisstrategie from './Preisstrategie'
import SmartPricing from './SmartPricing'
import Investition from './Investition'
import Finanzplanung from './Finanzplanung'
import Tagesrentabilitaet from './Tagesrentabilitaet'
export default function Unternehmer({firma,k}){
 const u=unternehmer(firma,k)
 return <section className="unternehmer-cockpit"><h2>Unternehmer-Cockpit</h2><p className="muted">Monatsplanung und Kennzahlen der ausgewählten Woche. <Link to="/einstellungen?b=planung">Planwerte einstellen</Link></p>
 <div className="leitstand-stats">{[['Arbeitszeit im Ø Monat',u.monat===null?'–':num(u.monat)+' h'],['Monatliche Kostendeckung',eur(u.kosten)],['Rohertragsziel inkl. Überschuss',eur(u.bedarf)],['Mindestrohertrag je Anwesenheitsstunde',eur(u.mindest)],['Zielrohertrag je Anwesenheitsstunde',eur(u.zielrate)],['Rohertrag der Woche',eur(u.roh)],['Rohertrag je erfasster Stunde',eur(u.rate)],['Monatsszenario bei gleicher Rate',eur(u.prognose)],['Theoretischer Arbeitsumsatz im Planpuffer',eur(u.potenzial)]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div>
 {u.fehlend>0&&<p className="hinweis">Einkaufspreise fehlen. Rohertrag kann zu hoch sein; Stundenrate und Prognose werden nicht angezeigt.</p>}
 <p className="muted">Fixkosten ohne separat angesetzten Unternehmerlohn. Monatsstunden = Wochenstunden × Arbeitswochen / 12. Rechnungsdatum und Zeiterfassung können auseinanderfallen. Das Monatsszenario unterstellt volle Erfassung aller Anwesenheitsstunden zur gleichen Rate; keine Gewinnprognose. Planpuffer ist keine buchbare Kapazität. Steuern und weitere nicht erfasste Kosten fehlen.</p><MasterCockpit u={u}/><div className="unternehmer-module">{[["Planungsarchiv", <Planungsarchiv/>],["Entrepreneur Life Pro", <LifePro/>],["Smart Workshop & IoT", <WorkshopIoT/>],["Fleet Management Pro", <FleetPro/>],["Human Resources Pro", <HRPro/>],["Smart Pricing Pro", <SmartPricing/>],["CRM Pro", <CRMPro/>],["Finance Pro", <FinancePro/>],["Assistenz Pro", <AssistenzPro u={u}/>],["BI-Datenqualität", <BIQualitaet/>],["Intelligenter Unternehmensberater", <Unternehmensberater firma={firma} u={u}/>],["Unternehmer-Monatsbericht", <Monatsbericht firma={firma} kosten={u.kosten}/>],["Break-even-Monitoring", <BreakEven firma={firma}/>],["Business Intelligence", <BusinessIntelligence firma={firma}/>],["Umsatz- und Gewinnanalyse", <Umsatzanalyse firma={firma}/>],["Produktivitätsanalyse", <Produktivitaet firma={firma}/>],["Kundenwertanalyse", <Kundenwert/>],["Leistungsrentabilität", <Leistungswert/>],["Tagesrentabilität", <Tagesrentabilitaet k={k} u={u}/>],["Monatlicher Soll-Ist-Vergleich", <Monatsvergleich firma={firma}/>],["Dynamische Jahresprognose", <Jahresprognose firma={firma}/>],["Jahresplanung", <Jahresplanung firma={firma}/>],["Liquiditätsplanung", <Liquiditaet/>],["13-Wochen-Liquiditätsplanung", <Wochenliquiditaet/>],["Kooperationsabrechnung", <Kooperation/>],["Preisstrategie und Auslastung", <Preisstrategie firma={firma} u={u}/>],["Investition und Amortisation", <Investition/>],["Steuerrücklagen und Tilgung", <Finanzplanung/>]].map(([titel,inhalt])=><details key={titel}><summary>{titel}</summary><div className="unternehmer-modul-inhalt">{inhalt}</div></details>)}</div></section>
}
