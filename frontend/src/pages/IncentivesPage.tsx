import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  checkGuardrail,
  fetchScoringConfig,
  generateIncentive,
  listCulturalEvents,
} from '@/api/client'
import {
  AGE_BUCKETS,
  AVAILABILITY_WINDOWS,
  AVAILABILITY_LABELS,
  AVG_BASKET_TIERS,
  AVG_BASKET_LABELS,
  CHANNELS,
  DEVICE_TYPES,
  DEVICE_TYPE_LABELS,
  EVENT_LABELS,
  LANGUAGES,
  PAST_PURCHASES_BUCKETS,
  PAST_PURCHASES_LABELS,
  PERSONAS,
  PERSONA_LABELS,
  REWARD_TYPE_PREFERENCES,
  REWARD_TYPE_LABELS,
  SECTORS,
  SEXES,
  TIME_OF_DAY_BUCKETS,
  TIME_OF_DAY_LABELS,
  TONTINE_FREQS,
  TONTINE_FREQ_LABELS,
  TONTINE_PHASES,
  TONTINE_PHASE_LABELS,
  ageBucketLabel,
  channelLabel,
  civilityFor,
  deliveryStatusLabel,
  eventLabel,
  sectorLabel,
  sexLabel,
} from '@/constants/options'
import {
  DEFAULT_INCENTIVE_PRESET,
  formFromDefaults,
  loadIncentiveDefaults,
  saveIncentiveDefaults,
  type IncentiveDefaults,
} from '@/utils/incentiveDefaults'
import { generateUUID } from '@/utils/uuid'
import { appendAudit } from '@/utils/auditLog'
import ToneBadge from '@/components/ToneBadge'
import ScoreGauge from '@/components/ScoreGauge'
import Pagination from '@/components/Pagination'
import WorkflowSteps from '@/components/WorkflowSteps'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/components/Toast'
import type {
  AgeBucket,
  AvailabilityWindow,
  AvgBasketTier,
  Channel,
  CulturalContextResponse,
  DeviceType,
  GuardrailCheckResponse,
  IncentiveRequest,
  IncentiveResponse,
  LanguageCode,
  PastPurchasesBucket,
  Persona,
  RewardTypePreference,
  ScoringConfigResponse,
  Sector,
  Sex,
  TimeOfDayBucket,
  TontineFreq,
  TontinePhase,
} from '@/types/api'

type TabId = 'rules' | 'generate'

type HistoryEntry = {
  id: string
  at: string
  form: IncentiveRequest
  result: IncentiveResponse
}

type Scenario = {
  id: string
  label: string
  form: Partial<IncentiveRequest>
}

const PLACEHOLDERS = ['[CIVILITE]', '[SOLDE_POINTS]', '[NOM_SECTEUR]'] as const

const SCENARIOS: Scenario[] = [
  {
    id: 'telco-payday',
    label: 'Telco · jour de paie',
    form: {
      sourceSector: 'BANKING',
      targetSector: 'TELCO',
      availablePoints: 850,
      languageCode: 'fr',
      region: 'CM',
      channels: ['SMS', 'PUSH'],
    },
  },
  {
    id: 'momo-camfr',
    label: 'Mobile money · camfranglais',
    form: {
      sourceSector: 'TELCO',
      targetSector: 'RETAIL',
      availablePoints: 320,
      languageCode: 'camfranglais',
      region: 'CM',
      channels: ['SMS', 'WHATSAPP'],
    },
  },
  {
    id: 'health-tontine',
    label: 'Santé · semaine tontine',
    form: {
      sourceSector: 'BANKING',
      targetSector: 'HEALTH',
      availablePoints: 500,
      languageCode: 'fr',
      region: 'CM',
      channels: ['PUSH'],
    },
  },
  {
    id: 'retail-pidgin',
    label: 'Retail · pidgin',
    form: {
      sourceSector: 'RETAIL',
      targetSector: 'RETAIL',
      availablePoints: 180,
      languageCode: 'pidgin',
      region: 'CM',
      channels: ['SMS'],
    },
  },
]

const SECTOR_RULES: { sector: Sector; channels: Channel[]; tip: string }[] = [
  {
    sector: 'TELCO',
    channels: ['SMS', 'PUSH'],
    tip: 'Data / airtime — SMS courts, pic le jour de paie.',
  },
  {
    sector: 'BANKING',
    channels: ['PUSH', 'EMAIL'],
    tip: 'Frais / épargne — ton neutre, jamais de données bancaires.',
  },
  {
    sector: 'RETAIL',
    channels: ['SMS', 'WHATSAPP', 'PUSH'],
    tip: 'Panier / magasin — camfranglais bien adapté.',
  },
  {
    sector: 'HEALTH',
    channels: ['PUSH', 'SMS'],
    tip: 'Bien-être — pas de termes médicaux interdits.',
  },
  {
    sector: 'TRANSPORT',
    channels: ['SMS', 'PUSH'],
    tip: 'Mobilité — messages urgents, créneaux marché.',
  },
  {
    sector: 'EDUCATION',
    channels: ['EMAIL', 'PUSH'],
    tip: 'Formation — ton empathique, formats longs OK.',
  },
  {
    sector: 'HOSPITALITY',
    channels: ['WHATSAPP', 'EMAIL'],
    tip: 'Séjour / hôtel — ton festif hors période de deuil.',
  },
]

const CALENDAR_DEFAULT: Record<string, number> = {
  PAYDAY: 1,
  FESTIVAL: 0.95,
  MARKET_DAY: 0.75,
  TONTINE: 0.45,
  FUNERAL: 0.1,
  NONE: 0.5,
}
const LIQUIDITY_DEFAULT: Record<string, number> = {
  PAYDAY: 1,
  FESTIVAL: 0.9,
  MARKET_DAY: 0.7,
  TONTINE: 0.4,
  FUNERAL: 0.2,
  NONE: 0.5,
}

function toggleChannel(current: Channel[] | undefined, channel: Channel): Channel[] {
  const set = new Set(current ?? [])
  if (set.has(channel)) set.delete(channel)
  else set.add(channel)
  return set.size === 0 ? ['PUSH'] : Array.from(set)
}

/** Simulation SI(t) côté client (miroir ScoreEngine + poids API si dispo). */
function simulateScore(
  points: number,
  eventType: string,
  language: LanguageCode,
  scoring: ScoringConfigResponse | null,
): { score: number; pointsF: number; calF: number; liqF: number; boost: number } {
  const wP = scoring?.weightPoints ?? 0.4
  const wC = scoring?.weightCalendar ?? 0.3
  const wL = scoring?.weightLiquidity ?? 0.3
  const high = scoring?.pointsThresholdHigh ?? 500
  const boostFactor = scoring?.vernacularBoost ?? 1.1
  const calMap = scoring?.calendarFactors ?? CALENDAR_DEFAULT
  const liqMap = scoring?.liquidityFactors ?? LIQUIDITY_DEFAULT

  const pointsF = points <= 0 ? 0 : Math.min(1, points / high)
  const calF = calMap[eventType] ?? calMap.NONE ?? 0.5
  const liqF = liqMap[eventType] ?? liqMap.NONE ?? 0.5
  const vernLangs = scoring?.vernacularLanguages ?? ['camfranglais', 'pidgin']
  const boost = vernLangs.includes(language) ? boostFactor : 1
  const raw = pointsF * wP + calF * wC + liqF * wL
  return { score: Math.min(1, raw * boost), pointsF, calF, liqF, boost }
}

function smsStats(text: string): { chars: number; segments: number; over: boolean } {
  const chars = text.length
  const segments = Math.max(1, Math.ceil(chars / 160))
  return { chars, segments, over: chars > 160 }
}

function renderPreview(template: string, points: number, sector: Sector, sex: Sex): string {
  return template
    .replace(/\[CIVILITE]/g, civilityFor(sex))
    .replace(/\[SOLDE_POINTS]/g, String(points))
    .replace(/\[NOM_SECTEUR]/g, sectorLabel(sector))
}

export default function IncentivesPage() {
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab: TabId = rawTab === 'rules' ? 'rules' : 'generate'
  const toast = useToast()

  const [scoring, setScoring] = useState<ScoringConfigResponse | null>(null)
  const [scoringError, setScoringError] = useState<string | null>(null)
  const [events, setEvents] = useState<CulturalContextResponse[]>([])
  const [defaults, setDefaults] = useState<IncentiveDefaults>(() => loadIncentiveDefaults())
  const [saved, setSaved] = useState(false)

  const [simPoints, setSimPoints] = useState(500)
  const [simEvent, setSimEvent] = useState('PAYDAY')
  const [simLang, setSimLang] = useState<LanguageCode>('fr')

  const [form, setForm] = useState<IncentiveRequest>(() => formFromDefaults())
  const [result, setResult] = useState<IncentiveResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [guard, setGuard] = useState<GuardrailCheckResponse | null>(null)
  const [guardLoading, setGuardLoading] = useState(false)

  useEffect(() => {
    fetchScoringConfig()
      .then(setScoring)
      .catch(err =>
        setScoringError(err instanceof Error ? err.message : 'Config scoring inaccessible'),
      )
    listCulturalEvents({ activeOnly: true, region: 'CM' })
      .then(setEvents)
      .catch(() => setEvents([]))
  }, [])

  const sim = useMemo(
    () => simulateScore(simPoints, simEvent, simLang, scoring),
    [simPoints, simEvent, simLang, scoring],
  )

  const previewText = result
    ? renderPreview(result.messageTemplate, form.availablePoints, form.targetSector, form.sex ?? 'NA')
    : ''
  const sms = smsStats(previewText || result?.messageTemplate || '')

  function setTab(next: TabId) {
    // `generation` pour compat. avec les redirections App.tsx / liens Events
    setParams(next === 'rules' ? { tab: 'rules' } : { tab: 'generation' }, { replace: true })
  }

  function handleSavePresets(e: React.FormEvent) {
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

  function handleResetPresets() {
    setDefaults({ ...DEFAULT_INCENTIVE_PRESET })
    saveIncentiveDefaults(DEFAULT_INCENTIVE_PRESET)
    appendAudit('system', 'Presets opérateur réinitialisés')
    toast('Presets réinitialisés', 'info')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  function applyScenario(s: Scenario) {
    setForm(f => ({
      ...f,
      userUuid: generateUUID(),
      ...s.form,
      channels: s.form.channels ? [...s.form.channels] : f.channels,
    }))
    setResult(null)
    setGuard(null)
    setError(null)
    toast(`Scénario « ${s.label} » appliqué`, 'info')
  }

  async function handleGenerate(e?: React.FormEvent) {
    e?.preventDefault()
    setLoading(true)
    setError(null)
    setGuard(null)
    try {
      const resp = await generateIncentive(form)
      setResult(resp)
      setHistory(h =>
        [
          {
            id: `${Date.now()}`,
            at: new Date().toISOString(),
            form: { ...form, channels: [...(form.channels ?? [])] },
            result: resp,
          },
          ...h,
        ].slice(0, 12),
      )
      appendAudit('incentive', `Incitation ${resp.detectedTone} · ${resp.processingTimeMs} ms`, {
        uuidPrefix: form.userUuid.slice(0, 8),
        score: resp.incentiveScore,
        tone: resp.detectedTone,
        latencyMs: resp.processingTimeMs,
        channels: form.channels,
        event: resp.activeEventType,
      })
      toast(`Incitation générée en ${resp.processingTimeMs} ms`)

      setGuardLoading(true)
      try {
        const g = await checkGuardrail(resp.messageTemplate)
        setGuard(g)
      } catch {
        setGuard(null)
      } finally {
        setGuardLoading(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  function reloadFromHistory(entry: HistoryEntry) {
    setForm({ ...entry.form, channels: [...(entry.form.channels ?? [])] })
    setResult(entry.result)
    setGuard(null)
    setTab('generate')
    toast('Génération rechargée', 'info')
  }

  const deliveries = result?.channelDeliveries ?? []
  const sentOk = deliveries.filter(d => d.status === 'SENT' || d.status === 'QUEUED').length
  const failed = deliveries.filter(d => d.status === 'FAILED').length

  const historyPager = usePagination(history, { pageSize: 6, resetKey: history[0]?.id })

  const workflowCurrent = useMemo(() => {
    if (guard) return 4
    if (result) return 3
    if ((form.channels?.length ?? 0) > 0 && form.availablePoints >= 0) return 2
    if (form.userUuid) return 1
    return 0
  }, [form.channels, form.availablePoints, form.userUuid, result, guard])

  const workflowDone = useMemo(() => {
    if (guard) return 4
    if (result) return 2
    return Math.max(0, workflowCurrent - 1)
  }, [guard, result, workflowCurrent])

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Pilotage</p>
          <h1>Incitations</h1>
          <p className="page-subtitle">
            Règles SI(t), simulateur de profil et génération Zero-PII multi-canaux —{' '}
            <Link to="/events" className="chat-link">contexte culturel</Link>
            {' · '}
            <Link to="/settings" className="chat-link">guardrails</Link>
          </p>
        </div>
      </header>

      <div className="page-tabs" role="tablist" aria-label="Sections Incitations">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'generate'}
          className={`page-tab${tab === 'generate' ? ' is-active' : ''}`}
          onClick={() => setTab('generate')}
        >
          Génération
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'rules'}
          className={`page-tab${tab === 'rules' ? ' is-active' : ''}`}
          onClick={() => setTab('rules')}
        >
          Règles &amp; simulateur
        </button>
      </div>

      {tab === 'rules' && (
        <div className="page-body" role="tabpanel">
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
            {scoring ? (
              <>
                <p className="rules-formula">
                  <code>{scoring.formula}</code>
                </p>
                <div className="weight-row">
                  <div className="weight-meta">
                    <span>Poids points</span>
                    <strong>{(scoring.weightPoints * 100).toFixed(0)} %</strong>
                  </div>
                  <div className="weight-track">
                    <div className="weight-fill" style={{ width: `${scoring.weightPoints * 100}%` }} />
                  </div>
                </div>
                <div className="weight-row">
                  <div className="weight-meta">
                    <span>Poids calendrier</span>
                    <strong>{(scoring.weightCalendar * 100).toFixed(0)} %</strong>
                  </div>
                  <div className="weight-track">
                    <div className="weight-fill" style={{ width: `${scoring.weightCalendar * 100}%` }} />
                  </div>
                </div>
                <div className="weight-row">
                  <div className="weight-meta">
                    <span>Poids liquidité</span>
                    <strong>{(scoring.weightLiquidity * 100).toFixed(0)} %</strong>
                  </div>
                  <div className="weight-track">
                    <div className="weight-fill" style={{ width: `${scoring.weightLiquidity * 100}%` }} />
                  </div>
                </div>
                <div className="metric-row" style={{ marginTop: '0.75rem' }}>
                  <span className="metric-label">Seuils points</span>
                  <span className="metric-value">
                    {scoring.pointsThresholdLow} → {scoring.pointsThresholdHigh}
                  </span>
                </div>
                <div className="metric-row">
                  <span className="metric-label">Boost vernaculaire</span>
                  <span className="metric-value">
                    ×{scoring.vernacularBoost} ({scoring.vernacularLanguages.join(', ')})
                  </span>
                </div>
              </>
            ) : (
              !scoringError && <p className="dash-empty">Chargement de la config…</p>
            )}
            {events.length > 0 && (
              <p className="sim-note" style={{ marginTop: '0.75rem' }}>
                Événements actifs CM : {events.map(e => e.eventName).join(', ')}
              </p>
            )}
          </section>

          <section className="panel dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Simulateur de profil</h2>
              <span className="dash-panel-meta">Calcul local</span>
            </div>
            <p className="panel-subtitle">
              Ajustez points, événement et langue — le score SI(t) se met à jour sans appeler l&apos;API.
            </p>
            <div className="field">
              <label htmlFor="sim-pts">
                Points disponibles&nbsp;
                <span className="field-value">{simPoints.toLocaleString()}</span>
              </label>
              <input
                id="sim-pts"
                type="range"
                min={0}
                max={2000}
                step={25}
                className="range-input"
                value={simPoints}
                onChange={e => setSimPoints(+e.target.value)}
              />
            </div>
            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="sim-ev">Événement culturel</label>
                <select
                  id="sim-ev"
                  className="input"
                  value={simEvent}
                  onChange={e => setSimEvent(e.target.value)}
                >
                  <option value="NONE">Aucun</option>
                  {Object.entries(EVENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
                <label htmlFor="sim-lang">Langue</label>
                <select
                  id="sim-lang"
                  className="input"
                  value={simLang}
                  onChange={e => setSimLang(e.target.value as LanguageCode)}
                >
                  {LANGUAGES.map(l => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <ScoreGauge score={sim.score} />
            <div className="result-kpi-strip" style={{ marginTop: '0.75rem' }}>
              <div className="result-kpi">
                <span>Points</span>
                <strong>{(sim.pointsF * 100).toFixed(0)} %</strong>
              </div>
              <div className="result-kpi">
                <span>Calendrier</span>
                <strong>{(sim.calF * 100).toFixed(0)} %</strong>
              </div>
              <div className="result-kpi">
                <span>Liquidité</span>
                <strong>{(sim.liqF * 100).toFixed(0)} %</strong>
              </div>
              <div className="result-kpi">
                <span>Boost</span>
                <strong>×{sim.boost.toFixed(1)}</strong>
              </div>
            </div>
            <p className="sim-note">
              Score simulé <strong>{sim.score.toFixed(2)}</strong> — miroir du ScoreEngine backend.
              Passez à l&apos;onglet Génération pour un message réel.
            </p>
            <button type="button" className="btn btn-primary w-full" onClick={() => {
              setForm(f => ({
                ...f,
                availablePoints: simPoints,
                languageCode: simLang,
                userUuid: generateUUID(),
              }))
              setTab('generate')
              toast('Profil transféré vers Génération', 'info')
            }}>
              Utiliser ce profil pour générer
            </button>
          </section>

          <section className="panel dash-panel" style={{ gridColumn: '1 / -1' }}>
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Presets par secteur</h2>
            </div>
            <div className="table-scroll">
              <table className="sector-table">
                <thead>
                  <tr>
                    <th>Secteur</th>
                    <th>Canaux typiques</th>
                    <th>Conseil opérateur</th>
                  </tr>
                </thead>
                <tbody>
                  {SECTOR_RULES.map(r => (
                    <tr key={r.sector}>
                      <td className="sector-name">{sectorLabel(r.sector)}</td>
                      <td>
                        <div className="channel-badges">
                          {r.channels.map(c => (
                            <span key={c} className="pill pill-ok">{channelLabel(c)}</span>
                          ))}
                        </div>
                      </td>
                      <td className="sector-desc">{r.tip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel form-card dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Presets opérateur</h2>
              <span className="dash-panel-meta">localStorage</span>
            </div>
            <form onSubmit={handleSavePresets} noValidate>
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
                <button type="button" className="btn btn-ghost" onClick={handleResetPresets}>
                  Réinitialiser
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {tab === 'generate' && (
        <div className="page-body" role="tabpanel">
          <section className="panel form-card dash-panel" style={{ gridColumn: '1 / -1' }}>
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Pipeline opérateur</h2>
              <span className="dash-panel-meta">Profil → Contexte → Canaux → Génération → Contrôle</span>
            </div>
            <WorkflowSteps
              current={workflowCurrent}
              completedThrough={workflowDone}
              steps={[
                { id: 'profil', label: 'Profil', hint: 'UUID Zero-PII' },
                { id: 'contexte', label: 'Contexte', hint: 'Secteur / langue' },
                { id: 'canaux', label: 'Canaux', hint: 'SMS · WA · Push' },
                { id: 'gen', label: 'Génération', hint: 'SI(t) + message' },
                { id: 'ctrl', label: 'Contrôle', hint: 'Guardrails' },
              ]}
            />
          </section>

          <section className="panel form-card dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Parcours de génération</h2>
              <span className="dash-panel-meta">POST /api/v1/incentive</span>
            </div>

            <div className="scenario-row" aria-label="Scénarios prêts">
              {SCENARIOS.map(s => (
                <button
                  key={s.id}
                  type="button"
                  className="filter-chip"
                  onClick={() => applyScenario(s)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <form onSubmit={e => void handleGenerate(e)} noValidate>
              <div className="step-block">
                <div className="step-head">
                  <span className="step-num">1</span>
                  <h3 className="step-title">Profil client (Zero-PII)</h3>
                  <span className="step-sub">UUID anonyme</span>
                </div>
                <div className="field">
                  <label htmlFor="uuid">UUID utilisateur</label>
                  <div className="field-row">
                    <input
                      id="uuid"
                      type="text"
                      readOnly
                      value={form.userUuid}
                      className="input input-mono"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setForm(f => ({ ...f, userUuid: generateUUID() }))
                        setResult(null)
                        setGuard(null)
                      }}
                    >
                      Nouveau
                    </button>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="points">
                    Points&nbsp;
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
                </div>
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
                        <option key={s} value={s}>{sexLabel(s)}</option>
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
                        <option key={a} value={a}>{ageBucketLabel(a)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <span className="field-hint">
                  Buckets Zero-PII — pilotent la civilité ([CIVILITE]) et le registre, et modulent le
                  score SI(t). « Non précisé » = neutre.
                </span>
                <div className="field" style={{ marginTop: '0.75rem' }}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!form.tontineMember}
                      onChange={e =>
                        setForm(f => ({
                          ...f,
                          tontineMember: e.target.checked,
                          tontinePhase: e.target.checked ? (f.tontinePhase ?? 'COTISATION') : undefined,
                          tontineFreq: e.target.checked ? (f.tontineFreq ?? 'HEBDO') : undefined,
                        }))
                      }
                    />
                    {' '}Membre tontine (Zero-PII)
                  </label>
                </div>
                {form.tontineMember && (
                  <div className="field-row gap-md">
                    <div className="field flex-1">
                      <label htmlFor="tontinePhase">Phase</label>
                      <select
                        id="tontinePhase"
                        className="input"
                        value={form.tontinePhase ?? 'NEUTRE'}
                        onChange={e =>
                          setForm(f => ({ ...f, tontinePhase: e.target.value as TontinePhase }))
                        }
                      >
                        {TONTINE_PHASES.map(p => (
                          <option key={p} value={p}>{TONTINE_PHASE_LABELS[p]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="tontineFreq">Fréquence</label>
                      <select
                        id="tontineFreq"
                        className="input"
                        value={form.tontineFreq ?? 'HEBDO'}
                        onChange={e =>
                          setForm(f => ({ ...f, tontineFreq: e.target.value as TontineFreq }))
                        }
                      >
                        {TONTINE_FREQS.map(p => (
                          <option key={p} value={p}>{TONTINE_FREQ_LABELS[p]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="daysToNextTontine">Jours → cotisation</label>
                      <input
                        id="daysToNextTontine"
                        type="number"
                        className="input"
                        min={0}
                        max={14}
                        value={form.daysToNextTontine ?? 0}
                        onChange={e =>
                          setForm(f => ({ ...f, daysToNextTontine: +e.target.value }))
                        }
                      />
                    </div>
                  </div>
                )}
                <div className="field" style={{ marginTop: '1rem' }}>
                  <span className="field-hint" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    Signaux étendus (Zero-PII) — buckets, jamais de montants FCFA ni compteurs exacts obligatoires.
                  </span>
                  <div className="field-row gap-md">
                    <div className="field flex-1">
                      <label htmlFor="persona">Persona</label>
                      <select
                        id="persona"
                        className="input"
                        value={form.persona ?? 'NA'}
                        onChange={e =>
                          setForm(f => ({ ...f, persona: e.target.value as Persona }))
                        }
                      >
                        {PERSONAS.map(p => (
                          <option key={p} value={p}>{PERSONA_LABELS[p]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="pastPurchasesBucket">Achats passés</label>
                      <select
                        id="pastPurchasesBucket"
                        className="input"
                        value={form.pastPurchasesBucket ?? ''}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            pastPurchasesBucket: (e.target.value || undefined) as
                              | PastPurchasesBucket
                              | undefined,
                          }))
                        }
                      >
                        <option value="">—</option>
                        {PAST_PURCHASES_BUCKETS.map(b => (
                          <option key={b} value={b}>{PAST_PURCHASES_LABELS[b]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="avgBasketTier">Panier moyen</label>
                      <select
                        id="avgBasketTier"
                        className="input"
                        value={form.avgBasketTier ?? ''}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            avgBasketTier: (e.target.value || undefined) as AvgBasketTier | undefined,
                          }))
                        }
                      >
                        <option value="">—</option>
                        {AVG_BASKET_TIERS.map(t => (
                          <option key={t} value={t}>{AVG_BASKET_LABELS[t]}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field-row gap-md" style={{ marginTop: '0.5rem' }}>
                    <div className="field flex-1">
                      <label htmlFor="timeOfDayBucket">Moment de la journée</label>
                      <select
                        id="timeOfDayBucket"
                        className="input"
                        value={form.timeOfDayBucket ?? ''}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            timeOfDayBucket: (e.target.value || undefined) as
                              | TimeOfDayBucket
                              | undefined,
                          }))
                        }
                      >
                        <option value="">—</option>
                        {TIME_OF_DAY_BUCKETS.map(t => (
                          <option key={t} value={t}>{TIME_OF_DAY_LABELS[t]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="rewardTypePreference">Préf. récompense</label>
                      <select
                        id="rewardTypePreference"
                        className="input"
                        value={form.rewardTypePreference ?? 'NA'}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            rewardTypePreference: e.target.value as RewardTypePreference,
                          }))
                        }
                      >
                        {REWARD_TYPE_PREFERENCES.map(r => (
                          <option key={r} value={r}>{REWARD_TYPE_LABELS[r]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="availabilityWindow">Disponibilité</label>
                      <select
                        id="availabilityWindow"
                        className="input"
                        value={form.availabilityWindow ?? ''}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            availabilityWindow: (e.target.value || undefined) as
                              | AvailabilityWindow
                              | undefined,
                          }))
                        }
                      >
                        <option value="">—</option>
                        {AVAILABILITY_WINDOWS.map(a => (
                          <option key={a} value={a}>{AVAILABILITY_LABELS[a]}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field-row gap-md" style={{ marginTop: '0.5rem' }}>
                    <div className="field flex-1">
                      <label htmlFor="deviceType">Appareil</label>
                      <select
                        id="deviceType"
                        className="input"
                        value={form.deviceType ?? 'NA'}
                        onChange={e =>
                          setForm(f => ({ ...f, deviceType: e.target.value as DeviceType }))
                        }
                      >
                        {DEVICE_TYPES.map(d => (
                          <option key={d} value={d}>{DEVICE_TYPE_LABELS[d]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field flex-1">
                      <label htmlFor="daysSinceLastRedeem">Jours depuis dernière redemption</label>
                      <input
                        id="daysSinceLastRedeem"
                        type="number"
                        className="input"
                        min={0}
                        max={365}
                        placeholder="optionnel"
                        value={form.daysSinceLastRedeem ?? ''}
                        onChange={e =>
                          setForm(f => ({
                            ...f,
                            daysSinceLastRedeem:
                              e.target.value === '' ? null : Math.min(365, Math.max(0, +e.target.value)),
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="step-block">
                <div className="step-head">
                  <span className="step-num">2</span>
                  <h3 className="step-title">Contexte</h3>
                  <span className="step-sub">Secteurs · langue · région</span>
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
                        <option key={s} value={s}>{sectorLabel(s)}</option>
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
                        <option key={s} value={s}>{sectorLabel(s)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <span className="field-label-text">Langue</span>
                  <div className="lang-chip-row" role="group">
                    {LANGUAGES.map(l => (
                      <button
                        key={l.code}
                        type="button"
                        className={`lang-chip${form.languageCode === l.code ? ' is-active' : ''}`}
                        onClick={() => setForm(f => ({ ...f, languageCode: l.code }))}
                      >
                        {l.label}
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
              </div>

              <div className="step-block">
                <div className="step-head">
                  <span className="step-num">3</span>
                  <h3 className="step-title">Canaux</h3>
                </div>
                <fieldset className="field channel-fieldset">
                  <legend>Diffusion</legend>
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
                </fieldset>
              </div>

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
              <h2 className="dash-panel-title">Résultat &amp; aperçu SMS</h2>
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
                <p>Génération de l&apos;incitation…</p>
              </div>
            )}

            {!result && !error && !loading && (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden>◇</span>
                <p>Choisissez un scénario ou lancez la génération</p>
                <p className="empty-hint">
                  Le message s&apos;affiche dans une maquette téléphone avec compteur SMS.
                </p>
              </div>
            )}

            {result && (
              <div className="result-content result-reveal">
                <div className="phone-mock" aria-label="Aperçu SMS">
                  <div className="phone-mock-notch" />
                  <div className="phone-mock-header">
                    <span className="phone-mock-avatar">LS</span>
                    <div className="phone-mock-title">
                      <strong>LoyaltySwitch</strong>
                      <span>{channelLabel((form.channels ?? ['SMS'])[0])}</span>
                    </div>
                  </div>
                  <div className="phone-mock-bubble">
                    {previewText}
                    <span className="phone-mock-time">maintenant</span>
                  </div>
                </div>
                <div className="sms-counter">
                  <span>
                    Caractères&nbsp;
                    <strong className={sms.over ? 'is-over' : ''}>{sms.chars}</strong>/160
                  </span>
                  <span>
                    Segments&nbsp;<strong>{sms.segments}</strong>
                  </span>
                </div>

                <div className="result-kpi-strip" aria-label="Indicateurs">
                  <div className="result-kpi">
                    <span>Score SI(t)</span>
                    <strong>{result.incentiveScore.toFixed(2)}</strong>
                  </div>
                  {result.ruleScore != null && (
                    <div className="result-kpi">
                      <span>Règles</span>
                      <strong>{result.ruleScore.toFixed(2)}</strong>
                    </div>
                  )}
                  {result.mlScore != null && (
                    <div className="result-kpi">
                      <span>ML</span>
                      <strong>{result.mlScore.toFixed(2)}</strong>
                    </div>
                  )}
                  <div className="result-kpi">
                    <span>Latence</span>
                    <strong className={result.processingTimeMs < 200 ? 'text-success' : 'text-warning'}>
                      {result.processingTimeMs} ms
                    </strong>
                  </div>
                  <div className="result-kpi">
                    <span>Ton</span>
                    <strong><ToneBadge tone={result.detectedTone} /></strong>
                  </div>
                  <div className="result-kpi">
                    <span>Canaux</span>
                    <strong>
                      {sentOk}/{deliveries.length || 0}
                      {failed > 0 ? ` · ${failed} échec` : ''}
                    </strong>
                  </div>
                </div>
                {result.propensityModel && (
                  <p className="field-hint">
                    Modèle propension&nbsp;: {result.propensityModel}
                    {result.blendAlpha != null ? ` · α=${result.blendAlpha}` : ''}
                  </p>
                )}

                <div className="result-template">
                  <div className="result-template-label">
                    Template Zero-PII
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(result.messageTemplate)
                          .then(() => toast('Template copié', 'info'))
                          .catch(() => toast('Copie impossible', 'error'))
                      }}
                    >
                      Copier
                    </button>
                  </div>
                  <blockquote className="result-template-text">{result.messageTemplate}</blockquote>
                </div>

                <div className="placeholder-row">
                  <span className="metric-label">Variables</span>
                  <div className="placeholder-pills">
                    {PLACEHOLDERS.map(p => (
                      <code key={p} className="placeholder-pill">{p}</code>
                    ))}
                  </div>
                </div>

                <ScoreGauge score={result.incentiveScore} />

                {result.activeEventType && (
                  <div className="metric-row">
                    <span className="metric-label">Événement actif</span>
                    <span className="metric-value">{eventLabel(result.activeEventType)}</span>
                  </div>
                )}

                <div className="metric-row">
                  <span className="metric-label">Guardrails / PII</span>
                  <span className="metric-value">
                    {guardLoading
                      ? 'Vérification…'
                      : guard
                        ? (
                          <span className={`dash-svc-badge ${guard.blocked ? 'is-warn' : 'is-ok'}`}>
                            {guard.blocked ? `Blocage · ${guard.reason ?? 'intervention'}` : 'Template OK'}
                          </span>
                          )
                        : '—'}
                  </span>
                </div>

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
                          {d.detail && <p className="delivery-detail">{d.detail}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-ghost w-full"
                  disabled={loading}
                  onClick={() => void handleGenerate()}
                >
                  Régénérer avec les mêmes paramètres
                </button>
              </div>
            )}
          </section>

          {history.length > 0 && (
            <section className="panel dash-panel" style={{ gridColumn: '1 / -1' }}>
              <div className="dash-panel-head">
                <h2 className="dash-panel-title">Historique de session</h2>
                <span className="dash-panel-meta">{history.length} génération(s)</span>
              </div>
              <ul className="pastel-list" style={{ gap: '0.55rem' }}>
                {historyPager.pageItems.map(h => (
                  <li key={h.id} className="item-card" style={{ padding: '0.75rem 1rem' }}>
                    <div className="item-card-main">
                      <div className="item-card-title" style={{ fontSize: '0.9rem' }}>
                        {h.result.detectedTone}
                        <span className="status-badge status-badge--violet">
                          SI {h.result.incentiveScore.toFixed(2)}
                        </span>
                        <span className="status-badge status-badge--blue">
                          {h.result.processingTimeMs} ms
                        </span>
                      </div>
                      <div className="item-card-meta">
                        <span>{sectorLabel(h.form.targetSector)}</span>
                        <span>{h.form.languageCode}</span>
                        <span>{new Date(h.at).toLocaleTimeString('fr-FR')}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {h.result.messageTemplate.slice(0, 100)}
                        {h.result.messageTemplate.length > 100 ? '…' : ''}
                      </p>
                    </div>
                    <div className="item-card-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => reloadFromHistory(h)}
                      >
                        Recharger
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <Pagination
                page={historyPager.page}
                pageCount={historyPager.pageCount}
                total={historyPager.total}
                from={historyPager.from}
                to={historyPager.to}
                pageSize={historyPager.pageSize}
                canPrev={historyPager.canPrev}
                canNext={historyPager.canNext}
                onPage={historyPager.setPage}
                onPrev={historyPager.prev}
                onNext={historyPager.next}
                itemLabel="génération(s)"
              />
            </section>
          )}
        </div>
      )}
    </div>
  )
}
