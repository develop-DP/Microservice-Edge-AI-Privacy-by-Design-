import { Link } from 'react-router-dom'
import { useAiHealth, useBackendHealth } from '@/store/healthStore'

type Pill = {
  id: string
  label: string
  tone: 'ok' | 'warn' | 'off' | 'muted'
  to?: string
  title?: string
}

/** Bandeau de santé compact (topbar) — un seul poll partagé (healthStore). */
export default function OpsStatusRail() {
  const ai = useAiHealth()
  const backend = useBackendHealth()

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
