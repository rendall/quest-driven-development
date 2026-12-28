// The build prepends a content version and the complete list of assets.
const prefix = 'questline:' + self.registration.scope
const name = prefix + version
const urls = files.map((file) => new URL(file, self.registration.scope).href)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(urls)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      }
      await self.clients.claim()
    })()
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const key = url.href === self.registration.scope ? urls[0] : url.href
  if (!urls.includes(key)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(name)
      const entry = await cache.match(key)
      if (entry) return entry
      const response = await fetch(request)
      if (response.ok) await cache.put(key, response.clone())
      return response
    })()
  )
})
self.addEventListener('message', (event) => {
  if (event.data !== 'ready') return
  event.waitUntil(
    (async () => {
      const cache = await caches.open(name)
      const entries = await Promise.all(urls.map((url) => cache.match(url)))
      event.ports[0].postMessage(entries.every(Boolean))
    })()
  )
})
