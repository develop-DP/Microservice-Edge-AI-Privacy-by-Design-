/**
 * Page Système — état des services + erreurs récentes.
 * Route : /system (groupe Gouvernance dans le sidebar).
 */
import { useCallback, useEffect, useState } from 'react'
import { probeAiHealth, probeBackendHealth } from '@/api/client'
import { useNotifications } from '@/components/NotificationStore'
import { IconServer, IconShield, IconZap, IconBook, IconClock } from '@/components/icons'
import type { AiHealthResponse, BackendHealthResponse } from '@/types/api'

type ServiceStatus = 'ok' | 'warn' | 'off' | 'loading'

type ServiceRow = {
  id: string
  label: string
  icon: React.ReactNode
  status: ServiceStatus
  detail: string
  port?: string
}

function truncatePath(p: string): string {
  if (!p) return '—'
  if (p.length <= 40) return p
  return '…' + p.slice(-38)
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.max(0, Math.round(diff / 60_000))
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  return `il y a ${Math.round(m / 60)} h`
}

export default function SystemPage() {
  const [ai,      setAi]      = useState<AiHealthResponse | null>(null)
  const [backend, setBackend] = useState<BackendHealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const { notifications } = useNotifications()

  const refresh = useCallback(async () => {
    setLoading(true)
    const [a, b] = await Promise.allSettled([probeAiHealth(), probeBackendHealth()])
    setAi(a.status === 'fulfilled' ? a.value : null)
    setBackend(b.status === 'fulfilled' ? b.value : null)
    setLoading(false)
    setLastRefresh(new Date())
  }, [])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(refresh, 30_000)
    return () => window.clearInterval(id)
  }, [refresh])

  const backendUp = backend?.status?.toLowerCase() === 'up'
  const ggufOk    = ai != null && !ai.stub_mode && ai.model_loaded
  const qdrantOk  = ai?.qdrant_connected === true

  const services: ServiceRow[] = [
    {
      id: 'backend',
      label: 'API Backend (Spring Boot)',
      icon: <IconServer size={18} />,
      status: loading ? 'loading' : backendUp ? 'ok' : 'off',
      detail: backendUp ? 'UP · :8080' : 'Hors ligne',
      port: '8080',
    },
    {
      id: 'ai',
      label: 'AI Service (FastAPI)',
      icon: <IconZap size={18} />,
      status: loading ? 'loading' : ai ? (ggufOk ? 'ok' : 'warn') : 'off',
      detail: ai
        ? ggufOk
          ? `GGUF chargé · ${ai.n_threads} threads · warmup ${ai.warmup_inference_ms ?? '—'} ms`
          : ai.stub_mode
            ? `Mode stub · :8000`
            : 'AI up, modèle non chargé'
        : 'Hors ligne',
      port: '8000',
    },
    {
      id: 'rag',
      label: 'RAG',
      icon: <IconBook size={18} />,
      status: loading ? 'loading' : ai ? (qdrantOk ? 'ok' : 'warn') : 'off',
      detail: ai
        ? qdrantOk
          ? `Qdrant vectoriel · collection ${ai.rag_backend}`
          : `Lexique local (${ai.rag_backend || 'lexicon-local'})`
        : 'AI hors ligne',
    },
    {
      id: 'pii',
      label: 'Guardrails Zero-PII',
      icon: <IconShield size={18} />,
      status: 'ok',
      detail: 'Politique active — double validation Java + Python',
    },
    {
      id: 'model',
      label: 'Modèle GGUF',
      icon: <IconZap size={18} />,
      status: loading ? 'loading' : ggufOk ? 'ok' : ai?.stub_mode ? 'warn' : 'off',
      detail: ai
        ? truncatePath(ai.model_path)
        : '—',
    },
  ]

  const statusDot = (s: ServiceStatus) => {
    if (s === 'loading') return 'dash-svc-dot'
    if (s === 'ok')   return 'dash-svc-dot is-ok'
    if (s === 'warn') return 'dash-svc-dot is-warn'
    return 'dash-svc-dot is-off'
  }

  const statusBadge = (s: ServiceStatus) => {
    if (s === 'loading') return <span className="spinner" aria-hidden />
    if (s === 'ok')   return <span className="dash-svc-badge is-ok">OK</span>
    if (s === 'warn') return <span className="dash-svc-badge is-warn">Dégradé</span>
    return <span className="dash-svc-badge is-off">Hors ligne</span>
  }

  const sysErrors = notifications.filter(n => n.tone === 'error' || n.tone === 'warn').slice(0, 20)

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Gouvernance</p>
          <h1>Système</h1>
          <p className="page-subtitle">
            État des services en temps réel · erreurs système récentes · diagnostics.
          </p>
        </div>
        <div className="dash-home-tools">
          {lastRefresh && (
            <span className="dash-updated">
              <IconClock size={13} style={{ marginRight: 4 }} />
              {relativeTime(lastRefresh.toISOString())}
            </span>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? <><span className="spinner" aria-hidden /> …</> : 'Actualiser'}
          </button>
        </div>
      </header>

      {/* Services */}
      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Services</h2>
          <span className="dash-panel-meta">Sondage toutes les 30 s</span>
        </div>
        <ul className="dash-svc-list">
          {services.map(svc => (
            <li key={svc.id} className="dash-svc-row">
              <span className={statusDot(svc.status)} aria-hidden />
              <span className="dash-svc-name" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ color: 'var(--text-3)', display: 'flex' }}>{svc.icon}</span>
                {svc.label}
              </span>
              <span className="metric-value" style={{ fontSize: '0.75rem', flex: 1, marginLeft: '0.5rem', color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {svc.detail}
              </span>
              {statusBadge(svc.status)}
            </li>
          ))}
        </ul>
      </section>

      {/* Infos AI détaillées */}
      {ai && (
        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Diagnostics AI</h2>
            <span className="dash-panel-meta">:8000/health</span>
          </div>
          <div className="kpi-grid kpi-grid--bench" style={{ '--kpi-cols': '4' } as React.CSSProperties}>
            <div className="kpi-card">
              <div className="kpi-label">Mode</div>
              <div className="kpi-value" style={{ fontSize: '1.1rem' }}>{ai.stub_mode ? 'Stub' : 'GGUF'}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Threads</div>
              <div className="kpi-value" style={{ fontSize: '1.1rem' }}>{ai.n_threads}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Warmup</div>
              <div className="kpi-value" style={{ fontSize: '1.1rem' }}>
                {ai.warmup_inference_ms != null ? `${ai.warmup_inference_ms} ms` : '—'}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">RAG backend</div>
              <div className="kpi-value" style={{ fontSize: '1rem' }}>{ai.rag_backend || '—'}</div>
            </div>
          </div>
          <div className="metric-row" style={{ marginTop: '0.5rem' }}>
            <span className="metric-label">Modèle</span>
            <span className="metric-value metric-value--path">{ai.model_path}</span>
          </div>
        </section>
      )}

      {/* Erreurs système récentes */}
      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Erreurs &amp; alertes récentes</h2>
          <span className="dash-panel-meta">{sysErrors.length} entrée(s)</span>
        </div>
        {sysErrors.length === 0 ? (
          <div className="empty-state" style={{ padding: '1.25rem 0' }}>
            <p>Aucune erreur système.</p>
            <p className="empty-hint">Les alertes backend down, AI offline et erreurs réseau apparaissent ici.</p>
          </div>
        ) : (
          <ul className="pastel-list">
            {sysErrors.map(n => (
              <li key={n.id} className={`pastel-item pastel-item--${n.tone === 'error' ? 'amber' : 'blue'}`}>
                <div style={{ flex: 1 }}>
                  <strong>{n.title}</strong>
                  {n.detail && <p>{n.detail}</p>}
                  <time style={{ fontSize: '0.68rem', color: 'var(--text-3)' }}>{relativeTime(n.at)}</time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
