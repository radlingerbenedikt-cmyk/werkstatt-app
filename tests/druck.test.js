// Druckbild: Mit absichtlich langen Namen darf nichts über den Rand ragen, übereinander liegen oder als „?“ erscheinen.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { rechnungPdf } from '../src/lib/pdf.js'
import { pruefberichtPdf } from '../src/lib/pruefbericht-pdf.js'
import { PUNKTE } from '../src/lib/durchsicht.js'
import { reifenEtiketten } from '../src/lib/etikett.js'
import { speisekartePdf } from '../src/lib/speisekarte-pdf.js'
import { leihvertragPdf } from '../src/lib/dokument-pdf.js'
import { annahmePdf } from '../src/lib/annahme-pdf.js'
import * as M from '../src/lib/mahnung.js'
import { passend, san } from '../src/lib/pdftext.js'

// Jede gedruckte Zeile mitschreiben
const { PDFPage } = createRequire(import.meta.url)('pdf-lib')
const log = [], zeichne = PDFPage.prototype.drawText
PDFPage.prototype.drawText = function (t, o) {
  if (!o.rotate) log.push({ s: this, t, x: o.x, y: o.y, w: o.font.widthOfTextAtSize(t, o.size), h: o.size })
  return zeichne.call(this, t, o)
}
function maengel() {
  const f = []
  for (const s of new Set(log.map((l) => l.s))) {
    const l = log.filter((x) => x.s === s && x.t.trim()), { width, height } = s.getSize()
    l.forEach((a, i) => {
      if (a.x < 8 || a.x + a.w > width - 8 || a.y < 8 || a.y + a.h > height - 4) f.push(`Rand: ${a.t}`)
      if (a.t.includes('?')) f.push(`Zeichen: ${a.t}`)
      for (const b of l.slice(i + 1)) if (a.x + .5 < b.x + b.w && b.x + .5 < a.x + a.w && a.y + .5 < b.y + b.h * .7 && b.y + .5 < a.y + a.h * .7) f.push(`Übereinander: ${a.t} + ${b.t}`)
    })
  }
  return f
}

const F={name:'Kraftfahrzeugtechnik Mustermann & Söhne Meisterbetrieb GmbH & Co. KG',strasse:'Industriestraße am Bahnhof 128a',plz:'83022',ort:'Rosenheim-Aising',telefon:'08031 / 123 45 67-0',email:'werkstatt@kraftfahrzeugtechnik-mustermann.example',web:'www.kraftfahrzeugtechnik-mustermann.example',geschaeftsfuehrer:'Maximilian Mustermann, Johanna Mustermann-Huber',handelsregister:'Amtsgericht Traunstein HRA 123456',steuernummer:'156/123/12345',ust_id:'DE123456789',bank:'Sparkasse Rosenheim-Bad Aibling',iban:'DE12 3456 7890 1234 5678 90',bic:'BYLADEM1ROS',mahn_frist_tage:10,basiszinssatz:2.27,mahn_pauschale_b2b:true,mahn_gebuehr_2:5,mahn_gebuehr_3:10}
const K={firmenname:'Süddeutsche Bau- und Transportgesellschaft für Straßenwesen mbH & Co. KG',vorname:'Łukasz-Aleksander',nachname:'Yıldırım-Doğan',anzeigename:'Süddeutsche Bau- und Transportgesellschaft für Straßenwesen mbH & Co. KG',strasse:'An der alten Landstraße zum Wasserwerk 117 b, Hinterhaus',plz:'83022',ort:'Rosenheim-Oberwöhr am Inn',kundennr:'K-10234',mobil:'+49 170 12345678',ust_id:'DE987654321',typ:'gewerbe'}
const FZ={kennzeichen:'RO-MM 1234E',marke:'Mercedes-Benz',modell:'Sprinter 519 CDI Kastenwagen Hochdach extralang Allrad',fin:'WDB9066571S123456'}
const pos=Array.from({length:34},(_,i)=>({pos:i+1,bezeichnung:i%5===0?'Bremsscheiben und Bremsbeläge vorne beidseitig erneuern, Bremssättel gangbar machen, Führungsbolzen fetten, Probefahrt':'Motoröl 5W-30 Longlife III',menge:i%3?1.25:120,einheit:i%4?'Stk':'Stunden',preis:i%6?89.9:12345.67,rabatt:i%7?0:12.5,satz:19,netto:i%6?112.38:1481480.4,altteil:i===3?45:0}))
const d={F,K,FZ,typ:'rechnung',nr:'RE-2026-00812',datum:'2026-12-24',leistungsdatum:'2026-12-20',bis:'2026-12-23',km:234567,fest:true,festgeschrieben_am:'2026-12-24T10:00:00Z',pos,netto:1234567.89,brutto:1469135.79,gruppen:[{satz:19,basis:1234567.89,ust:234567.9}],zahlungsziel:'2027-01-07',fusstext:'Vielen Dank.'}
const v={rechnungsnr:'RE-2026-00812',rechnungsdatum:'2026-10-01',zahlungsziel:'2026-10-15',offen:12345.67,summe_brutto:13345.67,bezahlt:1000,verzug_seit:'2026-10-20',kunde_typ:'privat'}
const c=M.berechne(v,F,3,[{gebuehr:5,pauschale:0}],'2026-12-24')
const faelle = {
 rechnung:()=>rechnungPdf(d), kva:()=>rechnungPdf({...d,typ:'angebot',fest:false,pos:pos.slice(0,3)}),
 klein:()=>rechnungPdf({...d,pos:pos.slice(1,3),gruppen:[{satz:19,basis:100,ust:19}],netto:100,brutto:119,FZ:{kennzeichen:'RO-A 1'},K:{anrede:'Herr',vorname:'Max',nachname:'Huber',strasse:'Weg 1',plz:'1',ort:'Ort',kundennr:'K-1'}}),
 pruefbericht:()=>pruefberichtPdf({F,K,FZ,a:{auftragsnr:'AU-2026-00099',km_stand:234567},check:{geaendert_am:'2026-12-24T23:30:00Z',punkte:Object.fromEntries(Object.keys(PUNKTE).map((k,i)=>[k,{s:['ok','bald','jetzt'][i%3],notiz:i%2?'Stark verschlissen, beim nächsten Termin unbedingt gemeinsam mit den Scheiben erneuern':'',mm:PUNKTE[k].reifen?'2,5':undefined}]))}}),
 etikett:()=>reifenEtiketten({einlagerungsnr:'RE-2026-00123',lagerplatz:'Regal 12 / Fach 3',dimension:'205/55 R16 91H vorne, 225/50 R16 hinten',saison:'winter',mit_felge:true},{firma:F,kunde:K,fahrzeug:FZ}),
 speise:()=>speisekartePdf({firma:F,pakete:[{nr:1,name:'Ölwechsel mit Filter und Entsorgung sowie Fehlerspeicher auslesen und Serviceanzeige zurücksetzen',gruppe:'arbeit',aktiv:true},{nr:112,name:'Räderwechsel',gruppe:'arbeit',aktiv:true}],buehnen:[{id:'0f0e1d2c-0000-4000-8000-000000000001',nr:1,code:'B-1',name:'Hebebühne hinten links am Hof'}]}),
 mahnung:()=>M.mahnungPdf({m:{stufe:3,...c,erstellt_am:'2026-12-24'},v,K,F,text:M.mahnText(3,v,c,F),anrede:M.anredeBrief({nachname:'Doğan',anrede:'Herr'})}),
 leihe:()=>leihvertragPdf({F,v:{art:'miete',nummer:'LW-2026-001',status:'zurueck',kunde:K,leihwagen:{...FZ,versicherung:'Allgemeine Versicherung Vollkasko 500'},fahrer_name:'Łukasz Yıldırım',ausgabe_am:'2026-12-20T08:00:00Z',bis:'2026-12-24T08:00:00Z',tagessatz_brutto:39,km_frei_tag:100,mehrkm_brutto:.2,kaution:300,selbstbeteiligung:500,ausgabe_km:1000,rueckgabe_km:1900,rueckgabe_am:'2026-12-24T09:00:00Z',ausgabe_schaeden:'Kratzer '.repeat(30),bedingungen:'Bedingung lang genug für eine Zeile. '.repeat(40)}}),
 annahme:()=>annahmePdf({F,K,FZ,a:{auftragsnr:'AU-2026-00099',annahme_am:'2026-12-24T07:00:00Z',km_stand:234567,tank:4,warnleuchten:['Motorkontrollleuchte','ABS','Airbag','Reifendruck','Öldruck'],wertsachen:'Navigationsgerät, Sonnenbrille, Kindersitz, Werkzeugkoffer',schluessel_fach:'12',kundenwunsch:'Bremsen quietschen '.repeat(20),kostengrenze:500},fotos:[{art:'schaden',notiz:'Kratzer Tür hinten rechts'}]}),
}
for (const [name, erzeuge] of Object.entries(faelle)) test(`Druckbild: ${name}`, async () => {
  log.length = 0; await erzeuge()
  assert.ok(log.length > 5, 'Prüfer sieht nichts'); assert.deepEqual(maengel(), [])
})
test('Annahmeprotokoll kürzt nichts, was der Kunde unterschreibt', async () => {
  log.length = 0; await faelle.annahme(); const alles = log.map((l) => l.t).join(' ')
  for (const w of ['Öldruck', 'Werkzeugkoffer', '(K-10234)']) assert.ok(alles.includes(w), w)
})
test('Sehr lange Mahnung bekommt eine zweite Seite', async () => {
  log.length = 0; await M.mahnungPdf({ m: { stufe: 3, ...c, datum: '2026-12-24' }, v, K, F, text: 'Zeile\n'.repeat(60), anrede: 'Guten Tag,' })
  assert.equal(new Set(log.map((l) => l.s)).size, 2); assert.deepEqual(maengel(), [])
})
test('Namen mit fremden Buchstaben bleiben lesbar', () => {
  assert.equal(san('Łukasz Yıldırım-Doğan, Šimić, Nguyễn, Müßig'), 'Lukasz Yildirim-Dogan, Šimic, Nguyen, Müßig')
  const font = { widthOfTextAtSize: (t, s) => t.length * s }
  assert.deepEqual(passend('kurz', font, 10, 40), { t: 'kurz', size: 10 }); assert.equal(passend('sehr langer Text', font, 10, 70).t.endsWith('…'), true)
})
