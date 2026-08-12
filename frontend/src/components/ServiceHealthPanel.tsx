import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/Skeleton'
import { refreshHealthNow, useAiHealth, useBackendHealth, useHealthReady } from '@/store/healthStore'

function modelBasename(path: string | undefined | null): string {
  if (!path) return '—'
  const base = path.split(/[/\\]/).pop() ?? path
  return base.length > 28 ? `…${base.slice(-27)}` : base
}

type Props = {
  detailed?: boolean
  className?: string
}

export default function ServiceHealthPanel({ detailed = false, className = '' }: Props) {
  const ai = useAiHealth()
  const backend = useBackendHealth()
  const ready = useHealthReady()
  const loading = !ready

  const backendUp = backend?.status?.toLowerCase() === 'up'
  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const stub = ai?.stub_mode === true
  const ragBackend = (ai?.rag_backend || '').toLowerCase()
  const qdrantOk = ai?.qdrant_connected === true && ragBackend === 'qdrant'

  const rows = [
    {
      id: 'be',
      name: 'API Backend',
      tone: backendUp ? 'ok' : 'off',
      detail: !ready
        ? '…'
        : backendUp
          ? 'UP · Spring Boot'
          : 'Hors ligne — Incitations / Benchmark en pause',
    },
    {
      id: 'ai',
      name: 'AI / GGUF',
      tone: ggufOk ? 'ok' : stub ? 'warn' : 'off',
      detail: !ready
        ? '…'
        : ggufOk
          ? `Chargé · ${ai?.n_threads ?? '—'} threads`
          : stub
            ? 'Mode stub'
            : 'Hors ligne — Chat / RAG en pause',
    },
    {
      id: 'rag',
      name: 'RAG',
      tone: qdrantOk ? 'ok' : ai ? 'muted' : 'off',
      detail: !ready
        ? '…'
        : qdrantOk
          ? 'Qdrant connecté'
          : ai
            ? `Lexique local (${ai.rag_backend || 'lexicon'})`
            : 'Inconnu',
    },
  ] as const

  return (
    <div className={`svc-health ${className}`.trim()}>
      <div className="dash-panel-head" style={{ marginBottom: 0 }}>
        <h3 className="dash-panel-title" style={{ fontSize: '0.9rem' }}>
          Services
        </h3>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => void refreshHealthNow()}
        >
          Actualiser
        </button>
      </div>

      {loading ? (
        <div className="svc-health-skel" aria-hidden>
          <Skeleton width="100%" height="2.2rem" radius={8} />
          <Skeleton width="100%" height="2.2rem" radius={8} />
        </div>
      ) : (
        <ul className="dash-svc-list">
          {rows.map(r => (
            <li key={r.id} className="dash-svc-row">
              <span className={`dash-svc-dot is-${r.tone}`} aria-hidden />
              <span className="dash-svc-name">{r.name}</span>
              <span className={`dash-svc-badge is-${r.tone}`}>{r.detail}</span>
            </li>
          ))}
        </ul>
      )}

      {detailed && ai && (
        <div className="svc-health-meta">
          <div className="svc-health-meta-row">
            <span className="svc-health-meta-label">Modèle</span>
            <span className="svc-health-meta-value">{modelBasename(ai.model_path)}</span>
          </div>
          <div className="svc-health-meta-row">
            <span className="svc-health-meta-label">Warm-up</span>
            <span className="svc-health-meta-value">
              {ai.warmup_inference_ms != null ? `${ai.warmup_inference_ms} ms` : '—'}
            </span>
          </div>
        </div>
      )}

      <Link to="/mechanism?tab=guardrails" className="dash-panel-link svc-health-more">
        Guardrails →
      </Link>
    </div>
  )
}
