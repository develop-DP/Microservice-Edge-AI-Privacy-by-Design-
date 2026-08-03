/** Register minimal shell SW (production / preview). No-op in Vitest. */
export function registerShellServiceWorker(): void {
  if (typeof window === 'undefined') return
  if (!('serviceWorker' in navigator)) return
  if (import.meta.env.MODE === 'test') return

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      /* SW optional — ignore registration failures in file:// / restricted hosts */
    })
  })
}
