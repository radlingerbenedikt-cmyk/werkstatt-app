const zahl = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)
const rund = v => Math.round(v*100)/100
export function tagesrentabilitaet(tag, zielrate, heute) {
 const z=tag?.zahlen||{}, roh=zahl(z.rohertrag), fehlend=zahl(z.ohne_ek), soll=zahl(tag?.soll), ist=zahl(z.ist_minuten), rate=zahl(zielrate)
 const ziel=soll!==null&&soll>=0&&rate!==null&&rate>=0?rund(soll/60*rate):null
 const gueltig=roh!==null&&fehlend===0
 const zukunft=tag.tag>heute, laufend=tag.tag===heute
 return {tag:tag.tag,roh,umsatz:zahl(z.umsatz),ist,ziel,fehlend,zukunft,laufend,
  abweichung:gueltig&&ziel!==null&&!zukunft?rund(roh-ziel):null,
  stundenrate:gueltig&&ist>0&&!zukunft?rund(roh/(ist/60)):null,
  quote:gueltig&&ziel>0&&!zukunft?rund(roh/ziel*100):null}
}
