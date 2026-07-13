import { useState } from 'react'
import { generateIncentive } from '@/api/client'
import { generateUUID } from '@/utils/uuid'
import ToneBadge from '@/components/ToneBadge'
import ScoreGauge from '@/components/ScoreGauge'
import type { IncentiveRequest, IncentiveResponse, Sector, LanguageCode } from '@/types/api'

const SECTORS: Sector[] = ['RETAIL', 'HEALTH', 'TRANSPORT']
const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'fr',           label: 'Français'    },
  { code: 'en',           label: 'English'     },
  { code: 'camfranglais', label: 'Camfranglais'},
  { code: 'pidgin',       label: 'Pidgin'      },
]

function freshForm(): IncentiveRequest {
  return {
    userUuid:        generateUUID(),
    sourceSector:    'RETAIL',
    targetSector:    'HEALTH',
    availablePoints: 500,
    languageCode:    'fr',
    region:          'CM',
  }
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
    <div className="page incentive-page">
      <div className="page-header">
        <h1>Génération d'incitation</h1>
        <p className="page-subtitle">
          Payload anonymisé — aucune donnée personnelle transmise (Zero-PII)
        </p>
      </div>

      <div className="page-body">
        {/* ── Formulaire ──────────────────────────────────── */}
        <section className="card form-card">
          <h2>Paramètres</h2>
          <form onSubmit={handleSubmit} noValidate>

            {/* UUID */}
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

            {/* Secteurs */}
            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="sourceSector">Secteur source</label>
                <select
                  id="sourceSector"
                  className="input"
                  value={form.sourceSector}
                  onChange={e => setForm(f => ({ ...f, sourceSector: e.target.value as Sector }))}
                >
                  {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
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
                  {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            {/* Points */}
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

            {/* Langue + Région */}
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

            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? 'Génération…' : "Générer l'incitation"}
            </button>
          </form>
        </section>

        {/* ── Résultat ────────────────────────────────────── */}
        <section className="card result-card" aria-live="polite">
          <h2>Résultat</h2>

          {error && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {error}
            </div>
          )}

          {!result && !error && (
            <div className="empty-state">
              <span className="empty-icon">◇</span>
              <p>Remplissez le formulaire et cliquez sur <em>Générer</em></p>
            </div>
          )}

          {result && (
            <div className="result-content">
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
                    <span className="metric-value">{result.activeEventType}</span>
                  </div>
                )}

                <div className="metric-row">
                  <span className="metric-label">Latence</span>
                  <span className={`metric-value ${result.processingTimeMs < 200 ? 'text-success' : 'text-warning'}`}>
                    {result.processingTimeMs} ms
                    {result.processingTimeMs < 200 ? ' · OK' : ' · > cible'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
