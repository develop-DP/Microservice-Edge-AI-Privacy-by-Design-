/**
 * Bus d'erreurs global (hors React) — permet au client API de pousser
 * des notifications sans accéder au contexte React.
 * Le NotificationProvider s'abonne à ce bus au montage.
 */

export type ErrorEvent = {
  tone: 'info' | 'warn' | 'error'
  title: string
  detail?: string
}

type Listener = (event: ErrorEvent) => void

const listeners = new Set<Listener>()

/** Enregistre un listener. Retourne la fonction de désabonnement. */
export function onGlobalError(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Émet une erreur sur le bus — tous les listeners sont notifiés. */
export function emitGlobalError(event: ErrorEvent): void {
  listeners.forEach(fn => {
    try { fn(event) } catch { /* ignore */ }
  })
}
