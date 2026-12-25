// Nur statische App-Dateien innerhalb des Installationspfads speichern.
const PREFIX = 'werkstatt-' + self.registration.scope + '-'
const CACHE = PREFIX + 'v4'
const STATIC = ['./', './index.html', './manifest.webmanifest', './icon-192.png']
const scope = new URL(self.registration.scope)
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(STATIC)))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || url.search || e.request.headers.has('authorization')) return
  const path = url.pathname.slice(scope.pathname.length)
  const asset = /^(assets|ocr\/v\d+)\/[a-zA-Z0-9_.-]+$/.test(path)
  const shell = ['', 'index.html'].includes(path) && e.request.mode === 'navigate'
  const staticFile = ['manifest.webmanifest', 'icon-192.png', 'icon-180.png', 'icon-512.png'].includes(path)
  if (!asset && !shell && !staticFile) return
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (!shell) { const hit = await cache.match(e.request); if (hit) return hit }
    try {
      const res = await fetch(e.request)
      if (res.ok && res.type === 'basic' && !res.redirected && !/no-store|private/i.test(res.headers.get('cache-control') || '')) {
        try { await cache.put(e.request, res.clone()) } catch { /* Speicher voll: Netzwerkantwort bleibt nutzbar */ }
      }
      return res
    } catch (err) {
      const hit = await cache.match(e.request) || (shell && await cache.match('./index.html'))
      if (hit) return hit
      throw err
    }
  })())
})

// Push-Nachricht anzeigen (kommt auch, wenn die App geschlossen ist)
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { titel: 'Werkstatt', text: e.data && e.data.text() } }
  e.waitUntil(self.registration.showNotification(d.titel || 'Werkstatt', {
    body: d.text || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.art || undefined, data: { link: d.link || '#/halle' },
  }))
})
// Antippen → App öffnen bzw. nach vorne holen und zur Stelle springen
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const link = e.notification.data?.link
  const ziel = new URL('./' + (typeof link === 'string' && /^#\/[a-zA-Z0-9_/?=&%.-]*$/.test(link) ? link : '#/halle'), self.registration.scope).href
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenster) => {
    for (const f of fenster) { if ('focus' in f && f.url.startsWith(self.registration.scope)) { f.navigate(ziel).catch(() => {}); return f.focus() } }
    return self.clients.openWindow(ziel)
  }))
})
