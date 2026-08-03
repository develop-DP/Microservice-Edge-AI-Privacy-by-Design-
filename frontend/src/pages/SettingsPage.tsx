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

export default function SettingsPage() {
  const toast = useToast()
  const [config, setConfig] = useState<GuardrailConfigResponse | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [scoring, setScoring] = useState<ScoringConfigResponse | null>(null)
  const [text, setText] = useState(SAMPLES[0].text)
  const [result, setResult] = useState<GuardrailCheckResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [techOpen, setTechOpen] = useState(false)

  useEffect(() => {
    fetchGuardrailConfig()
      .then(setConfig)
      .catch(err => setConfigError(err instanceof Error ? err.message : 'Config inaccessible'))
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
          Scoring Zero-PII, guardrails et testeur —{' '}
          <Link to="/chat" className="chat-link">Chat AI</Link>
          {' · '}
          <Link to="/incentives" className="chat-link">Incitations</Link>
          {' · '}
          <Link to="/system" className="chat-link">Système</Link>
        </p>
      </div>

      {configError && (
        <div className="alert alert-soft" role="status">
          <strong>Configuration en attente</strong>
          <span className="alert-hint">
            L'API backend ne répond pas encore. Les poids de scoring s'afficheront dès qu'elle sera disponible.
          </span>
        </div>
      )}

      {/* ── 1. Scoring en tête ──────────────────────────────────────────── */}
      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Scoring SI(t)</h2>
          <Link to="/incentives?tab=rules" className="dash-panel-link">
            Simulateur →
          </Link>
        </div>
        {scoring ? (
          <>
            <div className="kpi-grid kpi-grid--4">
              <div className="kpi-card">
                <div className="kpi-label">Poids Points</div>
                <div className="kpi-value">{(scoring.weightPoints * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Poids Calendrier</div>
                <div className="kpi-value">{(scoring.weightCalendar * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Poids Liquidité</div>
                <div className="kpi-value">{(scoring.weightLiquidity * 100).toFixed(0)} %</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Cible latence</div>
                <div className="kpi-value">{scoring.latencyTargetMs} ms</div>
                <div className="kpi-hint">Pilier A</div>
              </div>
            </div>
            <p className="sim-note">
              Formule :&nbsp;<code>{scoring.formula}</code>
            </p>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-hidden>
            <Skeleton width="100%" height="3.5rem" radius={10} />
          </div>
        )}
      </section>

      <div className="page-body">
        {/* ── 2. Guardrails actifs ────────────────────────────────────────── */}
        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Guardrails Zero-PII</h2>
            <span className="dash-panel-meta">GET /guardrails/config</span>
          </div>

          {!config && !configError && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-hidden>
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
                  <span className="dash-svc-badge is-ok">{config.requiredVariables.length} actives</span>
                </li>
                <li>
                  <span>Termes médicaux interdits</span>
                  <span className="dash-svc-badge is-ok">{config.forbiddenMedicalTerms.length} termes</span>
                </li>
                <li>
                  <span>Filtre PII (téléphone, email, nom)</span>
                  <span className="dash-svc-badge is-ok">Actif</span>
                </li>
              </ul>

              <div className="placeholder-pills">
                {config.requiredVariables.map(v => (
                  <code key={v} className="placeholder-pill">{v}</code>
                ))}
              </div>

              {/* Détails techniques sous accordion */}
              <details
                className="parcours-more"
                open={techOpen}
                onToggle={e => setTechOpen((e.target as HTMLDetailsElement).open)}
              >
                <summary>Détails techniques</summary>
                <div className="parcours-more-body">
                  <div className="field">
                    <span className="metric-label">Pattern PII (regex)</span>
                    <code className="guard-code">{config.piiPattern}</code>
                  </div>
                  <div className="field">
                    <span className="metric-label">Termes médicaux</span>
                    <p className="sim-note">
                      {config.forbiddenMedicalTerms.join(', ')}
                    </p>
                  </div>
                  <div className="field">
                    <span className="metric-label">Template fallback</span>
                    <blockquote className="result-template-text">{config.fallbackTemplate}</blockquote>
                  </div>
                </div>
              </details>
            </>
          )}
        </section>

        {/* ── 3. Testeur Guardrails ────────────────────────────────────────── */}
        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Testeur Guardrails</h2>
            <span className="dash-panel-meta">POST /guardrails/check</span>
          </div>

          <div className="scenario-row">
            {SAMPLES.map(s => (
              <button
                key={s.label}
                type="button"
                className="filter-chip"
                onClick={() => { setText(s.text); setResult(null) }}
              >
                {s.label}
              </button>
            ))}
          </div>

          <form onSubmit={e => void handleCheck(e)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="gr-text">Template à tester</label>
              <textarea
                id="gr-text"
                className="input textarea"
                rows={4}
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Ex. [CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]."
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading || !text.trim()}
            >
              {loading ? <><span className="spinner" aria-hidden />Analyse…</> : 'Tester'}
            </button>
          </form>

          {error && (
            <div className="alert alert-soft" role="status">
              <strong>Contrôle indisponible</strong>
              <span className="alert-hint">
                {error.toLowerCase().includes('fetch') || error.toLowerCase().includes('network')
                  ? 'L\'API backend ne répond pas. Réessayez dès qu\'elle sera disponible.'
                  : error}
              </span>
            </div>
          )}

          {result && (
            <div className={`guardrail-result result-reveal ${result.blocked ? 'guardrail-result--blocked' : 'guardrail-result--ok'}`}>
              <div className="guardrail-result-head">
                <span className={`dash-svc-badge ${result.blocked ? 'is-warn' : 'is-ok'}`}>
                  {result.blocked ? '⚠ Intervention' : '✓ Conforme Zero-PII'}
                </span>
                {result.reason && (
                  <span className="metric-value">{result.reason}</span>
                )}
              </div>
              <div className="result-template">
                <div className="result-template-label">Texte sûr retourné</div>
                <blockquote className="result-template-text">{result.safeText}</blockquote>
              </div>
            </div>
          )}
        </section>

        {/* ── 4. À propos ─────────────────────────────────────────────────── */}
        <section className="panel dash-panel" style={{ gridColumn: '1 / -1' }}>
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">À propos</h2>
            <span className="dash-panel-meta">Console Edge-AI v1.0</span>
          </div>
          <ul className="guard-check-list">
            <li><span>Produit</span><span className="dash-svc-badge is-ok">LoyaltySwitch Edge-AI</span></li>
            <li><span>Architecture</span><span className="metric-value">Zero-PII · Edge · SLM GGUF</span></li>
            <li><span>Guardrails</span><span className="dash-svc-badge is-ok">Double validation Java + Python</span></li>
            <li>
              <span>Presets opérateur</span>
              <Link to="/incentives?tab=rules" className="dash-panel-link">Incitations → Règles</Link>
            </li>
            <li>
              <span>État des services</span>
              <Link to="/system" className="dash-panel-link">Page Système →</Link>
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}
