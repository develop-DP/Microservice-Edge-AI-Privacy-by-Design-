/**
 * Polling santé AI/Backend partagé — un seul intervalle pour toute la console.
 * Évite les Violations Chrome « message handler took Xs » dues à N polls × re-renders.
 */
import { useSyncExternalStore } from 'react'
import { probeAiHealth, probeBackendHealth } from '@/api/client'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

type Listener = () => void

const POLL_MS = 25_000

let ai: AiHealthResponse | null = null
let backend: BackendHealthResponse | null = null
let fingerprint = ''
let ready = false
let listeners = new Set<Listener>()
let timer: number | null = null
let inFlight = false
let started = false

function fp(a: AiHealthResponse | null, b: BackendHealthResponse | null): string {
  return [
    a?.status ?? '',
    a?.stub_mode ? '1' : '0',
    a?.model_loaded ? '1' : '0',
    a?.model_loading ? '1' : '0',
    a?.generation_ready ? '1' : '0',
    a?.qdrant_connected ? '1' : '0',
    a?.rag_backend ?? '',
    a?.inference_busy ? '1' : '0',
    a?.busy_ms ?? '',
    a?.warmup_inference_ms ?? '',
    a?.load_error ?? '',
    b?.status ?? '',
    ready ? '1' : '0',
  ].join('|')
}

function emit() {
  listeners.forEach(l => l())
}

async function tick() {
  if (inFlight) return
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  inFlight = true
  try {
    const [a, b] = await Promise.all([probeAiHealth(), probeBackendHealth()])
    const wasReady = ready
    ready = true
    const next = fp(a, b)
    if (next !== fingerprint || !wasReady) {
      ai = a
      backend = b
      fingerprint = next
      emit()
    }
  } finally {
    inFlight = false
  }
}

function ensurePolling() {
  if (started) return
  started = true
  void tick()
  timer = window.setInterval(() => void tick(), POLL_MS)
  document.addEventListener('visibilitychange', onVisibility)
}

function onVisibility() {
  if (document.visibilityState === 'visible') void tick()
}

function maybeStop() {
  if (listeners.size > 0) return
  started = false
  if (timer != null) {
    window.clearInterval(timer)
    timer = null
  }
  document.removeEventListener('visibilitychange', onVisibility)
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  ensurePolling()
  return () => {
    listeners.delete(listener)
    maybeStop()
  }
}

function getAiSnapshot(): AiHealthResponse | null {
  return ai
}

function getBackendSnapshot(): BackendHealthResponse | null {
  return backend
}

/** Force un refresh immédiat (ex. bouton Actualiser dashboard). */
export function refreshHealthNow(): Promise<void> {
  ensurePolling()
  return tick()
}

function getReadySnapshot(): boolean {
  return ready
}

export function useAiHealth(): AiHealthResponse | null {
  return useSyncExternalStore(subscribe, getAiSnapshot, getAiSnapshot)
}

export function useBackendHealth(): BackendHealthResponse | null {
  return useSyncExternalStore(subscribe, getBackendSnapshot, getBackendSnapshot)
}

export function useHealthReady(): boolean {
  return useSyncExternalStore(subscribe, getReadySnapshot, getReadySnapshot)
}
