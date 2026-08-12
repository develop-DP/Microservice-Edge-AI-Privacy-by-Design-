/**
 * Sandbox + config Guardrails Zero-PII — partagé Score & contrôles.
 */
import { useEffect, useState } from 'react'
import { checkGuardrail, fetchGuardrailConfig } from '@/api/client'
import { appendAudit } from '@/utils/auditLog'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import type { GuardrailCheckResponse, GuardrailConfigResponse } from '@/types/api'

const SAMPLES = [
  {
    label: 'Template OK',
    text: '[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR].',
  },
  {
    label: 'PII téléphone',
    text: 'Appelez le +237677123456 pour [SOLDE_POINTS] points.',
  },
  {
    label: 'Terme médical',
    text: '[CIVILITE], votre diabète et [SOLDE_POINTS] points chez [NOM_SECTEUR].',
  },
  {
    label: 'Camfranglais OK',
    text: '[CIVILITE], ton solde dey — [SOLDE_POINTS] points wait for you chez [NOM_SECTEUR]. Go check!',
  },
]

export default function GuardrailsPanel() {
  const toast = useToast()
  const [config, setConfig] = useState<GuardrailConfigResponse | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [text, setText] = useState(SAMPLES[0].text)
  const [result, setResult] = useState<GuardrailCheckResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchGuardrailConfig()
      .then(setConfig)
      .catch(err => setConfigError(err instanceof Error ? err.message : 'Config inaccessible'))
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
    <div className="controls-pane">
      {configError && (
        <div className="alert alert-soft" role="status">
          <strong>Configuration en attente</strong>
          <span className="alert-hint">{configError}</span>
        </div>
      )}

      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Guardrails Zero-PII</h2>
          <span className="dash-panel-meta">GET /guardrails/config</span>
        </div>
        {!config && !configError && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-hidden>
            <Skeleton width="90%" height="2.2rem" radius={10} />
            <Skeleton width="90%" height="2.2rem" radius={10} />
          </div>
        )}
        {config && (
          <>
            <ul className="guard-check-list">
              <li>
                <span>Variables obligatoires</span>
                <span className="dash-svc-badge is-ok">{config.requiredVariables.length} actives</span>
              </li>
              <li>
                <span>Termes médicaux</span>
                <span className="dash-svc-badge is-ok">Filtre actif</span>
              </li>
              <li>
                <span>Filtre PII</span>
                <span className="dash-svc-badge is-ok">Actif</span>
              </li>
            </ul>
            <div className="placeholder-pills">
              {config.requiredVariables.map(v => (
                <code key={v} className="placeholder-pill">{v}</code>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="panel form-card dash-panel" style={{ marginTop: 16 }}>
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Sandbox</h2>
          <span className="dash-panel-meta">Validation Zero-PII</span>
        </div>
        <div className="scenario-row" aria-label="Exemples">
          {SAMPLES.map(s => (
            <button
              key={s.label}
              type="button"
              className={`filter-chip${text === s.text ? ' is-active' : ''}`}
              onClick={() => {
                setText(s.text)
                setResult(null)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <form onSubmit={e => void handleCheck(e)} noValidate className="guard-sandbox-form">
          <div className="field">
            <label htmlFor="gr-text">Template à valider</label>
            <textarea
              id="gr-text"
              className="input textarea"
              rows={3}
              value={text}
              onChange={e => setText(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading || !text.trim()}>
            {loading ? (
              <>
                <span className="spinner" aria-hidden />
                Analyse…
              </>
            ) : (
              'Valider le template'
            )}
          </button>
        </form>
        {error && (
          <div className="alert alert-soft" role="status">
            <strong>Contrôle indisponible</strong>
            <span className="alert-hint">{error}</span>
          </div>
        )}
        {result && (
          <div
            className={`guardrail-result result-reveal ${
              result.blocked ? 'guardrail-result--blocked' : 'guardrail-result--ok'
            }`}
          >
            <div className="guardrail-result-head">
              <span className={`dash-svc-badge ${result.blocked ? 'is-warn' : 'is-ok'}`}>
                {result.blocked ? 'Intervention' : 'Conforme Zero-PII'}
              </span>
              {result.reason && <span className="metric-value">{result.reason}</span>}
            </div>
            <div className="result-template">
              <div className="result-template-label">Texte sûr retourné</div>
              <blockquote className="result-template-text">{result.safeText}</blockquote>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
