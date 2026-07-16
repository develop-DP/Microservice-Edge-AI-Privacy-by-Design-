import { useState } from 'react'
import { Link } from 'react-router-dom'
import { generateIncentive } from '@/api/client'
import { generateUUID } from '@/utils/uuid'
import { formFromDefaults } from '@/utils/incentiveDefaults'
import { appendAudit } from '@/utils/auditLog'
import {
  AGE_BUCKETS,
  BALANCE_TIERS,
  CHANNELS,
  ENGAGEMENTS,
  LANGUAGES,
  LIFECYCLE_SEGMENTS,
  RECENCIES,
  SECTORS,
  SEXES,
  ageBucketLabel,
  balanceTierLabel,
  channelLabel,
  deliveryStatusLabel,
  engagementLabel,
  eventLabel,
  lifecycleSegmentLabel,
  recencyLabel,
  sectorLabel,
  sexLabel,
} from '@/constants/options'
import ToneBadge from '@/components/ToneBadge'
import ScoreGauge from '@/components/ScoreGauge'
import { useToast } from '@/components/Toast'
import type {
  AgeBucket,
  BalanceTier,
  Channel,
  Engagement,
  IncentiveRequest,
  IncentiveResponse,
  LanguageCode,
  LifecycleSegment,
  Recency,
  Sector,
  Sex,
} from '@/types/api'

const PLACEHOLDERS = ['[CIVILITE]', '[SOLDE_POINTS]', '[NOM_SECTEUR]'] as const

function toggleChannel(current: Channel[] | undefined, channel: Channel): Channel[] {
  const set = new Set(current ?? [])
  if (set.has(channel)) set.delete(channel)
  else set.add(channel)
  return set.size === 0 ? ['PUSH'] : Array.from(set)
}

export default function IncentivePage() {
  const [form, setForm] = useState<IncentiveRequest>(() => formFromDefaults())
  const [result, setResult] = useState<IncentiveResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  function refresh() {
    setForm(f => ({ ...f, userUuid: generateUUID() }))
    setResult(null)
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const resp = await generateIncentive(form)
      setResult(resp)
      appendAudit('incentive', `Incitation ${resp.detectedTone} · ${resp.processingTimeMs} ms`, {
        uuidPrefix: form.userUuid.slice(0, 8),
        score: resp.incentiveScore,
        tone: resp.detectedTone,
        latencyMs: resp.processingTimeMs,
        channels: form.channels,
        event: resp.activeEventType,
      })
      toast(`Incitation générée en ${resp.processingTimeMs} ms`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  const deliveries = result?.channelDeliveries ?? []
  const sentOk = deliveries.filter(d => d.status === 'SENT' || d.status === 'QUEUED').length
  const failed = deliveries.filter(d => d.status === 'FAILED').length

  return (
    <div className="page incentive-page page-enter page-console">
      <div className="page-hero">
        <p className="page-eyebrow">Incentive</p>
        <h1>Génération d&apos;incitation</h1>
        <p className="page-subtitle">
          Créez et générez des messages d&apos;incitation personnalisés selon le contexte de
          passage de secteur.{' '}
          <Link to="/rules" className="chat-link">
            Règles / presets
          </Link>
          {' · '}
          <Link to="/guardrails" className="chat-link">
            Guardrails
          </Link>
          {' · '}
          <Link to="/events" className="chat-link">
            Contexte culturel
          </Link>
        </p>
        <p className="page-endpoint" title="POST /api/v1/incentive">
          Endpoint&nbsp;<code>POST /api/v1/incentive</code>
        </p>
      </div>

      <div className="page-body">
        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Paramètres de l&apos;incitation</h2>
            <span className="dash-panel-meta">Zero-PII</span>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="uuid">UUID utilisateur</label>
              <div className="field-row">
                <input
                  id="uuid"
                  type="text"
                  readOnly
                  value={form.userUuid}
                  className="input input-mono"
                  aria-describedby="uuid-hint"
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={refresh}
                  title="Générer un nouvel UUID"
                  aria-label="Générer un nouvel UUID"
                >
                  Nouveau
                </button>
              </div>
              <span id="uuid-hint" className="field-hint">
                Identifiant anonyme — aucun nom, email ou téléphone
              </span>
            </div>

            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="sourceSector">Secteur source</label>
                <select
                  id="sourceSector"
                  className="input"
                  value={form.sourceSector}
                  onChange={e => setForm(f => ({ ...f, sourceSector: e.target.value as Sector }))}
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>
                      {sectorLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
                <label htmlFor="targetSector">Secteur cible</label>
                <select
                  id="targetSector"
                  className="input"
                  value={form.targetSector}
                  onChange={e => setForm(f => ({ ...f, targetSector: e.target.value as Sector }))}
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>
                      {sectorLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="points">
                Points disponibles&nbsp;
                <span className="field-value">{form.availablePoints.toLocaleString()}</span>
              </label>
              <input
                id="points"
                type="range"
                min={0}
                max={5000}
                step={50}
                value={form.availablePoints}
                onChange={e => setForm(f => ({ ...f, availablePoints: +e.target.value }))}
                className="range-input"
              />
              <div className="range-labels">
                <span>0</span>
                <span>5 000</span>
              </div>
            </div>

            <div className="field">
              <span className="field-label-text">Langue</span>
              <div className="lang-chip-row" role="group" aria-label="Langue">
                {LANGUAGES.map(l => (
                  <button
                    key={l.code}
                    type="button"
                    className={`lang-chip${form.languageCode === l.code ? ' is-active' : ''}`}
                    onClick={() => setForm(f => ({ ...f, languageCode: l.code }))}
                  >
                    {l.code}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="region">Région</label>
              <input
                id="region"
                type="text"
                className="input"
                value={form.region ?? 'CM'}
                onChange={e => setForm(f => ({ ...f, region: e.target.value }))}
                maxLength={5}
              />
            </div>

            <fieldset className="field channel-fieldset">
              <legend>Canaux de diffusion</legend>
              <div className="channel-grid">
                {CHANNELS.map(ch => {
                  const checked = (form.channels ?? []).includes(ch)
                  return (
                    <label
                      key={ch}
                      className={`channel-check${checked ? ' channel-check--active' : ''}`}
                      htmlFor={`ch-${ch}`}
                    >
                      <input
                        id={`ch-${ch}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm(f => ({ ...f, channels: toggleChannel(f.channels, ch) }))
                        }
                      />
                      <span className="channel-check-label">{channelLabel(ch)}</span>
                    </label>
                  )
                })}
              </div>
              <span className="field-hint">
                UUID + template uniquement — pas de téléphone ni email réel côté EdgeIA
              </span>
            </fieldset>

            <fieldset className="field channel-fieldset">
              <legend>Profil démographique (Zero-PII)</legend>
              <div className="field-row gap-md">
                <div className="field flex-1">
                  <label htmlFor="sex">Sexe</label>
                  <select
                    id="sex"
                    className="input"
                    value={form.sex ?? 'NA'}
                    onChange={e => setForm(f => ({ ...f, sex: e.target.value as Sex }))}
                  >
                    {SEXES.map(s => (
                      <option key={s} value={s}>
                        {sexLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field flex-1">
                  <label htmlFor="ageBucket">Tranche d&apos;âge</label>
                  <select
                    id="ageBucket"
                    className="input"
                    value={form.ageBucket ?? 'NA'}
                    onChange={e => setForm(f => ({ ...f, ageBucket: e.target.value as AgeBucket }))}
                  >
                    {AGE_BUCKETS.map(a => (
                      <option key={a} value={a}>
                        {ageBucketLabel(a)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <span className="field-hint">
                Buckets grossiers — jamais l&apos;âge ni le sexe exact. Adaptent la civilité
                ([CIVILITE]) et le registre, et modulent le score SI(t).
              </span>
            </fieldset>

            <fieldset className="field channel-fieldset">
              <legend>Profil comportemental (Zero-PII)</legend>
              <div className="field-row gap-md">
                <div className="field flex-1">
                  <label htmlFor="lifecycleSegment">Segment</label>
                  <select
                    id="lifecycleSegment"
                    className="input"
                    value={form.lifecycleSegment ?? ''}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        lifecycleSegment: (e.target.value || undefined) as
                          | LifecycleSegment
                          | undefined,
                      }))
                    }
                  >
                    <option value="">— Auto</option>
                    {LIFECYCLE_SEGMENTS.map(s => (
                      <option key={s} value={s}>
                        {lifecycleSegmentLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field flex-1">
                  <label htmlFor="balanceTier">Palier de solde</label>
                  <select
                    id="balanceTier"
                    className="input"
                    value={form.balanceTier ?? ''}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        balanceTier: (e.target.value || undefined) as BalanceTier | undefined,
                      }))
                    }
                  >
                    <option value="">— Dérivé des points</option>
                    {BALANCE_TIERS.map(t => (
                      <option key={t} value={t}>
                        {balanceTierLabel(t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field-row gap-md">
                <div className="field flex-1">
                  <label htmlFor="recency">Récence</label>
                  <select
                    id="recency"
                    className="input"
                    value={form.recency ?? ''}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        recency: (e.target.value || undefined) as Recency | undefined,
                      }))
                    }
                  >
                    <option value="">— Auto</option>
                    {RECENCIES.map(r => (
                      <option key={r} value={r}>
                        {recencyLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field flex-1">
                  <label htmlFor="engagement">Engagement</label>
                  <select
                    id="engagement"
                    className="input"
                    value={form.engagement ?? ''}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        engagement: (e.target.value || undefined) as Engagement | undefined,
                      }))
                    }
                  >
                    <option value="">— Auto</option>
                    {ENGAGEMENTS.map(en => (
                      <option key={en} value={en}>
                        {engagementLabel(en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="preferredChannel">Canal préféré</label>
                <select
                  id="preferredChannel"
                  className="input"
                  value={form.preferredChannel ?? ''}
                  onChange={e =>
                    setForm(f => ({
                      ...f,
                      preferredChannel: (e.target.value || undefined) as Channel | undefined,
                    }))
                  }
                >
                  <option value="">— Aucun</option>
                  {CHANNELS.map(ch => (
                    <option key={ch} value={ch}>
                      {channelLabel(ch)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="field-hint">
                Étiquettes dérivées (RFM, churn, réceptivité) — jamais de PII. Transmises au SLM
                pour personnaliser le message.
              </span>
            </fieldset>

            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" aria-hidden />
                  Génération…
                </>
              ) : (
                'Générer le message'
              )}
            </button>
          </form>
        </section>

        <section className="panel result-card dash-panel" aria-live="polite">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Résultat</h2>
            <span className="dash-panel-meta">
              {result ? form.languageCode.toUpperCase() : 'En attente'}
            </span>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {error}
            </div>
          )}

          {loading && !result && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Génération de l&apos;incitation en cours…</p>
            </div>
          )}

          {!result && !error && !loading && (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden>
                ◇
              </span>
              <p>
                Cliquez sur <em>Générer le message</em> pour voir le score, le ton et les
                livraisons
              </p>
              <p className="empty-hint">Ex.&nbsp;: SMS + Push, santé, camfranglais</p>
            </div>
          )}

          {result && (
            <div className="result-content result-reveal">
              <div className="result-kpi-strip" aria-label="Indicateurs réponse">
                <div className="result-kpi">
                  <span>Score SI(t)</span>
                  <strong>{result.incentiveScore.toFixed(2)}</strong>
                </div>
                <div className="result-kpi">
                  <span>Latence</span>
                  <strong className={result.processingTimeMs < 200 ? 'text-success' : 'text-warning'}>
                    {result.processingTimeMs} ms
                  </strong>
                </div>
                <div className="result-kpi">
                  <span>Ton</span>
                  <strong>
                    <ToneBadge tone={result.detectedTone} />
                  </strong>
                </div>
                <div className="result-kpi">
                  <span>Canaux</span>
                  <strong>
                    {sentOk}/{deliveries.length || 0}
                    {failed > 0 ? ` · ${failed} échec` : ''}
                  </strong>
                </div>
              </div>

              <div className="result-template">
                <div className="result-template-label">
                  Template du message
                  {(form.channels ?? []).slice(0, 2).map(ch => (
                    <span key={ch} className="pill pill-ok result-channel-pill">
                      {channelLabel(ch)}
                    </span>
                  ))}
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(result.messageTemplate)
                        .then(() => toast('Template copié dans le presse-papiers', 'info'))
                        .catch(() => toast('Copie impossible', 'error'))
                    }}
                  >
                    Copier
                  </button>
                </div>
                <blockquote className="result-template-text">{result.messageTemplate}</blockquote>
              </div>

              <div className="placeholder-row">
                <span className="metric-label">Variables Zero-PII</span>
                <div className="placeholder-pills">
                  {PLACEHOLDERS.map(p => (
                    <code key={p} className="placeholder-pill">
                      {p}
                    </code>
                  ))}
                </div>
              </div>

              <div className="result-metrics">
                <ScoreGauge score={result.incentiveScore} />

                {result.activeEventType && (
                  <div className="metric-row">
                    <span className="metric-label">Événement actif</span>
                    <span className="metric-value" title={result.activeEventType}>
                      {eventLabel(result.activeEventType)}
                    </span>
                  </div>
                )}

                {deliveries.length > 0 && (
                  <div className="deliveries-block">
                    <span className="metric-label">Livraisons canaux</span>
                    <ul className="channel-deliveries">
                      {deliveries.map(d => (
                        <li key={`${d.channel}-${d.trackingId}`} className="delivery-card">
                          <div className="delivery-card-head">
                            <strong className="delivery-channel">{channelLabel(d.channel)}</strong>
                            <span
                              className={`dash-svc-badge ${
                                d.status === 'FAILED'
                                  ? 'is-warn'
                                  : d.status === 'SENT' || d.status === 'QUEUED'
                                    ? 'is-ok'
                                    : ''
                              }`}
                            >
                              {deliveryStatusLabel(d.status)}
                            </span>
                          </div>
                          <div className="delivery-meta">
                            {d.provider && <span className="delivery-provider">{d.provider}</span>}
                            {d.trackingId && (
                              <code className="delivery-tracking" title="Tracking ID">
                                {d.trackingId}
                              </code>
                            )}
                          </div>
                          {d.detail && <p className="delivery-detail">{d.detail}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
