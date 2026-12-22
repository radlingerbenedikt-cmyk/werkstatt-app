/**
 * Kleiner Zugriff auf S3-Speicher (Backblaze B2, Hetzner, AWS …) mit Signatur Version 4. Ohne Fremdpaket, läuft in Deno und Node.
 * Der geheime Schlüssel verlässt den Rechner nie, er unterschreibt nur die Anfrage.
 */
import { createHash, createHmac } from 'node:crypto'

const sha = (d) => createHash('sha256').update(d).digest('hex')
const kodiert = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
const alsFrage = (o) => Object.entries(o).map(([k, v]) => [kodiert(k), kodiert(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x.join('=')).join('&')

/** Kopfzeilen samt Unterschrift für eine Anfrage */
export function signieren({ methode, host, pfad, frage = {}, kopf = {}, inhalt = '', region, id, geheim, zeit = new Date() }) {
  const am = zeit.toISOString().replace(/[-:]|\.\d+/g, '')
  const bereich = `${am.slice(0, 8)}/${region}/s3/aws4_request`
  const alle = { ...kopf, host, 'x-amz-content-sha256': sha(inhalt), 'x-amz-date': am }
  const namen = Object.keys(alle).sort()
  const anfrage = [methode, pfad, alsFrage(frage), ...namen.map((n) => `${n}:${alle[n]}`), '', namen.join(';'), alle['x-amz-content-sha256']].join('\n')
  const schluessel = [am.slice(0, 8), region, 's3', 'aws4_request'].reduce((k, t) => createHmac('sha256', k).update(t).digest(), 'AWS4' + geheim)
  const unterschrift = createHmac('sha256', schluessel).update(['AWS4-HMAC-SHA256', am, bereich, sha(anfrage)].join('\n')).digest('hex')
  delete alle.host   // setzt fetch selbst
  return { ...alle, authorization: `AWS4-HMAC-SHA256 Credential=${id}/${bereich},SignedHeaders=${namen.join(';')},Signature=${unterschrift}` }
}

const KLARTEXT = {
  AccessDenied: 'Zugriff verweigert. Schlüssel und Bucket-Name prüfen.', InvalidAccessKeyId: 'Schlüssel-ID unbekannt.',
  SignatureDoesNotMatch: 'Der geheime Schlüssel stimmt nicht.', NoSuchBucket: 'Den Bucket gibt es nicht.', NoSuchKey: 'Datei fehlt.',
}

/**
 * @param {{ adresse: string, bucket: string, id: string, geheim: string, region?: string | null, holen?: typeof fetch }} o
 *   adresse: z. B. https://s3.eu-central-003.backblazeb2.com (die Region steckt darin)
 */
export function s3({ adresse, bucket, id, geheim, region, holen = fetch }) {
  let basis
  try { basis = new URL(adresse) } catch { throw new Error('Die Adresse des Speichers ist ungültig.') }
  if (basis.protocol !== 'https:') throw new Error('Die Adresse des Speichers muss mit https:// beginnen.')
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error('Der Bucket-Name ist ungültig.')
  region ||= basis.hostname.match(/^s3\.([a-z0-9-]+)\./)?.[1] || basis.hostname.split('.')[0]
  const wurzel = `${basis.pathname.replace(/\/+$/, '')}/${bucket}`

  const anfrage = async (methode, name, { frage = {}, inhalt } = {}) => {
    const pfad = wurzel + (name && '/' + name.split('/').map(kodiert).join('/'))
    // Prüfsumme des Inhalts: Der Speicher lehnt ab, was unterwegs beschädigt wurde (und verlangt sie bei eingeschalteter Löschsperre)
    const kopf = inhalt ? { 'content-md5': createHash('md5').update(inhalt).digest('base64'), 'content-type': 'application/octet-stream' } : {}
    let r
    try {
      r = await holen(`${basis.origin}${pfad}${Object.keys(frage).length ? '?' + alsFrage(frage) : ''}`, {
        method: methode, body: inhalt, redirect: 'error', signal: AbortSignal.timeout(60000),
        headers: signieren({ methode, host: basis.host, pfad, frage, kopf, inhalt, region, id, geheim }),
      })
    } catch { throw new Error(`Speicher ${basis.hostname} nicht erreichbar.`) }
    if (r.ok) return r
    const code = (await r.text().catch(() => '')).match(/<Code>(\w+)<\/Code>/)?.[1]
    throw Object.assign(new Error(`Speicher ${basis.hostname}: ${KLARTEXT[code] || code || 'Fehler ' + r.status}`), { status: r.status })
  }

  return {
    ort: basis.host + wurzel,
    schreiben: async (name, bytes) => { await (await anfrage('PUT', name, { inhalt: bytes })).body?.cancel() },
    lesen: async (name, fassung) => new Uint8Array(await (await anfrage('GET', name, { frage: fassung ? { versionId: fassung } : {} })).arrayBuffer()),
    /** Alle Dateien mit diesem Anfang, auch überschriebene und versteckte Fassungen (neueste zuerst). Kann der Speicher das nicht: nur die aktuellen. */
    liste: async (anfang) => {
      const alle = []
      const feld = (x, n) => x.match(new RegExp(`<${n}>([^<]*)</${n}>`))?.[1]
      for (let art = { versions: '' }, weiter = {}; ;) {
        let xml
        try { xml = await (await anfrage('GET', '', { frage: { ...art, prefix: anfang, ...weiter } })).text() } catch (e) {
          if (!('versions' in art) || alle.length || e.status === 403) throw e
          art = { 'list-type': '2' }
          continue
        }
        for (const [, x] of xml.matchAll(/<(?:Version|Contents)>(.*?)<\/(?:Version|Contents)>/gs)) alle.push({ name: feld(x, 'Key'), fassung: feld(x, 'VersionId') || null, zeit: feld(x, 'LastModified') || '' })
        if (feld(xml, 'IsTruncated') !== 'true') return alle.sort((a, b) => b.zeit.localeCompare(a.zeit))
        weiter = 'versions' in art ? { 'key-marker': feld(xml, 'NextKeyMarker') || '', 'version-id-marker': feld(xml, 'NextVersionIdMarker') || '' } : { 'continuation-token': feld(xml, 'NextContinuationToken') || '' }
      }
    },
  }
}
