import { useCallback, useEffect, useState } from 'react'
import { fetchAiHealth, fetchBackendHealth } from '@/api/client'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

export default function StatusPage() {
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

    if (aiResult.status === 'fulfilled') {
      setAi(aiResult.value)
    } else {
      setAi(null)
      setAiError(
        aiResult.reason instanceof Error
          ? aiResult.reason.message
          : 'AI health inaccessible',
      )
    }

    if (beResult.status === 'fulfilled') {
      setBackend(beResult.value)
    } else {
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
  const backendUp = backend?.status?.toLowerCase() === 'up'

  return (
    <div className="page status-page page-enter">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Statut système</h1>
        <p className="page-subtitle">
          Santé AI (<code>/health</code>) et backend (<code>/actuator/health</code>)
        </p>
      </div>

      {ai && (
        <div
          className={`status-banner ${stubMode ? 'status-banner--warn' : 'status-banner--ok'}`}
          role="status"
        >
          <span className={`pill ${stubMode ? 'pill-warn' : 'pill-ok'}`}>
            {stubMode
              ? 'Mode stub — aucun GGUF chargé'
              : ggufOk
                ? 'GGUF chargé — inférence réelle'
                : 'AI joignable'}
          </span>
          <span className="pill pill-muted">
            RAG&nbsp;{ai.rag_backend || '—'}
          </span>
          <div className="status-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner" aria-hidden />
                  Actualisation…
                </>
              ) : (
                'Actualiser'
              )}
            </button>
          </div>
        </div>
      )}

      {!ai && (
        <div className="status-banner status-banner--solo">
          <div className="status-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner" aria-hidden />
                  Chargement…
                </>
              ) : (
                'Actualiser'
              )}
            </button>
          </div>
        </div>
      )}

      <div className="status-grid">
        <section className="panel">
          <h2>AI Service</h2>
          {aiError && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {aiError}
            </div>
          )}
          {loading && !ai && !aiError && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Interrogation de /health…</p>
            </div>
          )}
          {ai && (
            <div className="status-kv">
              <div className="metric-row">
                <span className="metric-label">Statut</span>
                <span className={`metric-value ${ai.status === 'ok' ? 'text-success' : 'text-warning'}`}>
                  {ai.status}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Modèle chargé</span>
                <span className={`metric-value ${ai.model_loaded ? 'text-success' : 'text-warning'}`}>
                  {ai.model_loaded ? 'oui' : 'non'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Mode stub</span>
                <span className={`metric-value ${ai.stub_mode ? 'text-warning' : 'text-success'}`}>
                  {ai.stub_mode ? 'oui' : 'non'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Chemin modèle</span>
                <span className="metric-value metric-value--path">
                  {ai.model_path || '—'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Qdrant</span>
                <span className="metric-value">
                  {ai.qdrant_connected ? 'connecté' : 'non connecté'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Backend RAG</span>
                <span className="metric-value">{ai.rag_backend || '—'}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Threads CPU</span>
                <span className="metric-value">{ai.n_threads}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Warm-up</span>
                <span className="metric-value">
                  {ai.warmup_inference_ms != null ? `${ai.warmup_inference_ms} ms` : '—'}
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>Backend Spring</h2>
          {backendError && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {backendError}
            </div>
          )}
          {loading && !backend && !backendError && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Interrogation de /actuator/health…</p>
            </div>
          )}
          {backend && (
            <div className="status-kv">
              <div className="metric-row">
                <span className="metric-label">Statut</span>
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
        </section>
      </div>
    </div>
  )
}
