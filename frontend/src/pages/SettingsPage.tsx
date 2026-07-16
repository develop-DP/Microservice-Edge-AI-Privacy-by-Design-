import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  checkGuardrail,
  fetchGuardrailConfig,
  fetchScoringConfig,
} from '@/api/client'
import { appendAudit } from '@/utils/auditLog'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import type {
  GuardrailCheckResponse,
  GuardrailConfigResponse,
  ScoringConfigResponse,
} from '@/types/api'

const SAMPLES = [
  {
    label: 'Template OK',
    text: '[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR].',
  },
  {
    label: 'PII téléphone',
    text: 'Appelez le 677123456 pour vos points [SOLDE_POINTS].',
  },
  {
    label: 'Terme médical',
    text: '[CIVILITE], votre diabète et [SOLDE_POINTS] points chez [NOM_SECTEUR].',
  },
]

export default function SettingsPage() {
  const toast = useToast()
  const [config, setConfig] = useState<GuardrailConfigResponse | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [scoring, setScoring] = useState<ScoringConfigResponse | null>(null)
  const [text, setText] = useState(SAMPLES[0].text)
  const [result, setResult] = useState<GuardrailCheckResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchGuardrailConfig()
      .then(setConfig)
      .catch(err =>
        setConfigError(err instanceof Error ? err.message : 'Config inaccessible'),
      )
    fetchScoringConfig()
      .then(setScoring)
      .catch(() => setScoring(null))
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
      toast(
        resp.blocked ? `Guardrail : ${resp.reason ?? 'blocage'}` : 'Template conforme Zero-PII',
        resp.blocked ? 'error' : 'success',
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
        <p className="page-eyebrow">Système</p>
        <h1>Paramètres</h1>
        <p className="page-subtitle">
          Guardrails Zero-PII et configuration de scoring en lecture seule — aussi utilisés dans{' '}
          <Link to="/chat" className="chat-link">Chat AI</Link>
          {' · '}
          <Link to="/incentives" className="chat-link">Incitations</Link>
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
            <h2 className="dash-panel-title">Règles guardrails actives</h2>
            <span className="dash-panel-meta">GET /guardrails/config</span>
          </div>
          {!config && !configError && (
            <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <Skeleton width="90%" height="2.2rem" radius={10} />
              <Skeleton width="90%" height="2.2rem" radius={10} />
              <Skeleton width="90%" height="2.2rem" radius={10} />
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
              <div className="placeholder-pills" style={{ marginBottom: '0.75rem' }}>
                {config.requiredVariables.map(v => (
                  <code key={v} className="placeholder-pill">{v}</code>
                ))}
              </div>
              <div className="field">
                <span className="metric-label">Pattern PII</span>
                <code className="guard-code">{config.piiPattern}</code>
              </div>
              <div className="field">
                <span className="metric-label">Termes médicaux (extrait)</span>
                <p className="sim-note" style={{ margin: '0.35rem 0 0' }}>
                  {config.forbiddenMedicalTerms.slice(0, 12).join(', ')}
                  {config.forbiddenMedicalTerms.length > 12 ? '…' : ''}
                </p>
              </div>
              <div className="field">
                <span className="metric-label">Fallback</span>
                <blockquote className="result-template-text">{config.fallbackTemplate}</blockquote>
              </div>
            </>
          )}
        </section>

        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Bac à sable</h2>
            <span className="dash-panel-meta">POST /guardrails/check</span>
          </div>
          <div className="scenario-row">
            {SAMPLES.map(s => (
              <button
                key={s.label}
                type="button"
                className="filter-chip"
                onClick={() => {
                  setText(s.text)
                  setResult(null)
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <form onSubmit={e => void handleCheck(e)} noValidate>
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
              {loading ? (
                <>
                  <span className="spinner" aria-hidden />
                  Analyse…
                </>
              ) : (
                'Tester les guardrails'
              )}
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

        <section className="panel dash-panel" style={{ gridColumn: '1 / -1' }}>
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Scoring (lecture seule)</h2>
            <Link to="/incentives?tab=rules" className="dash-panel-link">
              Simulateur →
            </Link>
          </div>
          {scoring ? (
            <div className="kpi-grid kpi-grid--dash">
              <div className="kpi-card">
                <div className="kpi-label">Points</div>
                <div className="kpi-value">{(scoring.weightPoints * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Calendrier</div>
                <div className="kpi-value">{(scoring.weightCalendar * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Liquidité</div>
                <div className="kpi-value">{(scoring.weightLiquidity * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Latence cible</div>
                <div className="kpi-value">{scoring.latencyTargetMs} ms</div>
                <div className="kpi-hint">Pilier A</div>
              </div>
            </div>
          ) : (
            <p className="dash-empty">Config scoring indisponible — démarrer le backend.</p>
          )}
        </section>
      </div>
    </div>
  )
}
