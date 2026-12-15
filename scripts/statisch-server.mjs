// Minimaler statischer Server für Browsertests: liefert einen Build-Ordner aus und
// wendet die "/*"-Header aus dessen _headers an (wie Netlify). Nur für Tests.
// Aufruf: node scripts/statisch-server.mjs <ordner> <port>
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { headersLesen } from './sicherheitsheader.mjs'

const [ordner = 'dist-demo', port = '4179'] = process.argv.slice(2)
const wurzel = path.resolve(ordner)
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.data': 'application/octet-stream', '.map': 'application/json' }
const headerDatei = path.join(wurzel, '_headers')
const kopf = fs.existsSync(headerDatei) ? headersLesen(fs.readFileSync(headerDatei, 'utf8')) : {}

http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let datei = path.join(wurzel, rel)
  if (!datei.startsWith(wurzel)) { res.writeHead(403).end(); return }
  if (!fs.existsSync(datei) || fs.statSync(datei).isDirectory()) datei = path.join(wurzel, 'index.html')
  res.writeHead(200, { ...kopf, 'Content-Type': TYPEN[path.extname(datei)] || 'application/octet-stream' })
  fs.createReadStream(datei).pipe(res)
}).listen(Number(port), () => console.log(`Testserver ${wurzel} auf http://localhost:${port} (${Object.keys(kopf).length} Header)`))
