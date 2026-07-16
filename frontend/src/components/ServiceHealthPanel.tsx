import { useCallback, useEffect, useState } from 'react'
import { fetchAiHealth, fetchBackendHealth } from '@/api/client'
import { Skeleton } from '@/components/Skeleton'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

function truncatePath(path: string, max = 36): string {
  if (!path || path.length <= max) return path
  const base = path.split(/[/\\]/).pop() ?? path
  if (base.length >= max - 1) return `…${base.slice(-(max - 1))}`
  return `…/${base}`
}

type Props = {
  /** Affiche les détails AI + Spring sous la liste compacte. */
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

    const [aiResult, beResult] = await Promise.allSettled([
      fetchAiHealth(),
      fetchBackendHealth(),
    ])

    if (aiResult.status === 'fulfilled') setAi(aiResult.value)
    else {
      setAi(null)
      setAiError(
        aiResult.reason instanceof Error
          ? aiResult.reason.message
          : 'AI health inaccessible',
      )
    }

    if (beResult.status === 'fulfilled') setBackend(beResult.value)
    else {
      setBackend(null)
      setBackendError(
        beResult.reason instanceof Error
          ? beResult.reason.message
          : 'Backend health inaccessible',
      )
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const stubMode = ai?.stub_mode === true
  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const qdrantOk = ai?.qdrant_connected === true
  const backendUp = backend?.status?.toLowerCase() === 'up'

  return (
    <div className={className}>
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
        <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {[0, 1, 2, 3].map(i => (
            <Skeleton key={i} width={`${92 - i * 8}%`} height="1.8rem" radius={10} />
          ))}
        </div>
      )}

      {(aiError || backendError) && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '0.75rem' }}>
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
            <span className={`dash-svc-dot ${qdrantOk || ai?.rag_backend ? 'is-ok' : 'is-warn'}`} />
            <span className="dash-svc-name">RAG</span>
            <span className={`dash-svc-badge ${qdrantOk ? 'is-ok' : 'is-warn'}`}>
              {ai?.rag_backend || '—'}
            </span>
          </div>
        </li>
        <li>
          <div className="dash-svc-row">
            <span className={`dash-svc-dot ${qdrantOk ? 'is-ok' : 'is-warn'}`} />
            <span className="dash-svc-name">Qdrant</span>
            <span className={`dash-svc-badge ${qdrantOk ? 'is-ok' : 'is-warn'}`}>
              {qdrantOk ? 'Connecté' : 'Hors ligne'}
            </span>
          </div>
        </li>
      </ul>

      {ai && (
        <div
          className={`status-banner ${stubMode || !qdrantOk ? 'status-banner--warn' : 'status-banner--ok'}`}
          role="status"
          style={{ marginTop: '0.75rem' }}
        >
          <span className={`pill ${ggufOk ? 'pill-ok' : 'pill-warn'}`}>
            {ggufOk
              ? 'GGUF chargé — inférence réelle'
              : stubMode
                ? 'Mode stub — aucun GGUF'
                : 'Modèle non chargé'}
          </span>
          <span className={`pill ${qdrantOk ? 'pill-ok' : 'pill-muted'}`}>
            {qdrantOk ? 'Qdrant connecté' : 'Qdrant hors ligne'}
          </span>
        </div>
      )}

      {detailed && ai && (
        <div className="status-grid" style={{ marginTop: '1rem' }}>
          <div className="status-kv">
            <div className="metric-row">
              <span className="metric-label">Statut AI</span>
              <span className={`metric-value ${ai.status === 'ok' ? 'text-success' : 'text-warning'}`}>
                {ai.status}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Chemin modèle</span>
              <span className="metric-value metric-value--path" title={ai.model_path || undefined}>
                {ai.model_path ? truncatePath(ai.model_path) : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Threads</span>
              <span className="metric-value">{ai.n_threads}</span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Warm-up</span>
              <span className="metric-value">
                {ai.warmup_inference_ms != null ? `${ai.warmup_inference_ms} ms` : '—'}
              </span>
            </div>
          </div>
          {backend && (
            <div className="status-kv">
              <div className="metric-row">
                <span className="metric-label">Spring</span>
                <span className={`metric-value ${backendUp ? 'text-success' : 'text-warning'}`}>
                  {backend.status}
                </span>
              </div>
              {backend.components &&
                Object.entries(backend.components).map(([name, comp]) => (
                  <div key={name} className="metric-row">
                    <span className="metric-label">{name}</span>
                    <span
                      className={`metric-value ${
                        (comp.status ?? '').toLowerCase() === 'up'
                          ? 'text-success'
                          : 'text-warning'
                      }`}
                    >
                      {comp.status ?? '—'}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
