import { useState } from 'react'
import { generateIncentive } from '@/api/client'
import { generateUUID } from '@/utils/uuid'
import {
  CHANNELS,
  LANGUAGES,
  SECTORS,
  channelLabel,
  deliveryStatusClass,
  deliveryStatusLabel,
  eventLabel,
  sectorLabel,
} from '@/constants/options'
import ToneBadge from '@/components/ToneBadge'
import ScoreGauge from '@/components/ScoreGauge'
import type { Channel, IncentiveRequest, IncentiveResponse, Sector, LanguageCode } from '@/types/api'

function freshForm(): IncentiveRequest {
  return {
    userUuid:        generateUUID(),
    sourceSector:    'RETAIL',
    targetSector:    'HEALTH',
    availablePoints: 500,
    languageCode:    'fr',
    region:          'CM',
    channels:        ['PUSH'],
  }
}

function toggleChannel(current: Channel[] | undefined, channel: Channel): Channel[] {
  const set = new Set(current ?? [])
  if (set.has(channel)) set.delete(channel)
  else set.add(channel)
  return set.size === 0 ? ['PUSH'] : Array.from(set)
}

export default function IncentivePage() {
  const [form,    setForm]    = useState<IncentiveRequest>(freshForm)
  const [result,  setResult]  = useState<IncentiveResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page incentive-page page-enter">
      <div className="page-hero">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Génération d&apos;incitation</h1>
        <p className="page-subtitle">
          Payload anonymisé — aucune donnée personnelle transmise (Zero-PII)
        </p>
      </div>

      <div className="page-body">
        <section className="panel form-card">
          <h2>Paramètres</h2>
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
                  aria-describedby="source-sector-hint"
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>{sectorLabel(s)}</option>
                  ))}
                </select>
                <span id="source-sector-hint" className="field-hint">
                  Contexte switch fidélité (payload Zero-PII)
                </span>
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
                    <option key={s} value={s}>{sectorLabel(s)}</option>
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
              <div className="range-labels"><span>0</span><span>5 000</span></div>
            </div>

            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="lang">Langue</label>
                <select
                  id="lang"
                  className="input"
                  value={form.languageCode}
                  onChange={e => setForm(f => ({ ...f, languageCode: e.target.value as LanguageCode }))}
                >
                  {LANGUAGES.map(l => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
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
            </div>

            <fieldset className="field channel-fieldset">
              <legend>Canaux de diffusion (Zero-PII)</legend>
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

            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? (
                <>
                  <span className="spinner" aria-hidden />
                  Génération…
                </>
              ) : (
                "Générer l'incitation"
              )}
            </button>
          </form>
        </section>

        <section className="panel result-card" aria-live="polite">
          <h2>Résultat</h2>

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
              <span className="empty-icon" aria-hidden>◇</span>
              <p>Remplissez le formulaire et cliquez sur <em>Générer</em></p>
            </div>
          )}

          {result && (
            <div className="result-content result-reveal">
              <div className="result-template">
                <div className="result-template-label">Template généré</div>
                <blockquote className="result-template-text">
                  {result.messageTemplate}
                </blockquote>
              </div>

              <div className="result-metrics">
                <ScoreGauge score={result.incentiveScore} />

                <div className="metric-row">
                  <span className="metric-label">Ton détecté</span>
                  <ToneBadge tone={result.detectedTone} />
                </div>

                {result.activeEventType && (
                  <div className="metric-row">
                    <span className="metric-label">Événement actif</span>
                    <span className="metric-value" title={result.activeEventType}>
                      {eventLabel(result.activeEventType)}
                    </span>
                  </div>
                )}

                <div className="metric-row">
                  <span className="metric-label">Latence</span>
                  <span className={`metric-value ${result.processingTimeMs < 200 ? 'text-success' : 'text-warning'}`}>
                    {result.processingTimeMs} ms
                    {result.processingTimeMs < 200 ? ' · OK' : ' · > cible'}
                  </span>
                </div>

                {result.channelDeliveries && result.channelDeliveries.length > 0 && (
                  <div className="deliveries-block">
                    <span className="metric-label">Livraisons canaux</span>
                    <ul className="channel-deliveries">
                      {result.channelDeliveries.map(d => (
                        <li key={`${d.channel}-${d.trackingId}`} className="delivery-card">
                          <div className="delivery-card-head">
                            <strong className="delivery-channel">{channelLabel(d.channel)}</strong>
                            <span
                              className={`delivery-status ${deliveryStatusClass(d.status)}`}
                            >
                              {deliveryStatusLabel(d.status)}
                            </span>
                          </div>
                          <div className="delivery-meta">
                            {d.provider && (
                              <span className="delivery-provider">{d.provider}</span>
                            )}
                            {d.trackingId && (
                              <code className="delivery-tracking" title="Tracking ID">
                                {d.trackingId}
                              </code>
                            )}
                          </div>
                          {d.detail && (
                            <p className="delivery-detail">{d.detail}</p>
                          )}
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
