// Übung: Lässt sich die Nachtsicherung öffnen und vollständig zurückspielen?
//   node scripts/sicherung-ueben.mjs [ordner oder .zip]     ohne Angabe: der Ordner „Downloads“
// Spielt in eine leere Wegwerf-Datenbank im Arbeitsspeicher ein. Es wird nichts entschlüsselt gespeichert und nichts bei Supabase verändert.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { auspacken, entschluessler, istVerschluesselt } from '../supabase/functions/datensicherung/kern.js'
import { ausSpeicher, fragen, wiederherstellungSql } from './wiederherstellen.mjs'
import { frischeDatenbank } from './pglite-db.mjs'

const TEIL = /^(inhalt|\d{4}|[0-9a-f]{64})(?: ?\(\d+\))?\.wbak$/   // „inhalt (1).wbak“: der Browser hat schon eine gleichnamige Datei gefunden
const name = (n) => path.basename(n).match(TEIL)?.[1]

/** Alle Dateien einer Sicherung: [{ name, zeit, lesen }] aus einem Ordner (samt Unterordnern und ZIPs) oder einem ZIP */
async function dateien(ort) {
  const ausZip = async (datei) => Object.values((await JSZip.loadAsync(fs.readFileSync(datei))).files).filter((f) => !f.dir && name(f.name))
    .map((f) => ({ name: name(f.name), zeit: fs.statSync(datei).mtimeMs, ort: datei + path.dirname(f.name), lesen: () => f.async('uint8array') }))
  if (!fs.statSync(ort).isDirectory()) return ausZip(ort)
  const alle = []
  for (const e of fs.readdirSync(ort, { withFileTypes: true })) {
    const voll = path.join(ort, e.name)
    if (e.isDirectory()) { for (const n of fs.readdirSync(voll, { recursive: true })) if (name(n)) alle.push({ name: name(n), zeit: fs.statSync(path.join(voll, n)).mtimeMs, ort: path.dirname(path.join(voll, n)), lesen: async () => new Uint8Array(fs.readFileSync(path.join(voll, n))) }) }
    else if (name(e.name)) alle.push({ name: name(e.name), zeit: fs.statSync(voll).mtimeMs, ort, lesen: async () => new Uint8Array(fs.readFileSync(voll)) })
    else if (/\.zip$/i.test(e.name) && fs.statSync(voll).size < 5e8) alle.push(...await ausZip(voll).catch(() => []))
  }
  return alle
}

/** Öffnen, prüfen, einspielen. Wirft mit verständlichem Grund, wenn etwas nicht stimmt. */
export async function ueben(ort, passwort) {
  const alle = (await dateien(ort)).sort((a, b) => b.zeit - a.zeit)
  const inhalt = alle.find((d) => d.name === 'inhalt')
  if (!inhalt) throw new Error(`In „${ort}“ liegt keine Datei inhalt.wbak. Bitte zuerst alle Dateien der Sicherung herunterladen.`)
  const roh = await inhalt.lesen()
  if (!istVerschluesselt(roh)) throw new Error('Diese Sicherung ist nicht verschlüsselt. Bitte SICHERUNG_PASSWORT bei Supabase eintragen.')
  let satz
  try { satz = JSON.parse(new TextDecoder().decode(await auspacken(roh, entschluessler(passwort)))).ordner } catch { throw new Error('Das Passwort passt nicht zu dieser Sicherung, oder die Datei ist beschädigt.') }
  // Dateien aus demselben Ordner zuerst, sonst könnte ein gleichnamiges Stück einer anderen Nacht gewinnen (die Prüfsumme fängt es ab)
  alle.sort((a, b) => (b.ort === inhalt.ort) - (a.ort === inhalt.ort))
  const speicher = {
    lesen: async (gesucht) => {
      const d = gesucht.endsWith('/inhalt.wbak') ? inhalt : alle.find((x) => x.name === name(gesucht))
      if (!d) throw new Error(`Die Datei ${path.basename(gesucht)} fehlt. Bitte alle Dateien der Sicherung herunterladen.`)
      return d.lesen()
    },
    liste: async () => [],
  }
  const quelle = await ausSpeicher(speicher, passwort, satz)
  const bericht = {}, warnungen = []
  let sql = ''
  for await (const s of wiederherstellungSql(quelle, bericht)) sql += s
  const db = await frischeDatenbank()
  try {
    await db.exec(sql, { onNotice: (n) => { if (n.severity === 'WARNING') warnungen.push(n.message) } })
    const zahl = {}
    for (const t of ['kunde', 'fahrzeug', 'auftrag', 'rechnung']) zahl[t] = Number((await db.query(`select count(*) n from ${t}`)).rows[0].n)
    return { manifest: quelle.manifest, zahl, warnungen, fotos: bericht.anlagen, belege: bericht.belege.length, fehlt: bericht.fehlt }
  } finally { await db.close() }
}

async function main([ort = path.join(os.homedir(), 'Downloads')]) {
  if (!fs.existsSync(ort)) throw new Error(`„${ort}“ gibt es nicht.`)
  console.log(`Suche die Sicherung in „${ort}“.\n\n>>> JETZT das Sicherungspasswort tippen und Enter drücken. Man sieht beim Tippen nichts. <<<`)
  const r = await ueben(ort, await fragen('Sicherungspasswort: ', true))
  console.log(`\nGESCHAFFT: Die Sicherung vom ${new Date(r.manifest.erstellt_am).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} Uhr lässt sich öffnen und vollständig zurückspielen.`)
  console.log(`  ${r.manifest.tabellen.length} Tabellen, ${r.manifest.datensaetze} Datensätze, darunter ${r.zahl.kunde} Kunden, ${r.zahl.fahrzeug} Fahrzeuge, ${r.zahl.auftrag} Aufträge, ${r.zahl.rechnung} Rechnungen`)
  if (r.fotos || r.fehlt.length) console.log(`  Fotos und Unterschriften: ${r.fotos} geprüft, ${r.fehlt.length} nicht heruntergeladen`)
  if (r.belege) console.log(`  ${r.belege} Belege sind verzeichnet. Sie stecken nur in der Kopie außer Haus und wurden hier nicht geprüft.`)
  r.warnungen.forEach((w) => console.log(`  ACHTUNG: ${w}`))
  console.log('Es wurde nichts entschlüsselt gespeichert. Die heruntergeladenen Dateien kannst du löschen.')
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(`\nFEHLER: ${e.message}`); process.exitCode = 1 })
