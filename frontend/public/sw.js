/**
 * LoyaltySwitch Edge-AI — Shell Service Worker (minimal, cache-first pour assets statiques).
 * Stratégie : Network-first pour /api, /v1, /health, /rag (données dynamiques).
 *             Cache-first pour les assets compilés (JS/CSS/fonts).
 * Pas de précaching Workbox pour rester léger et sans dépendance de build.
 */

const CACHE_NAME = 'edgeia-shell-v1'

/** Routes dynamiques — toujours réseau, jamais de fallback stale. */
const DYNAMIC_PREFIXES = ['/api', '/v1', '/health', '/rag', '/actuator', '/propensity']

function isDynamic(url) {
  const path = new URL(url).pathname
  return DYNAMIC_PREFIXES.some(p => path.startsWith(p))
}

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME)
          .map(k => caches.delete(k)),
      ),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  if (isDynamic(request.url)) return // laisse passer sans interception

  event.respondWith(
    caches.match(request).then(cached => {
      const fetchPromise = fetch(request).then(response => {
        if (response.ok) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone))
        }
        return response
      })
      return cached ?? fetchPromise
    }),
  )
})
