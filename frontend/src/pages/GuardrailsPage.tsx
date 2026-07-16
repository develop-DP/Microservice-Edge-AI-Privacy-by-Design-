import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { checkGuardrail, fetchGuardrailConfig } from '@/api/client'
import { appendAudit } from '@/utils/auditLog'
import { Skeleton } from '@/components/Skeleton'
import type { GuardrailCheckResponse, GuardrailConfigResponse } from '@/types/api'

export default function GuardrailsPage() {
  const [config, setConfig] = useState<GuardrailConfigResponse | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [text, setText] = useState(
    '[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR].',
  )
  const [result, setResult] = useState<GuardrailCheckResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchGuardrailConfig()
      .then(setConfig)
      .catch(err =>
        setConfigError(err instanceof Error ? err.message : 'Config inaccessible'),
      )
  }, [])

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const resp = await checkGuardrail(text)
      setResult(resp)
      appendAudit(
        'guardrail',
        resp.blocked ? `Blocage · ${resp.reason ?? 'intervention'}` : 'Template OK',
        { reason: resp.reason, blocked: resp.blocked },
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur check')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page page-enter page-console">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">Intelligence</p>
        <h1>Guardrails Zero-PII</h1>
        <p className="page-subtitle">
          Règles de sécurité actives et bac à sable — aussi disponibles dans le{' '}
          <Link to="/chat" className="chat-link">
            Chat AI
          </Link>
        </p>
      </div>

      {configError && (
        <div className="alert alert-error" role="alert">
          {configError}
        </div>
      )}

      <div className="page-body">
        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Règles actives</h2>
            <span className="dash-panel-meta">Config API</span>
          </div>
          {!config && !configError && (
            <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <Skeleton width="90%" height="2.2rem" radius={10} />
              <Skeleton width="90%" height="2.2rem" radius={10} />
              <Skeleton width="90%" height="2.2rem" radius={10} />
              <Skeleton width="60%" height="0.85rem" />
            </div>
          )}
          {config && (
            <>
              <ul className="guard-check-list">
                <li>
                  <span>Variables obligatoires</span>
                  <span className="dash-svc-badge is-ok">
                    {config.requiredVariables.length} actives
                  </span>
                </li>
                <li>
                  <span>Termes médicaux interdits</span>
                  <span className="dash-svc-badge is-ok">
                    {config.forbiddenMedicalTerms.length} termes
                  </span>
                </li>
                <li>
                  <span>Pattern PII</span>
                  <span className="dash-svc-badge is-ok">Actif</span>
                </li>
              </ul>
              <div className="status-kv">
                <div className="placeholder-pills" style={{ marginBottom: '0.75rem' }}>
                  {config.requiredVariables.map(v => (
                    <code key={v} className="placeholder-pill">
                      {v}
                    </code>
                  ))}
                </div>
                <div className="field">
                  <span className="metric-label">Pattern PII</span>
                  <code className="guard-code">{config.piiPattern}</code>
                </div>
                <div className="field">
                  <span className="metric-label">Fallback</span>
                  <blockquote className="result-template-text">{config.fallbackTemplate}</blockquote>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Bac à sable</h2>
            <span className="dash-panel-meta">POST check</span>
          </div>
          <form onSubmit={handleCheck} noValidate>
            <div className="field">
              <label htmlFor="gr-text">Template à tester</label>
              <textarea
                id="gr-text"
                className="input textarea"
                rows={5}
                value={text}
                onChange={e => setText(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading || !text.trim()}
            >
              {loading ? 'Analyse…' : 'Tester les guardrails'}
            </button>
          </form>

          {error && (
            <div className="alert alert-error guard-result" role="alert">
              {error}
            </div>
          )}

          {result && (
            <div className="result-content result-reveal guard-result">
              <div className="metric-row">
                <span className="metric-label">Résultat</span>
                <span className={`dash-svc-badge ${result.blocked ? 'is-warn' : 'is-ok'}`}>
                  {result.blocked ? 'Intervention' : 'OK'}
                </span>
              </div>
              {result.reason && (
                <div className="metric-row">
                  <span className="metric-label">Raison</span>
                  <span className="metric-value">{result.reason}</span>
                </div>
              )}
              <div className="result-template">
                <div className="result-template-label">Texte sûr</div>
                <blockquote className="result-template-text">{result.safeText}</blockquote>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
