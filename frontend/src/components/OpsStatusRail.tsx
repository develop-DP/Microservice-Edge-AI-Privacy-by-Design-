import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { probeAiHealth, probeBackendHealth } from '@/api/client'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

type Pill = {
  id: string
  label: string
  tone: 'ok' | 'warn' | 'off' | 'muted'
  to?: string
  title?: string
}

/** Bandeau de santé compact (topbar) — esprit console RegTech / ops. */
export default function OpsStatusRail() {
  const [ai, setAi] = useState<AiHealthResponse | null>(null)
  const [backend, setBackend] = useState<BackendHealthResponse | null>(null)

  const refresh = useCallback(() => {
    // Quiet probes: no throw / no 502 console spam (Vite soft-proxy when :8000/:8080 down).
    void Promise.all([probeAiHealth(), probeBackendHealth()]).then(([a, b]) => {
      setAi(a)
      setBackend(b)
    })
  }, [])

  useEffect(() => {
    refresh()
    const id = window.setInterval(refresh, 30_000)
    return () => window.clearInterval(id)
  }, [refresh])

  const backendUp = backend?.status?.toLowerCase() === 'up'
  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const ragBackend = (ai?.rag_backend || '').toLowerCase()
  const qdrantOk = ai?.qdrant_connected === true && ragBackend === 'qdrant'
  const lexiconLocal = Boolean(ai) && !qdrantOk
  const stub = ai?.stub_mode === true

  const pills: Pill[] = [
    {
      id: 'be',
      label: 'API',
      tone: backendUp ? 'ok' : 'off',
      to: '/dashboard',
      title: backendUp ? 'API backend opérationnelle' : 'API backend hors ligne',
    },
    {
      id: 'ai',
      label: ggufOk ? 'GGUF' : stub ? 'Stub' : 'AI',
      tone: ggufOk ? 'ok' : stub ? 'warn' : 'off',
      to: '/chat',
      title: ggufOk
        ? 'Modèle GGUF chargé'
        : stub
          ? 'Mode stub — réponses simulées'
          : 'Service AI hors ligne',
    },
    {
      id: 'rag',
      label: qdrantOk ? 'Qdrant' : lexiconLocal ? 'Lexique local' : 'RAG',
      tone: qdrantOk ? 'ok' : lexiconLocal ? 'muted' : 'off',
      to: '/rag',
      title: qdrantOk
        ? 'RAG vectoriel Qdrant (rag_backend=qdrant)'
        : lexiconLocal
          ? `RAG lexique local (rag_backend=${ai?.rag_backend || 'lexicon-local'}) — pas de Qdrant`
          : 'Service AI hors ligne — mode RAG inconnu',
    },
    {
      id: 'pii',
      label: 'Zero-PII',
      tone: 'ok',
      to: '/mechanism?tab=guardrails',
      title: 'Politique Zero-PII active',
    },
  ]

  return (
    <div className="ops-rail" aria-label="État des services">
      {pills.map(p => {
        const cls = `ops-rail-pill ops-rail-pill--${p.tone}`
        if (p.to) {
          return (
            <Link key={p.id} to={p.to} className={cls} title={p.title}>
              <span className="ops-rail-dot" aria-hidden />
              {p.label}
            </Link>
          )
        }
        return (
          <span key={p.id} className={cls} title={p.title}>
            <span className="ops-rail-dot" aria-hidden />
            {p.label}
          </span>
        )
      })}
    </div>
  )
}
