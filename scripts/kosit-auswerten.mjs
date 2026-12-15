// Wertet die Prüfberichte des KoSIT-Validators aus (<name>-report.xml).
// Gibt Regelverstöße als GitHub-Annotations aus und endet mit Fehler, wenn eine Datei abgelehnt wurde.
// Aufruf: node scripts/kosit-auswerten.mjs <berichtsordner> <anzahl-erwarteter-dateien>
import fs from 'node:fs'
import path from 'node:path'

const [ordner = 'kosit-berichte', erwartet] = process.argv.slice(2)
const berichte = fs.readdirSync(ordner).filter((f) => f.endsWith('-report.xml')).sort()
let abgelehnt = 0
if (erwartet && berichte.length !== Number(erwartet)) {
  console.log(`::error::${berichte.length} Prüfberichte statt ${erwartet}`)
  abgelehnt++
}
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
for (const f of berichte) {
  const xml = fs.readFileSync(path.join(ordner, f), 'utf8')
  const ok = /<rep:accept\b/.test(xml) && !/<rep:reject\b/.test(xml)
  const meldungen = [...xml.matchAll(/<rep:message\b([^>]*)>([\s\S]*?)<\/rep:message>/g)]
    .map(([, attr, inhalt]) => ({ level: /level="([^"]+)"/.exec(attr)?.[1], code: /code="([^"]+)"/.exec(attr)?.[1], text: text(inhalt) }))
  const name = f.replace(/-report\.xml$/, '')
  console.log(`${ok ? 'AKZEPTIERT' : 'ABGELEHNT '}  ${name}`)
  for (const m of meldungen.filter((m) => m.level === 'error' || m.level === 'warning')) {
    const art = m.level === 'error' ? 'error' : 'warning'
    console.log(`::${art} title=XRechnung ${name}::${m.code || ''} ${m.text}`.slice(0, 1000))
  }
  if (!ok) abgelehnt++
}
if (abgelehnt) { console.log(`::error::${abgelehnt} XRechnung(en) abgelehnt`); process.exit(1) }
console.log(`Alle ${berichte.length} XRechnungen vom KoSIT-Validator akzeptiert.`)
