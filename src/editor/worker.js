// The build prepends a content version and the complete list of assets.
const prefix = 'questline:' + self.registration.scope
const name = prefix + version
const urls = files.map((file) => new URL(file, self.registration.scope).href)
const [pageUrl, ...assets] = urls
const entryFiles = files.filter((file) => /\.(js|css)$/.test(file))

async function loadPage(request, cache) {
  // Offline browsers may satisfy even a no-store fetch from an older HTTP cache.
  if (self.navigator.onLine === false) {
    const saved = await cache.match(pageUrl)
    if (saved) return saved
  }
  let response
  try {
    // Hosting services can change the HTML without changing our build or its ETag.
    response = await fetch(request, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
    if (response.status === 200 && response.headers.get('content-type')?.startsWith('text/html')) {
      const html = await response.clone().text()
      // A newer build must install its own assets before it replaces our offline page.
      if (entryFiles.every((file) => html.includes(file))) {
        await cache.put(pageUrl, response.clone()).catch(() => {
          // A full cache shouldn't prevent an online visit.
        })
      }
      return response
    }
  } catch {
    // Offline, interrupted or too slow. Keep the last working page.
  }
  return (await cache.match(pageUrl)) ?? response ?? Response.error()
}

self.addEventListener('install', (event) => {
  const page = new Request(pageUrl, { cache: 'no-store' })
  event.waitUntil(caches.open(name).then((cache) => cache.addAll([page, ...assets])))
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
  const key = url.href === self.registration.scope ? pageUrl : url.href
  if (!urls.includes(key)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(name)
      if (key === pageUrl && request.mode === 'navigate') return loadPage(request, cache)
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
