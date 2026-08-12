import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { probeAiHealth, probeBackendHealth } from '@/api/client'
import { Skeleton } from '@/components/Skeleton'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

function modelBasename(path: string | undefined | null): string {
  if (!path) return '—'
  const base = path.split(/[/\\]/).pop() ?? path
  return base.length > 28 ? `…${base.slice(-27)}` : base
}

type Props = {
  /** Affiche un pied de page compact (modèle / threads / Spring). */
  detailed?: boolean
  className?: string
}

export default function ServiceHealthPanel({ detailed = false, className = '' }: Props) {
  const [ai, setAi] = useState<AiHealthResponse | null>(null)
  const [backend, setBackend] = useState<BackendHealthResponse | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [backendError, setBackendError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    setAiError(null)
    setBackendError(null)

    const [aiResult, beResult] = await Promise.all([probeAiHealth(), probeBackendHealth()])

    if (aiResult) setAi(aiResult)
    else {
      setAi(null)
      setAiError('Service AI hors ligne — Chat, RAG et génération SLM en pause.')
    }

    if (beResult) setBackend(beResult)
    else {
      setBackend(null)
      setBackendError('API backend hors ligne — Incitations, Contexte et Benchmark en pause.')
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const stubMode = ai?.stub_mode === true
  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const ragBackend = (ai?.rag_backend || '').toLowerCase()
  const qdrantOk = ai?.qdrant_connected === true && ragBackend === 'qdrant'
  const lexiconLocal = Boolean(ai) && !qdrantOk
  const ragOk = qdrantOk || lexiconLocal
  const backendUp = backend?.status?.toLowerCase() === 'up'

  const ragLabel = qdrantOk
    ? 'qdrant'
    : lexiconLocal
      ? ai?.rag_backend || 'lexicon-local'
      : '—'
  const ragTone = qdrantOk ? 'is-ok' : lexiconLocal ? 'is-muted' : 'is-warn'

  return (
    <div className={`svc-health ${className}`.trim()}>
      <div className="dash-panel-head">
        <h2 className="dash-panel-title">Santé des services</h2>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? '…' : 'Actualiser'}
        </button>
      </div>

      {loading && !ai && !backend && !aiError && !backendError && (
        <div aria-hidden className="svc-health-skel">
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} width={`${92 - i * 8}%`} height="1.8rem" radius={10} />
          ))}
        </div>
      )}

      {(aiError || backendError) && (
        <div className="alert alert-soft" role="status">
          {[aiError, backendError].filter(Boolean).join(' · ')}
        </div>
      )}

      <ul className="dash-svc-list">
        <li>
          <div className="dash-svc-row">
            <span className={`dash-svc-dot ${backendUp ? 'is-ok' : 'is-warn'}`} />
            <span className="dash-svc-name">API Backend</span>
            <span className={`dash-svc-badge ${backendUp ? 'is-ok' : 'is-warn'}`}>
              {backendUp ? 'Opérationnel' : 'Attention'}
            </span>
          </div>
        </li>
        <li>
          <div className="dash-svc-row">
            <span className={`dash-svc-dot ${ggufOk ? 'is-ok' : 'is-warn'}`} />
            <span className="dash-svc-name">SLM / GGUF</span>
            <span className={`dash-svc-badge ${ggufOk ? 'is-ok' : 'is-warn'}`}>
              {ggufOk ? 'Chargé' : stubMode ? 'Stub' : 'Off'}
            </span>
          </div>
        </li>
        <li>
          <div className="dash-svc-row">
            <span className={`dash-svc-dot ${ragOk ? 'is-ok' : 'is-warn'}`} />
            <span className="dash-svc-name">RAG</span>
            <span className={`dash-svc-badge ${ragTone}`}>
              {ragLabel}
            </span>
          </div>
        </li>
        <li>
          <div className="dash-svc-row">
            <span className={`dash-svc-dot ${qdrantOk ? 'is-ok' : 'is-off'}`} />
            <span className="dash-svc-name">Qdrant</span>
            <span className={`dash-svc-badge ${qdrantOk ? 'is-ok' : 'is-off'}`}>
              {qdrantOk ? 'Connecté' : 'Non utilisé (lexique local)'}
            </span>
          </div>
        </li>
      </ul>

      {detailed && (ai || backend) && (
        <div className="svc-health-meta" role="status">
          <div className="svc-health-meta-row">
            <span className="svc-health-meta-label">Modèle</span>
            <span className="svc-health-meta-value" title={ai?.model_path || undefined}>
              {ggufOk ? modelBasename(ai?.model_path) : stubMode ? 'Stub (pas de GGUF)' : '—'}
            </span>
          </div>
          <div className="svc-health-meta-row">
            <span className="svc-health-meta-label">Threads</span>
            <span className="svc-health-meta-value">{ai?.n_threads ?? '—'}</span>
          </div>
          <div className="svc-health-meta-row">
            <span className="svc-health-meta-label">Spring</span>
            <span className={`svc-health-meta-value ${backendUp ? 'text-success' : 'text-warning'}`}>
              {backend?.status ?? '—'}
            </span>
          </div>
          {ai?.warmup_inference_ms != null && (
            <div className="svc-health-meta-row">
              <span className="svc-health-meta-label">Warm-up</span>
              <span className="svc-health-meta-value">{ai.warmup_inference_ms} ms</span>
            </div>
          )}
          <Link to="/mechanism?tab=guardrails" className="dash-panel-link svc-health-more">
            Détails →
          </Link>
        </div>
      )}
    </div>
  )
}
