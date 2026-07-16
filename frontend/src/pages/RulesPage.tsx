import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchScoringConfig } from '@/api/client'
import { CHANNELS, LANGUAGES, SECTORS, channelLabel, sectorLabel } from '@/constants/options'
import {
  DEFAULT_INCENTIVE_PRESET,
  loadIncentiveDefaults,
  saveIncentiveDefaults,
  type IncentiveDefaults,
} from '@/utils/incentiveDefaults'
import { appendAudit } from '@/utils/auditLog'
import { useToast } from '@/components/Toast'
import type { Channel, LanguageCode, ScoringConfigResponse, Sector } from '@/types/api'

function toggleChannel(current: Channel[], channel: Channel): Channel[] {
  const set = new Set(current)
  if (set.has(channel)) set.delete(channel)
  else set.add(channel)
  return set.size === 0 ? ['PUSH'] : Array.from(set)
}

export default function RulesPage() {
  const [scoring, setScoring] = useState<ScoringConfigResponse | null>(null)
  const [scoringError, setScoringError] = useState<string | null>(null)
  const [defaults, setDefaults] = useState<IncentiveDefaults>(() => loadIncentiveDefaults())
  const [saved, setSaved] = useState(false)
  const toast = useToast()

  useEffect(() => {
    fetchScoringConfig()
      .then(setScoring)
      .catch(err =>
        setScoringError(err instanceof Error ? err.message : 'Config scoring inaccessible'),
      )
  }, [])

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    saveIncentiveDefaults(defaults)
    appendAudit('system', 'Presets opérateur enregistrés', {
      source: defaults.sourceSector,
      target: defaults.targetSector,
    })
    toast('Presets opérateur enregistrés')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  function handleReset() {
    setDefaults({ ...DEFAULT_INCENTIVE_PRESET })
    saveIncentiveDefaults(DEFAULT_INCENTIVE_PRESET)
    appendAudit('system', 'Presets opérateur réinitialisés')
    toast('Presets réinitialisés', 'info')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="page page-enter page-console">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">Pilotage</p>
        <h1>Règles d&apos;incitation</h1>
        <p className="page-subtitle">
          Formule SI(t) en lecture seule et presets opérateur pour préremplir la génération
        </p>
      </div>

      <div className="page-body">
        <section className="panel dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Formule SI(t)</h2>
            {scoring && (
              <span className={`dash-svc-badge ${scoring.latencyTargetMs <= 200 ? 'is-ok' : 'is-warn'}`}>
                Cible {scoring.latencyTargetMs} ms
              </span>
            )}
          </div>
          {scoringError && (
            <div className="alert alert-error" role="alert">{scoringError}</div>
          )}
          {scoring && (
            <div className="rules-scoring">
              <p className="rules-formula">
                <code>{scoring.formula}</code>
              </p>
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
                  <div className="kpi-label">Boost vernaculaire</div>
                  <div className="kpi-value">×{scoring.vernacularBoost}</div>
                  <div className="kpi-hint">{scoring.vernacularLanguages.join(', ')}</div>
                </div>
              </div>
              <div className="metric-row">
                <span className="metric-label">Seuils points</span>
                <span className="metric-value">
                  {scoring.pointsThresholdLow} → {scoring.pointsThresholdHigh}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Cible latence</span>
                <span className="metric-value">
                  {scoring.latencyTargetMs} ms
                  {' '}
                  <span className={`pill ${scoring.latencyTargetMs <= 200 ? 'pill-ok' : 'pill-warn'}`}>
                    vs Pilier A 200 ms
                  </span>
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Presets opérateur</h2>
            <Link to="/incentive" className="dash-panel-link">
              Incitation →
            </Link>
          </div>
          <p className="panel-subtitle">
            Appliqués à l&apos;ouverture de{' '}
            <Link to="/incentive" className="chat-link">Incitation</Link>
          </p>
          <form onSubmit={handleSave} noValidate>
            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="r-src">Secteur source</label>
                <select
                  id="r-src"
                  className="input"
                  value={defaults.sourceSector}
                  onChange={e =>
                    setDefaults(d => ({ ...d, sourceSector: e.target.value as Sector }))
                  }
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>{sectorLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
                <label htmlFor="r-tgt">Secteur cible</label>
                <select
                  id="r-tgt"
                  className="input"
                  value={defaults.targetSector}
                  onChange={e =>
                    setDefaults(d => ({ ...d, targetSector: e.target.value as Sector }))
                  }
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>{sectorLabel(s)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="r-pts">
                Points&nbsp;
                <span className="field-value">{defaults.availablePoints.toLocaleString()}</span>
              </label>
              <input
                id="r-pts"
                type="range"
                min={0}
                max={5000}
                step={50}
                className="range-input"
                value={defaults.availablePoints}
                onChange={e =>
                  setDefaults(d => ({ ...d, availablePoints: +e.target.value }))
                }
              />
            </div>

            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="r-lang">Langue</label>
                <select
                  id="r-lang"
                  className="input"
                  value={defaults.languageCode}
                  onChange={e =>
                    setDefaults(d => ({
                      ...d,
                      languageCode: e.target.value as LanguageCode,
                    }))
                  }
                >
                  {LANGUAGES.map(l => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
                <label htmlFor="r-reg">Région</label>
                <input
                  id="r-reg"
                  className="input"
                  value={defaults.region}
                  maxLength={5}
                  onChange={e => setDefaults(d => ({ ...d, region: e.target.value }))}
                />
              </div>
            </div>

            <fieldset className="field channel-fieldset">
              <legend>Canaux par défaut</legend>
              <div className="channel-grid">
                {CHANNELS.map(ch => {
                  const checked = defaults.channels.includes(ch)
                  return (
                    <label
                      key={ch}
                      className={`channel-check${checked ? ' channel-check--active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDefaults(d => ({
                            ...d,
                            channels: toggleChannel(d.channels, ch),
                          }))
                        }
                      />
                      <span className="channel-check-label">{channelLabel(ch)}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="field-row gap-md">
              <button type="submit" className="btn btn-primary flex-1">
                {saved ? 'Enregistré' : 'Enregistrer les presets'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleReset}>
                Réinitialiser
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
