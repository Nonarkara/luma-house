/**
 * designon — offline shell.
 *
 * Everything designon draws, measures and prices is computed in the browser.
 * Once the application code is on the device, no drawing, sun study or cost
 * estimate needs the network. The one thing the HTTP cache cannot do is open
 * the application at all when there is no connection, so this worker caches
 * the shell and serves it in that case.
 *
 * Policy
 *   navigation  network-first; the cached shell is the fallback when the
 *               network is gone. A visit that reaches the network always
 *               gets the current build, never a stale one.
 *   /assets/*   cache-first. Vite writes content-hashed filenames, so a
 *               cached file is by definition the file the page asked for.
 *   /brand/*    cache-first. Small, stable artwork the drawing sheet needs.
 *   anything    left alone — no respondWith, so the page keeps its own
 *               request events and the furniture models are never cached.
 *
 * The worker lives beside the application (./sw.js) and takes its scope from
 * its own location, so the root domain and the /luma-house/ mirror both
 * register it correctly without a second copy.
 */

// Vite fills these constants using the committed build's dependency graph.
const VERSION = 'dev'
const CORE_ASSETS = []
const BUILD_SHA = ''
const ENTRY = ''

/** The directory this worker lives in, also its deployment's cache namespace. */
const ROOT = new URL('./', self.location.href)
const PREFIX = `designon-shell-${ROOT.pathname}:`
const CACHE = PREFIX + VERSION

/** Paths, relative to ROOT, served through the worker. */
const CACHED_PATHS = ['assets/', 'brand/']

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (!ENTRY || !CORE_ASSETS.length) throw new Error('No built offline asset list.')
    const cache = await caches.open(CACHE)
    try {
      const shell = await fetch(ROOT.href, { cache: 'reload' })
      const html = await shell.clone().text()
      if (!shell.ok || !html.includes(`src="./${ENTRY}"`) ||
          (BUILD_SHA && !html.includes(`name="designon-build" content="${BUILD_SHA}"`))) {
        throw new Error('The deployed shell does not match this worker.')
      }
      // addAll writes the required responses together. The old worker remains
      // in control if any response is missing or the download is interrupted.
      await cache.addAll(CORE_ASSETS.map(path => new Request(new URL(path, ROOT), { cache: 'reload' })))
      await cache.put(ROOT.href, shell)
      await self.skipWaiting()
    } catch (error) {
      await caches.delete(CACHE)
      throw error
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(name => name.startsWith(PREFIX) && name !== CACHE)
    // Keep one previous generation for existing tabs and content-hashed URLs.
    await Promise.all(previous.slice(0, -1).map(name => caches.delete(name)))
    await caches.delete('designon-shell-v1')
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(navigation(request))
    return
  }

  if (!isCachedPath(url)) return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      // Looked up by URL, not by the incoming request. The build's files are
      // served with `Vary: Origin`, and a module script loaded with the
      // `crossorigin` attribute carries an Origin header that the worker's
      // own fetch did not — a request-keyed lookup misses every one of them
      // and the application then loads with no code at all.
      const cached = await cache.match(url.href, { ignoreVary: true })
      if (cached) return cached
      // An open tab may still need a lazy chunk from the preceding build.
      if (url.pathname.startsWith(new URL('assets/', ROOT).pathname)) {
        const previous = (await caches.keys()).filter(name => name.startsWith(PREFIX) && name !== CACHE)
        for (const name of previous.reverse()) {
          const asset = await (await caches.open(name)).match(url.href, { ignoreVary: true })
          if (asset) return asset
        }
      }
      const response = await fetch(request)
      if (response && response.ok) await cache.put(url.href, response.clone())
      return response
    })(),
  )
})

/**
 * Serve the current build when the network answers, the cached shell when it
 * does not. The cached shell is stored under ROOT rather than under the
 * request URL so that a query string — /?studio=1, a shared plan — still
 * finds it.
 */
async function navigation(request) {
  try {
    // Do not replace a complete cached build with the HTML of an update
    // whose assets have not yet finished downloading.
    return await fetch(request)
  } catch {
    const cache = await caches.open(CACHE)
    const shell = await cache.match(ROOT.href)
    if (!shell) return Response.error()
    // The marker names the source of the answer, so an offline start is
    // visible in the network panel and in the browser's own tests rather
    // than looking like an ordinary page load.
    const headers = new Headers(shell.headers)
    headers.set('X-Designon-Shell', 'offline')
    return new Response(await shell.blob(), {
      status: shell.status,
      statusText: shell.statusText,
      headers,
    })
  }
}

/** True when the path sits under one of the cached directories. */
function isCachedPath(url) {
  if (!url.pathname.startsWith(ROOT.pathname)) return false
  const relative = url.pathname.slice(ROOT.pathname.length)
  return CACHED_PATHS.some(prefix => relative.startsWith(prefix))
}
