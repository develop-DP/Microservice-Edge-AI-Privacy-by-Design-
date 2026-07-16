import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAiHealth, fetchBackendHealth } from '@/api/client'
import { Skeleton } from '@/components/Skeleton'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

function truncatePath(path: string, max = 36): string {
  if (!path || path.length <= max) return path
  const base = path.split(/[/\\]/).pop() ?? path
  if (base.length >= max - 1) return `…${base.slice(-(max - 1))}`
  return `…/${base}`
}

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
  const qdrantOk = ai?.qdrant_connected === true
  const backendUp = backend?.status?.toLowerCase() === 'up'

  return (
    <div className="page status-page page-enter page-console">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Statut système</h1>
        <p className="page-subtitle">
          Preuve GGUF, RAG et disponibilité backend pour la soutenance
        </p>
        <p className="page-endpoint" title="/health · /actuator/health">
          <Link to="/dashboard" className="chat-link">Tableau de bord</Link>
          {' · '}
          <Link to="/benchmark" className="chat-link">Benchmark</Link>
          {' · '}
          Endpoints&nbsp;<code>/health</code> · <code>/actuator/health</code>
        </p>
      </div>

      <section className="panel dash-panel" style={{ marginBottom: '1rem' }}>
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Services</h2>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? '…' : 'Actualiser'}
          </button>
        </div>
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
      </section>

      {ai && (
        <div
          className={`status-banner ${stubMode || !qdrantOk ? 'status-banner--warn' : 'status-banner--ok'}`}
          role="status"
        >
          <span className={`pill ${ggufOk ? 'pill-ok' : 'pill-warn'}`}>
            {ggufOk
              ? 'GGUF chargé — inférence réelle'
              : stubMode
                ? 'Mode stub — aucun GGUF chargé'
                : 'Modèle non chargé'}
          </span>
          <span className={`pill ${qdrantOk ? 'pill-ok' : 'pill-muted'}`}>
            {qdrantOk ? 'Qdrant connecté' : 'Qdrant hors ligne'}
          </span>
          <span className="pill pill-muted">
            RAG&nbsp;{ai.rag_backend || '—'}
          </span>
        </div>
      )}

      <div className="status-grid">
        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">AI Service</h2>
            <span className="dash-panel-meta">:8000</span>
          </div>
          {aiError && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {aiError}
            </div>
          )}
          {loading && !ai && !aiError && (
            <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {[0, 1, 2, 3, 4].map(i => (
                <Skeleton key={i} width={`${92 - i * 8}%`} height="0.95rem" />
              ))}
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
                <span
                  className="metric-value metric-value--path"
                  title={ai.model_path || undefined}
                >
                  {ai.model_path ? truncatePath(ai.model_path) : '—'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Qdrant</span>
                <span className={`metric-value ${qdrantOk ? 'text-success' : 'text-warning'}`}>
                  {qdrantOk ? 'connecté' : 'non connecté'}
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

        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Backend Spring</h2>
            <span className="dash-panel-meta">:8080</span>
          </div>
          {backendError && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {backendError}
            </div>
          )}
          {loading && !backend && !backendError && (
            <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {[0, 1, 2, 3].map(i => (
                <Skeleton key={i} width={`${90 - i * 10}%`} height="0.95rem" />
              ))}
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

      {ai && (
        <section className="panel dash-panel status-admin-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Paramètres système</h2>
            <span className="dash-panel-meta">Lecture seule</span>
          </div>
          <p className="panel-subtitle">
            Configuration via <code>.env</code> / Compose (<code>AI_BUILD_TARGET</code>,{' '}
            <code>QDRANT_ENABLED</code>, <code>MODEL_N_THREADS</code>)
          </p>
          <div className="status-kv">
            <div className="metric-row">
              <span className="metric-label">RAG</span>
              <span className="metric-value">{ai.rag_backend}</span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Threads</span>
              <span className="metric-value">{ai.n_threads}</span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Modèle</span>
              <span className="metric-value metric-value--path" title={ai.model_path}>
                {truncatePath(ai.model_path || '—')}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-label">Console</span>
              <span className="metric-value">
                Règles · Guardrails · Audit · Contexte culturel
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
