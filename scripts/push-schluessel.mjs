// Schlüsselpaar für Push-Nachrichten erzeugen:  node scripts/push-schluessel.mjs https://adresse-der-app
// Der öffentliche Schlüssel kommt in .env.local. Der private wird nirgends angezeigt oder gespeichert, er liegt nur in der Zwischenablage
// (Mac), fertig zum Einfügen bei Supabase → Edge Functions → Secrets.
import { generateKeyPairSync, createECDH } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export function schluesselpaar() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const d = Buffer.from(privateKey.export({ format: 'jwk' }).d, 'base64url')
  const e = createECDH('prime256v1'); e.setPrivateKey(d)
  return { oeffentlich: e.getPublicKey().toString('base64url'), privat: d.toString('base64url') }
}
/** Zeile ersetzen oder anhängen, alles andere bleibt */
export function mitOeffentlichem(env, wert) {
  const zeile = `VITE_VAPID_PUBLIC_KEY=${wert}`
  return /^VITE_VAPID_PUBLIC_KEY=.*$/m.test(env) ? env.replace(/^VITE_VAPID_PUBLIC_KEY=.*$/m, zeile) : `${env.replace(/\n*$/, '\n')}${zeile}\n`
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const kontakt = process.argv[2]
  if (!/^(https:\/\/|mailto:)\S+$/.test(kontakt || '')) { console.error('Bitte die Adresse der App angeben, z. B. node scripts/push-schluessel.mjs https://meine-app.netlify.app'); process.exit(1) }
  const datei = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  const { oeffentlich, privat } = schluesselpaar()
  // Erst die Zwischenablage: Klappt sie nicht, bleibt der bisherige Schlüssel stehen
  try { execFileSync('pbcopy', { input: `VAPID_PUBLIC_KEY=${oeffentlich}\nVAPID_PRIVATE_KEY=${privat}\nVAPID_SUBJECT=${kontakt}\n` }) } catch { console.error('Zwischenablage nicht erreichbar, nichts geändert.'); process.exit(1) }
  fs.writeFileSync(datei, mitOeffentlichem(fs.existsSync(datei) ? fs.readFileSync(datei, 'utf8') : '', oeffentlich))
  console.log('Fertig. Drei Zeilen liegen in der Zwischenablage.\nJetzt bei Supabase → Edge Functions → Secrets ins Feld „Name“ klicken, cmd+V drücken und speichern.')
}
