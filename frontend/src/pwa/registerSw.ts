/** Register minimal shell SW (production / preview). No-op in Vitest / Vite DEV. */
export function registerShellServiceWorker(): void {
  if (typeof window === 'undefined') return
  if (!('serviceWorker' in navigator)) return
  if (import.meta.env.MODE === 'test') return

  // Dev: never register. A leftover SW caches @vite/client and causes HMR WS 400
  // (stale token) plus Failed to fetch in sw.js during module reloads.
  if (import.meta.env.DEV) {
    void navigator.serviceWorker.getRegistrations().then(regs => {
      for (const reg of regs) void reg.unregister()
    })
    if ('caches' in window) {
      void caches.keys().then(keys => {
        for (const key of keys) void caches.delete(key)
      })
    }
    return
  }

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      /* SW optional — ignore registration failures in file:// / restricted hosts */
    })
  })
}
