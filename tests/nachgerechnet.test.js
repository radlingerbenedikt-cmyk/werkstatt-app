// Planungsrechner gegen von Hand nachgerechnete Beispiele (nicht aus dem Programm übernommen).
import test from 'node:test'
import assert from 'node:assert/strict'
import { aufrunden } from '../src/lib/aufrunden.js'
import { campaign, servicePlan } from '../src/lib/crmpro.js'
import { capacityScenario } from '../src/lib/performancepro.js'
import { aktionKalkulation } from '../src/lib/aktion-kalkulation.js'
const F=await import('../src/lib/financepro.js'),L=await import('../src/lib/lifepro.js'),{finanzplanung}=await import('../src/lib/finanzplanung.js'),{smartpricing}=await import('../src/lib/smartpricing.js'),{supplierQuote}=await import('../src/lib/supplierpro.js'),{jahresplanung}=await import('../src/lib/jahresplanung.js'),{preisstrategie}=await import('../src/lib/preisstrategie.js'),{investition}=await import('../src/lib/investition.js'),{staffPlan}=await import('../src/lib/hrpro.js'),{fleetCost,fleetService}=await import('../src/lib/fleetpro.js'),{oelpreis}=await import('../src/lib/oelpreis.js')

const gleich = (ist, soll) => { for (const [k, v] of Object.entries(soll)) assert.ok(Math.abs(ist[k] - v) < 0.0051, `${k}: ${ist[k]} statt ${v}`) }
const faelle = [
  ['fin', () => F.financing({price:50000,deposit:0,interest:3.5,months:60,lease:700,leaseStart:5000,residual:20000,leaseEnd:500}), { payment: 909.59, interest: 4575.23, buy: 34575.23, lease: 47500, difference: 12924.77 }],
  ['cost', () => F.costPlan({rent:2000,energy:500,insurance:300,software:100,other:100,saving:10,wage:4000,profit:1000,hours:40,weeks:45,util:80,parts:20,rate:90}), { fixed: 3000, saving: 3600, sold: 120, required: 46.67, available: 10200, maxWage: 9200, surplus: 6200 }],
  ['wealth', () => F.wealth({capital:10000,monthly:0,return:4,inflation:2,years:10}), { nominal: 14802.44, real: 12143.16, contributions: 10000 }],
  ['smart', () => smartpricing({ek:40,aufschlag:50,minuten:90,satz:100,variabel:40,ziel:80,rabatt:10,ust:19,saison:100,auslastung:75,kapazitaet:20}), { kosten: 100, liste: 210, netto: 189, brutto: 224.91, db: 89, mindest: 200, maxRabatt: 14.28, menge: 15, gesamtDB: 1335 }],
  ['supp', () => supplierQuote({qty:10,price:20,discount:10,shipping:15,skonto:2,bonus:1,days:2,returns:10,returnCost:5}), { goods: 180, invoice: 195, cash: 191.4, expectedBonus: 1.8, risk: 5, effective: 194.6, unit: 19.46 }],
  ['jahr', () => jahresplanung({arbeitszeit_mo:8,arbeitszeit_di:8,arbeitszeit_mi:8,arbeitszeit_do:8,arbeitszeit_fr:8,arbeitszeit_sa:0,arbeitszeit_so:0,plan_arbeitswochen_jahr:46,plan_fixkosten_monat:3000,plan_unternehmer_stunde:30,plan_ueberschuss_monat:1000},{ausfall:1,produktivitaet:75,rate:90,tilgung:6000,invest:4000}), { anwesenheit: 1800, produktiv: 1350, roh: 121500, kosten: 90000, ergebnis: 31500, zielabweichung: 19500, rest: 21500, mindest: 66.67, zielrate: 75.56 }],
  ['preis', () => preisstrategie({stunden:160,auslastung:75,fix:3000,lohn:25,ziel:1000,teile:800,satz:80,rabatt:10,ust:19}), { verkauft: 120, kosten: 7000, mindest: 57.41, zielsatz: 66.67, brutto: 79.33, ergebnis: 2440, abweichung: 1440, bedarf: 100, bedarfQuote: 62.5 }],
  ['inv', () => investition({anschaffung:9000,einrichtung:1000,umsatz:900,variabel:200,fix:100,laufzeit:24,restwert:2000}), { monat: 600, amortisation: 16.67, rueckfluss: 16400, saldo: 6400, rendite: 64, mindestumsatz: 633.33 }],
  ['hr', () => staffPlan({salary:3000,employer:21,extras:440,weekly:40,weeks:52,absence:8,util:75,rate:90,demand:2000}), { cost: 44000, attendance: 1760, productive: 1320, costHour: 33.33, contribution: 74800, required: 2 }],
  ['fleet', () => fleetCost({count:2,years:3,km:20000,price:30000,residual:12000,annual:1500,lease:400,upfront:2000,end:500}), { buy: 45000, rent: 42800, difference: -2200, buyKm: 0.38, rentKm: 0.36, buyMonth: 1250 }],
  ['serv', () => fleetService(5,60,2,100,1.5,60), { revenue: 3600, cost: 1900, contribution: 1700, minimumFee: 31.67 }],
  ['oel', () => oelpreis({grundpreis:89,inklLiter:5,liter:6,aufpreis:12,qualitaet:5,ekLiter:4,filter:8,sonst:2,minimum:40,ust:19}), { brutto: 106, netto: 89.08, material: 34, db: 55.08, mindestpreis: 88.06 }],
  ['immo', () => L.propertyPlan({price:200000,fees:20000,renovation:30000,rent:1000,vacancy:5,cost:2400,debtService:7000}), { invested: 250000, annualRent: 11400, net: 9000, yield: 3.6, cash: 2000 }],
  ['zeit', () => L.timePlan({hours:40,weeks:45,util:75,margin:80,fixed:36000,target:54000}), { contribution: 108000, available: 72000, requiredHours: 33.33 }],
  ['exit', () => L.exitPlan({capital:50000,sale:200000,debt:30000,fees:10000,tax:30000,expenses:3000,passive:1000}), { proceeds: 130000, capital: 180000, months: 90 }],
  ['leben', () => L.lifePlan({capital:0,income:2000,expenses:1500,passive:500,return:0,withdrawal:4,years:30}), { gap: 1000, target: 300000, saving: 1000, first: 300, balance: 360000 }],
]
for (const [name, rechne, soll] of faelle) test(`Nachgerechnet: ${name}`, () => gleich(rechne(), soll))

test('Nachgerechnet: Kredit 1.200 € zu 12 % mit 400 € Rate', () => { // Zinsen 12,00 + 8,12 + 4,20 + 0,24
  const p = finanzplanung({konto:30000,reserve:5000,ust:4000,vorsteuer:1500,gewinn:60000,steuersatz:30,vorauszahlung:10000,schuld:1200,zins:12,rate:400,sondertilgung:0,monatsueberschuss:1000})
  gleich(p, { ust: 2500, ertrag: 8000, ruecklagen: 15500, frei: 14500, monatlich: 600 }); gleich(p.basis, { monate: 4, zinsen: 24.56 })
})

test('Geht es genau auf, wird nicht noch eins dazugezählt', () => {
  assert.equal(campaign({ contacts: 100, orders: 10, margin: 24.47, cost: 94.5, reward: 8.72 }).breakEven, 6)
  assert.equal(servicePlan({ minutes: 0, rate: 0, material: 21.98, price: 120.24, discount: 25, count: 1, fee: 750.2 }).breakEven, 11)
  assert.equal(staffPlan({ salary: 1, employer: 0, extras: 0, weekly: 27, weeks: 15, absence: 0, util: 22, rate: 1, demand: 2583.9 }).required, 29)
  assert.equal(capacityScenario({ lifts: 1, staff: 1, hours: 4.4, days: 26, util: 75, load: 2402.4, recorded: 0 }).required, 28)
  assert.equal(aktionKalkulation({ minuten: 480, raster: 30, plaetze: 1, anzahl: 1, preis: 73.88, material: 0, arbeit: 30, ust: 0, fixkosten: 2881.32 }).breakEven, 39)
  assert.deepEqual([6, 6.0001, 0, 0.2, 1234567.5].map(aufrunden), [6, 7, 0, 1, 1234568])
})
