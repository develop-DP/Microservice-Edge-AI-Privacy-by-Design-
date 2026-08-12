import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  checkGuardrail,
  fetchChannelConfig,
  fetchIncentivePresets,
  fetchNacamCatalog,
  fetchScoringConfig,
  generateIncentive,
  saveIncentivePresets,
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
  CULTURAL_AREAS,
  EDGEIA_NACAM_SECTION,
} from '@/constants/options'

import {
  DEFAULT_INCENTIVE_PRESET,
  defaultsFromPresetDto,
  defaultsToPresetPayload,
  formFromDefaults,
  loadIncentiveDefaults,
  presetSourceLabel,
  saveIncentiveDefaults,
  type IncentiveDefaults,
  type PresetSource,
} from '@/utils/incentiveDefaults'
import { generateUUID } from '@/utils/uuid'
import { appendAudit } from '@/utils/auditLog'
import { simulateScore as simulateScoreUtil, type SimEventType } from '@/utils/scoreSimulator'
import { useCulturalEventsStore } from '@/store/culturalEventsStore'
import ToneBadge from '@/components/ToneBadge'
import ScoreGauge from '@/components/ScoreGauge'
import Pagination from '@/components/Pagination'
import WorkflowSteps from '@/components/WorkflowSteps'
import BatchIncentiveModal, {
  type BatchHistorySuccess,
} from '@/components/BatchIncentiveModal'
import IncentiveWizardModal, {
  type GenerationMode,
} from '@/components/IncentiveWizardModal'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/components/Toast'
import { useNotifications } from '@/components/NotificationStore'
import { IconSpark, IconUpload } from '@/components/icons'
import type {
  AgeBucket,
  AvailabilityWindow,
  AvgBasketTier,
  Channel,
  ChannelConfigResponse,
  DeviceType,
  GuardrailCheckResponse,
  IncentiveRequest,
  IncentiveResponse,
  LanguageCode,
  PastPurchasesBucket,
  Persona,
  RewardTypePreference,
  NacamCatalogResponse,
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
      channels: ['SMS'],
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
      channels: ['SMS'],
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
  {
    id: 'education-rentree',
    label: 'Éducation · rentrée',
    form: {
      sourceSector: 'BANKING',
      targetSector: 'EDUCATION',
      availablePoints: 420,
      languageCode: 'fr',
      region: 'CM',
      channels: ['SMS', 'PUSH'],
      abstractMetadata: { liquiditySelfReport: 2 },
    },
  },
  {
    id: 'hospitality-diaspora',
    label: 'Hôtellerie · retour diaspora',
    form: {
      sourceSector: 'TELCO',
      targetSector: 'HOSPITALITY',
      availablePoints: 700,
      languageCode: 'camfranglais',
      region: 'CM',
      channels: ['WHATSAPP'],
      abstractMetadata: { liquiditySelfReport: 4 },
    },
  },
  {
    id: 'funeral-unexpected',
    label: 'Deuil imprévu · ton empathique',
    form: {
      sourceSector: 'TELCO',
      targetSector: 'TELCO',
      availablePoints: 400,
      languageCode: 'fr',
      region: 'CM',
      channels: ['SMS', 'PUSH'],
      situationalEvent: 'FUNERAL',
      abstractMetadata: { liquiditySelfReport: 2 },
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
  options?: { liquiditySelfReport?: number | null },
): { score: number; pointsF: number; calF: number; liqF: number; boost: number } {
  const breakdown = simulateScoreUtil(
    points,
    language,
    (eventType === 'NONE' ? 'NONE' : eventType) as SimEventType,
    scoring,
    {
      liquiditySelfReport: options?.liquiditySelfReport ?? null,
    },
  )
  return {
    score: breakdown.score,
    pointsF: breakdown.pointsFactor,
    calF: breakdown.calendarFactor,
    liqF: breakdown.liquidityFactor,
    boost: breakdown.linguisticBoost,
  }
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
  const allEvents = useCulturalEventsStore(s => s.events)
  const refreshActive = useCulturalEventsStore(s => s.refreshActive)
  const events = useMemo(
    () => allEvents.filter(e => e.activeToday && e.region === 'CM'),
    [allEvents],
  )
  const [defaults, setDefaults] = useState<IncentiveDefaults>(() => loadIncentiveDefaults())
  const [presetSource, setPresetSource] = useState<PresetSource>(() =>
    localStorage.getItem('ls_incentive_defaults') ? 'local-cache' : 'default',
  )
  const [presetSyncing, setPresetSyncing] = useState(false)
  const [channelConfig, setChannelConfig] = useState<ChannelConfigResponse | null>(null)
  const [nacam, setNacam] = useState<NacamCatalogResponse | null>(null)
  const [saved, setSaved] = useState(false)

  const [simPoints, setSimPoints] = useState(500)
  const [simEvent, setSimEvent] = useState('PAYDAY')
  const [simLang, setSimLang] = useState<LanguageCode>('fr')

  const [form, setForm] = useState<IncentiveRequest>(() => formFromDefaults())
  const [result, setResult] = useState<IncentiveResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadElapsedSec, setLoadElapsedSec] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [guard, setGuard] = useState<GuardrailCheckResponse | null>(null)
  const [guardLoading, setGuardLoading] = useState(false)
  /** Étape active du wizard avancé (0=profil, 1=contexte, 2=résultats). */
  const [genStep, setGenStep] = useState(0)
  /** Scénario sélectionné (null = presets opérateur). */
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null)
  /** Accordion options avancées ouvert. */
  const [advancedOpen, setAdvancedOpen] = useState(false)
  /** Modal traitement par lot (CSV / saisie manuelle). */
  const [batchOpen, setBatchOpen] = useState(false)
  /** Modal d’entrée : automatique / manuelle / import. */
  const [modePickerOpen, setModePickerOpen] = useState(false)
  /** Valeur locale du slider points — évite un re-render complet à chaque tick. */
  const [pointsDraft, setPointsDraft] = useState(() => form.availablePoints)
  const loadTimerRef = useRef<number | null>(null)
  const generateBtnRef = useRef<HTMLButtonElement | null>(null)
  const { pushNotif } = useNotifications()

  useEffect(() => {
    setPointsDraft(form.availablePoints)
  }, [form.availablePoints])

  useEffect(() => {
    if (!loading) {
      if (loadTimerRef.current != null) {
        window.clearInterval(loadTimerRef.current)
        loadTimerRef.current = null
      }
      setLoadElapsedSec(0)
      return
    }
    setLoadElapsedSec(0)
    loadTimerRef.current = window.setInterval(() => {
      setLoadElapsedSec(s => s + 1)
    }, 1000)
    return () => {
      if (loadTimerRef.current != null) {
        window.clearInterval(loadTimerRef.current)
        loadTimerRef.current = null
      }
    }
  }, [loading])

  useEffect(() => {
    fetchScoringConfig()
      .then(setScoring)
      .catch(err =>
        setScoringError(err instanceof Error ? err.message : 'Config scoring inaccessible'),
      )
    void refreshActive('CM')
    fetchChannelConfig()
      .then(setChannelConfig)
      .catch(() => setChannelConfig(null))
    fetchNacamCatalog()
      .then(setNacam)
      .catch(() => setNacam(null))
    setPresetSyncing(true)
    fetchIncentivePresets()
      .then(dto => {
        const next = defaultsFromPresetDto(dto)
        setDefaults(next)
        saveIncentiveDefaults(next)
        setPresetSource('server')
      })
      .catch(() => {
        setPresetSource(
          localStorage.getItem('ls_incentive_defaults') ? 'local-cache' : 'default',
        )
      })
      .finally(() => setPresetSyncing(false))
  }, [refreshActive])

  function patchForm(patch: Partial<IncentiveRequest>) {
    startTransition(() => {
      setForm(f => ({ ...f, ...patch }))
      setSelectedScenarioId(null)
    })
  }

  const sim = useMemo(
    () => simulateScore(simPoints, simEvent, simLang, scoring),
    [simPoints, simEvent, simLang, scoring],
  )

  const previewText = result
    ? renderPreview(result.messageTemplate, pointsDraft, form.targetSector, form.sex ?? 'NA')
    : ''
  const sms = smsStats(previewText || result?.messageTemplate || '')

  function setTab(next: TabId) {
    // `generation` pour compat. avec les redirections App.tsx / liens Events
    setParams(next === 'rules' ? { tab: 'rules' } : { tab: 'generation' }, { replace: true })
  }

  function syncFormFromDefaults(d: IncentiveDefaults, keepUuid?: string) {
    const next: IncentiveRequest = {
      userUuid: keepUuid ?? generateUUID(),
      sourceSector: d.sourceSector,
      targetSector: d.targetSector,
      availablePoints: d.availablePoints,
      languageCode: d.languageCode,
      region: d.region,
      channels: [...d.channels],
      sex: d.sex,
      ageBucket: d.ageBucket,
      fastMode: d.fastMode,
      skipRag: d.fastMode ? true : d.skipRag,
      temperature: d.temperature ?? 0.4,
    }
    setForm(next)
    setPointsDraft(d.availablePoints)
    return next
  }

  async function handleSavePresets(e: React.FormEvent) {
    e.preventDefault()
    const toSave: IncentiveDefaults = {
      ...defaults,
      skipRag: defaults.fastMode ? true : !!defaults.skipRag,
      fastMode: !!defaults.fastMode,
      temperature: defaults.temperature ?? 0.4,
    }
    setDefaults(toSave)
    saveIncentiveDefaults(toSave)
    syncFormFromDefaults(toSave, form.userUuid)
    setSelectedScenarioId(null)
    setPresetSyncing(true)
    try {
      const savedDto = await saveIncentivePresets(defaultsToPresetPayload(toSave))
      const fromServer = defaultsFromPresetDto(savedDto)
      setDefaults(fromServer)
      saveIncentiveDefaults(fromServer)
      setPresetSource('server')
      appendAudit('system', 'Presets serveur enregistrés', {
        source: fromServer.sourceSector,
        target: fromServer.targetSector,
        fastMode: fromServer.fastMode,
      })
      toast('Presets serveur enregistrés')
    } catch (err) {
      setPresetSource('local-cache')
      appendAudit('system', 'Presets enregistrés en cache local (serveur indisponible)', {
        source: toSave.sourceSector,
        target: toSave.targetSector,
      })
      toast(
        err instanceof Error
          ? `Serveur indisponible — cache local : ${err.message}`
          : 'Serveur indisponible — presets en cache local',
        'info',
      )
    } finally {
      setPresetSyncing(false)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
    }
  }

  async function handleResetPresets() {
    const reset = { ...DEFAULT_INCENTIVE_PRESET }
    setDefaults(reset)
    saveIncentiveDefaults(reset)
    syncFormFromDefaults(reset, form.userUuid)
    setSelectedScenarioId(null)
    setPresetSyncing(true)
    try {
      const savedDto = await saveIncentivePresets(defaultsToPresetPayload(reset))
      const fromServer = defaultsFromPresetDto(savedDto)
      setDefaults(fromServer)
      saveIncentiveDefaults(fromServer)
      setPresetSource('server')
      appendAudit('system', 'Presets serveur réinitialisés')
      toast('Presets serveur réinitialisés', 'info')
    } catch {
      setPresetSource('local-cache')
      appendAudit('system', 'Presets réinitialisés (cache local)')
      toast('Presets réinitialisés (cache local)', 'info')
    } finally {
      setPresetSyncing(false)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
    }
  }

  function applyScenario(s: Scenario) {
    startTransition(() => {
      setForm(f => {
        const next = {
          ...f,
          situationalEvent: null,
          userUuid: generateUUID(),
          ...s.form,
          channels: s.form.channels ? [...s.form.channels] : f.channels,
          skipRag: true,
          fastMode: true,
        }
        setPointsDraft(next.availablePoints)
        return next
      })
      setResult(null)
      setGuard(null)
      setError(null)
      setSelectedScenarioId(s.id)
      setGenStep(2)
      setAdvancedOpen(false)
    })
    toast(`Scénario « ${s.label} » prêt — cliquez Générer`, 'info')
    window.requestAnimationFrame(() => generateBtnRef.current?.focus())
  }

  async function runGenerate(payloadForm: IncentiveRequest) {
    if (loading) return
    setLoading(true)
    setError(null)
    setGuard(null)
    try {
      const payload: IncentiveRequest = {
        ...payloadForm,
        availablePoints: payloadForm.availablePoints,
        channels: payloadForm.channels?.length ? payloadForm.channels : ['PUSH'],
        skipRag: payloadForm.fastMode ? true : !!payloadForm.skipRag,
        fastMode: !!payloadForm.fastMode,
        temperature:
          typeof payloadForm.temperature === 'number'
            ? Math.max(0, Math.min(1.5, payloadForm.temperature))
            : 0.4,
        nacamSection: payloadForm.nacamSection || null,
      }
      const resp = await generateIncentive(payload)
      setResult(resp)
      setHistory(h =>
        [
          {
            id: `${Date.now()}`,
            at: new Date().toISOString(),
            form: { ...payload, channels: [...(payload.channels ?? [])] },
            result: resp,
          },
          ...h,
        ].slice(0, 12),
      )
      appendAudit('incentive', `Incitation ${resp.detectedTone} · ${resp.processingTimeMs} ms`, {
        uuidPrefix: payload.userUuid.slice(0, 8),
        score: resp.incentiveScore,
        tone: resp.detectedTone,
        latencyMs: resp.processingTimeMs,
        channels: payload.channels,
        event: resp.activeEventType,
        fastMode: payload.fastMode,
        skipRag: payload.skipRag,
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
    } catch {
      pushNotif(
        'warn',
        'Relais Mode Secours (Règles)',
        'Le service SLM local est en pause ou a expiré. Bascule automatique sur le moteur de règles réactif.',
      )

      // Fallback local réactif (Mode secours)
      const fallbackTemplate = `[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en !`
      const primaryEvent = events[0]?.eventType ?? 'NONE'
      const sim = simulateScore(
        payloadForm.availablePoints,
        primaryEvent,
        payloadForm.languageCode,
        scoring,
        {
          liquiditySelfReport: payloadForm.abstractMetadata?.liquiditySelfReport ?? null,
        },
      )
      const fallbackResp: IncentiveResponse = {
        messageTemplate: fallbackTemplate,
        incentiveScore: sim.score,
        ruleScore: sim.score,
        mlScore: 0.5,
        blendAlpha: 0.3,
        propensityModel: 'rule-fallback',
        detectedTone: sim.score > 0.7 ? 'FESTIVE' : 'NEUTRAL',
        activeEventType: primaryEvent === 'NONE' ? null : primaryEvent,
        processingTimeMs: 15,
        channelDeliveries: (payloadForm.channels ?? ['PUSH']).map(ch => ({
          channel: ch,
          status: 'SENT',
          provider: 'local-simulator',
          trackingId: `ch_fb_${Math.random().toString(36).slice(2, 10)}`,
          detail: 'Généré localement via moteur de règles (Mode Secours)',
        })),
      }
      setResult(fallbackResp)
      toast('Mode Secours actif — message généré via règles', 'info')
    } finally {
      setLoading(false)
    }
  }

  async function handleGenerate(e?: React.FormEvent) {
    e?.preventDefault()
    await runGenerate({ ...form, availablePoints: pointsDraft })
  }

  /** 1-clic ops : recharge les presets serveur (fallback cache) puis génère. */
  async function handleGenerateWithPresets() {
    if (loading) return
    let d: IncentiveDefaults
    try {
      const dto = await fetchIncentivePresets()
      d = defaultsFromPresetDto(dto)
      setDefaults(d)
      saveIncentiveDefaults(d)
      setPresetSource('server')
    } catch {
      d = loadIncentiveDefaults()
      setDefaults(d)
      setPresetSource(
        localStorage.getItem('ls_incentive_defaults') ? 'local-cache' : 'default',
      )
    }
    const next = syncFormFromDefaults(d)
    setSelectedScenarioId(null)
    setResult(null)
    setGuard(null)
    setError(null)
    await runGenerate(next)
  }

  function reloadFromHistory(entry: HistoryEntry) {
    setForm({ ...entry.form, channels: [...(entry.form.channels ?? [])] })
    setPointsDraft(entry.form.availablePoints)
    setResult(entry.result)
    setGuard(null)
    setSelectedScenarioId(null)
    setGenStep(2)
    setAdvancedOpen(true)
    setTab('generate')
    toast('Génération rechargée', 'info')
  }

  function handleBatchComplete(successes: BatchHistorySuccess[]) {
    if (successes.length === 0) return
    const now = Date.now()
    const last = successes[successes.length - 1]
    setForm({ ...last.form, channels: [...(last.form.channels ?? [])] })
    setPointsDraft(last.form.availablePoints)
    setResult(last.result)
    setGuard(null)
    setSelectedScenarioId(null)
    setHistory(h =>
      [
        ...successes
          .map((s, i) => ({
            id: `${now}-batch-${i}`,
            at: new Date().toISOString(),
            form: { ...s.form, channels: [...(s.form.channels ?? [])] },
            result: s.result,
          }))
          .reverse(),
        ...h,
      ].slice(0, 12),
    )
    toast(`Lot terminé · ${successes.length} génération(s) ajoutée(s) à l’historique`)
  }

  function handleGenerationMode(mode: GenerationMode) {
    setTab('generate')
    if (mode === 'auto') {
      syncFormFromDefaults(defaults)
      setSelectedScenarioId(null)
      setAdvancedOpen(false)
      setGenStep(0)
      setResult(null)
      setGuard(null)
      setError(null)
      toast('Mode automatique — presets prêts', 'info')
      window.requestAnimationFrame(() => generateBtnRef.current?.focus())
      return
    }
    if (mode === 'manual') {
      setSelectedScenarioId(null)
      setAdvancedOpen(true)
      setGenStep(0)
      toast('Mode manuel — complétez le wizard', 'info')
      return
    }
    setBatchOpen(true)
  }

  const deliveries = result?.channelDeliveries ?? []
  const sentOk = deliveries.filter(d => d.status === 'SENT' || d.status === 'QUEUED').length
  const failed = deliveries.filter(d => d.status === 'FAILED').length

  const historyPager = usePagination(history, { pageSize: 6, resetKey: history[0]?.id })

  /** Étapes du wizard formulaire (0–2) déjà validées. */
  const wizardDone = useMemo(() => {
    if ((form.channels?.length ?? 0) > 0 && form.targetSector && form.languageCode && form.userUuid)
      return 2
    if (form.userUuid && form.targetSector && form.languageCode) return 1
    if (form.userUuid) return 0
    return -1
  }, [form.userUuid, form.targetSector, form.languageCode, form.channels])

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Opérations</p>
          <h1>Incitations</h1>
          <p className="page-subtitle">
            Presets → génération Zero-PII multi-canaux —{' '}
            <Link to="/events" className="chat-link">contexte culturel</Link>
            {' · '}
            <Link to="/mechanism?tab=guardrails" className="chat-link">guardrails</Link>
          </p>
        </div>
        <div className="dash-home-tools">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setTab('generate')
              setModePickerOpen(true)
            }}
          >
            <IconSpark size={15} />
            Nouvelle génération
          </button>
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
        <div className="page-body page-body--rules" role="tabpanel">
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

          <section className="panel dash-panel incentive-span-full">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Presets par secteur</h2>
              <span className="dash-panel-meta">Canaux &amp; conseils</span>
            </div>
            <div className="incentive-sector-grid">
              {SECTOR_RULES.map(r => (
                <article key={r.sector} className="incentive-sector-card">
                  <h3>{sectorLabel(r.sector)}</h3>
                  <div className="channel-badges">
                    {r.channels.map(c => (
                      <span key={c} className="pill pill-ok">{channelLabel(c)}</span>
                    ))}
                  </div>
                  <p>{r.tip}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="panel form-card dash-panel incentive-span-full rules-ops-unified">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Presets &amp; simulateur</h2>
              <span className="dash-panel-meta">
                {presetSyncing ? 'sync…' : presetSourceLabel(presetSource)}
              </span>
            </div>
            <p className="panel-subtitle">
              Paramètres opérateur pour « Générer avec mes presets », plus un score SI(t) local
              sans appeler l&apos;API.
            </p>

            <div className="rules-ops-block">
              <p className="incentive-ops-label">Simulateur de profil</p>
              <div className="incentive-fields">
                <div className="field field--full">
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
                <div className="field">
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
                <div className="field">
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
              <p className="rules-factor-label">Facteurs SI(t)</p>
              <div className="result-kpi-strip" aria-label="Facteurs de score">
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
                  <span>Boost ling.</span>
                  <strong>×{sim.boost.toFixed(1)}</strong>
                </div>
              </div>
              <p className="sim-note">
                Score simulé <strong>{sim.score.toFixed(2)}</strong> — miroir du ScoreEngine.
              </p>
              <button type="button" className="btn btn-primary w-full" onClick={() => {
                setForm(f => ({
                  ...f,
                  availablePoints: simPoints,
                  languageCode: simLang,
                  userUuid: generateUUID(),
                  fastMode: f.fastMode ?? true,
                  skipRag: f.fastMode !== false,
                }))
                setPointsDraft(simPoints)
                setSelectedScenarioId(null)
                setGenStep(0)
                setAdvancedOpen(false)
                setTab('generate')
                toast('Profil prêt — cliquez Générer', 'info')
                window.requestAnimationFrame(() => generateBtnRef.current?.focus())
              }}>
                Utiliser ce profil pour générer
              </button>
            </div>

            <div className="rules-ops-block">
              <p className="incentive-ops-label">Presets opérateur</p>
              {channelConfig && (
                <p className="field-hint" style={{ marginBottom: '0.65rem' }}>
                  Canaux : {channelConfig.mode}
                  {channelConfig.hint ? ` — ${channelConfig.hint}` : ''}
                </p>
              )}
              <form onSubmit={e => void handleSavePresets(e)} noValidate>
                <div className="incentive-fields">
                  <div className="field">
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
                  <div className="field">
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
                  <div className="field field--full">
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
                  <div className="field">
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
                  <div className="field">
                    <label htmlFor="r-reg">Aire culturelle</label>
                    <select
                      id="r-reg"
                      className="input"
                      value={defaults.region}
                      onChange={e => setDefaults(d => ({ ...d, region: e.target.value }))}
                    >
                      {CULTURAL_AREAS.map(a => (
                        <option key={a.code} value={a.code}>{a.label}</option>
                      ))}
                    </select>
                  </div>
                  <fieldset className="field field--full channel-fieldset">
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
                  <div className="field field--full">
                    <label className="toggle">
                      <input
                        type="checkbox"
                        checked={!!defaults.fastMode}
                        onChange={e => {
                          const on = e.target.checked
                          setDefaults(d => ({
                            ...d,
                            fastMode: on,
                            skipRag: on ? true : d.skipRag,
                          }))
                        }}
                      />
                      Mode rapide par défaut (recommandé CPU)
                    </label>
                  </div>
                  <div className="field field--full">
                    <label className="toggle">
                      <input
                        type="checkbox"
                        checked={!!defaults.skipRag || !!defaults.fastMode}
                        disabled={!!defaults.fastMode}
                        onChange={e => setDefaults(d => ({ ...d, skipRag: e.target.checked }))}
                      />
                      Skip RAG par défaut
                      {defaults.fastMode ? ' (inclus dans mode rapide)' : ''}
                    </label>
                  </div>
                  <div className="field field--full">
                    <label htmlFor="defaults-temp">
                      Température&nbsp;
                      <span className="field-value">{(defaults.temperature ?? 0.4).toFixed(1)}</span>
                    </label>
                    <input
                      id="defaults-temp"
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={defaults.temperature ?? 0.4}
                      onChange={e =>
                        setDefaults(d => ({ ...d, temperature: +e.target.value }))
                      }
                      className="range-input"
                    />
                    <div className="range-labels"><span>précis</span><span>créatif</span></div>
                  </div>
                </div>
                <div className="parcours-nav" style={{ borderTop: 'none', paddingTop: 'var(--space-2)' }}>
                  <button type="submit" className="btn btn-primary" disabled={presetSyncing}>
                    {saved
                      ? 'Enregistré'
                      : presetSyncing
                        ? 'Enregistrement…'
                        : 'Enregistrer les presets'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void handleResetPresets()}
                    disabled={presetSyncing}
                  >
                    Réinitialiser
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}

      {tab === 'generate' && (
        <div className="page-body page-body--incentives" role="tabpanel">
          <section className="panel form-card dash-panel parcours-panel incentive-ops">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Génération ops</h2>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setModePickerOpen(true)}
              >
                Changer de mode
              </button>
            </div>

            <div className="parcours-status" aria-live="polite">
              <span className={`parcours-status-pill${result ? ' is-ok' : loading ? ' is-pending' : ''}`}>
                {loading
                  ? `Génération… ${loadElapsedSec}s`
                  : result
                    ? 'Message généré'
                    : selectedScenarioId
                      ? 'Scénario prêt'
                      : 'Prêt · presets serveur'}
              </span>
              {result && (
                <span
                  className={`parcours-status-pill${
                    guardLoading
                      ? ' is-pending'
                      : guard
                        ? guard.blocked
                          ? ' is-warn'
                          : ' is-ok'
                        : ''
                  }`}
                >
                  {guardLoading
                    ? 'Contrôle…'
                    : guard
                      ? guard.blocked
                        ? 'Guardrails · blocage'
                        : 'Guardrails OK'
                      : 'Contrôle non vérifié'}
                </span>
              )}
              {form.fastMode && (
                <span className="parcours-status-pill is-ok" title="sans GGUF · templates few-shot locaux">
                  Mode déterministe (sans GGUF)
                </span>
              )}
              <span className="parcours-status-pill" title="Presets stockés sur cet appareil">
                Presets locaux
              </span>
            </div>

            <div className="incentive-ops-block">
              <p className="incentive-ops-label">Scénarios</p>
              <p className="incentive-ops-hint">
                Un clic charge le formulaire (mode rapide ON) — puis Générer.
              </p>
              <div className="scenario-row" aria-label="Scénarios prêts">
                {SCENARIOS.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    className={`filter-chip${selectedScenarioId === s.id ? ' is-active' : ''}`}
                    onClick={() => applyScenario(s)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="incentive-ops-cta">
              <button
                ref={generateBtnRef}
                type="button"
                className="btn btn-primary btn-lg"
                disabled={loading}
                aria-busy={loading}
                onClick={() => {
                  if (selectedScenarioId || advancedOpen) {
                    void handleGenerate()
                  } else {
                    void handleGenerateWithPresets()
                  }
                }}
              >
                {loading ? (
                  <>
                    <span className="spinner" aria-hidden />
                    Génération… {loadElapsedSec}s
                  </>
                ) : selectedScenarioId || advancedOpen ? (
                  'Générer'
                ) : (
                  'Générer avec mes presets'
                )}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={loading}
                onClick={() => setBatchOpen(true)}
              >
                <IconUpload size={15} />
                Importer un lot
              </button>
              <div className="incentive-ops-cta-alt">
                <p className="incentive-ops-hint">
                  {selectedScenarioId
                    ? 'Scénario actif — génération avec les paramètres affichés.'
                    : '1-clic : recharge les presets serveur (Règles) puis POST. Ou importez un CSV / saisie manuelle.'}
                </p>
                {(selectedScenarioId || advancedOpen) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={loading}
                    onClick={() => void handleGenerateWithPresets()}
                  >
                    Réappliquer presets
                  </button>
                )}
              </div>
            </div>

            <div className="incentive-preset-summary" aria-label="Résumé des paramètres actifs">
              <p className="incentive-ops-label">Paramètres actifs</p>
              <div className="incentive-preset-chips">
                <span className="incentive-preset-chip">
                  <strong>{sectorLabel(form.sourceSector)}</strong>
                  → {sectorLabel(form.targetSector)}
                </span>
                <span className="incentive-preset-chip">
                  <strong>{pointsDraft.toLocaleString()}</strong> pts
                </span>
                <span className="incentive-preset-chip">
                  {(LANGUAGES.find(l => l.code === form.languageCode)?.label) ?? form.languageCode}
                </span>
                <span className="incentive-preset-chip">{form.region ?? 'CM'}</span>
                {(form.channels ?? []).map(ch => (
                  <span key={ch} className="incentive-preset-chip">{channelLabel(ch)}</span>
                ))}
                {form.fastMode && (
                  <span className="incentive-preset-chip">
                    <strong>Fast</strong>
                  </span>
                )}
              </div>
              <div className="incentive-preset-foot">
                <span>Presets enregistrés sur cet appareil</span>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setTab('rules')}>
                  Modifier dans Règles →
                </button>
              </div>
            </div>

            <details
              className="parcours-more incentive-ops-advanced"
              open={advancedOpen}
              onToggle={e => setAdvancedOpen((e.target as HTMLDetailsElement).open)}
            >
              <summary>Options avancées — ajuster manuellement</summary>
              <div className="parcours-more-body">
                <WorkflowSteps
                  className="workflow-steps--wizard"
                  current={genStep}
                  completedThrough={wizardDone}
                  onStepClick={i => {
                    if (i <= 2) setGenStep(i)
                  }}
                  steps={[
                    { id: 'profil', label: 'Profil', hint: 'PbD · points' },
                    { id: 'contexte', label: 'Contexte & Langues', hint: 'Secteur · aire' },
                    { id: 'resultats', label: 'Résultats & Aperçu', hint: 'Canaux · SMS' },
                  ]}
                />

            <form className="parcours-form" onSubmit={e => void handleGenerate(e)} noValidate>
              <div className="parcours-wizard" key={genStep}>
                {genStep === 0 && (
                  <>
                    <h3 className="parcours-step-title">Profil client</h3>
                    <p className="parcours-step-hint">
                      Identifiant Zero-PII, solde points et signaux PbD.
                    </p>
                    <div className="incentive-fields">
                      <div className="field field--full">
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
                      <div className="field field--full">
                        <label htmlFor="points">
                          Points&nbsp;
                          <span className="field-value">{pointsDraft.toLocaleString()}</span>
                        </label>
                        <input
                          id="points"
                          type="range"
                          min={0}
                          max={5000}
                          step={50}
                          value={pointsDraft}
                          onChange={e => {
                            const v = +e.target.value
                            setPointsDraft(v)
                            startTransition(() => {
                              setForm(f => ({ ...f, availablePoints: v }))
                            })
                          }}
                          className="range-input"
                        />
                      </div>
                      <div className="field">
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
                      <div className="field">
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
                      <div className="field field--full">
                        <label className="toggle">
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
                          Membre tontine (Zero-PII)
                        </label>
                      </div>
                      {form.tontineMember && (
                        <>
                          <div className="field">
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
                          <div className="field">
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
                          <div className="field field--full">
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
                        </>
                      )}
                    </div>
                    <details className="parcours-more" open>
                      <summary>Signaux PbD</summary>
                      <div className="parcours-more-body">
                        <div className="incentive-fields">
                          <div className="field">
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
                          <div className="field">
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
                          <div className="field">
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
                          <div className="field">
                            <label htmlFor="timeOfDayBucket">Moment</label>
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
                          <div className="field">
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
                          <div className="field">
                            <label htmlFor="preferredLanguage">Langue préférée (PbD)</label>
                            <select
                              id="preferredLanguage"
                              className="input"
                              value={form.abstractMetadata?.preferredLanguage ?? ''}
                              onChange={e => {
                                const preferredLanguage = e.target.value || undefined
                                setForm(f => ({
                                  ...f,
                                  abstractMetadata: {
                                    ...f.abstractMetadata,
                                    preferredLanguage,
                                  },
                                  // Aligne le code langue pipeline si renseigné
                                  ...(preferredLanguage
                                    ? { languageCode: preferredLanguage as LanguageCode }
                                    : {}),
                                }))
                              }}
                            >
                              <option value="">—</option>
                              {LANGUAGES.map(l => (
                                <option key={l.code} value={l.code}>{l.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="culturalArea">Aire culturelle (PbD)</label>
                            <select
                              id="culturalArea"
                              className="input"
                              value={form.abstractMetadata?.culturalArea ?? ''}
                              onChange={e => {
                                const culturalArea = e.target.value || undefined
                                setForm(f => ({
                                  ...f,
                                  abstractMetadata: {
                                    ...f.abstractMetadata,
                                    culturalArea,
                                  },
                                }))
                              }}
                            >
                              <option value="">—</option>
                              {CULTURAL_AREAS.map(a => (
                                <option key={a.code} value={a.code}>{a.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="liquiditySelfReport">Liquidité ressentie (1–5)</label>
                            <select
                              id="liquiditySelfReport"
                              className="input"
                              value={form.abstractMetadata?.liquiditySelfReport ?? ''}
                              onChange={e => {
                                const raw = e.target.value
                                const liquiditySelfReport = raw
                                  ? (Number(raw) as 1 | 2 | 3 | 4 | 5)
                                  : undefined
                                setForm(f => ({
                                  ...f,
                                  abstractMetadata: {
                                    ...f.abstractMetadata,
                                    liquiditySelfReport,
                                  },
                                }))
                              }}
                            >
                              <option value="">— (calendrier seul)</option>
                              <option value={1}>1 — très tendu</option>
                              <option value={2}>2 — tendu</option>
                              <option value={3}>3 — neutre</option>
                              <option value={4}>4 — à l&apos;aise</option>
                              <option value={5}>5 — très à l&apos;aise</option>
                            </select>
                          </div>
                          <div className="field">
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
                          <div className="field">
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
                          <div className="field">
                            <label htmlFor="daysSinceLastRedeem">Jours depuis redemption</label>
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
                    </details>
                  </>
                )}

                {genStep === 1 && (
                  <>
                    <h3 className="parcours-step-title">Contexte &amp; Langues</h3>
                    <p className="parcours-step-hint">
                      Secteurs, langue et aire culturelle pour le message adapté.
                    </p>
                    <div className="incentive-fields">
                      <div className="field">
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
                      <div className="field">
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
                      <div className="field field--full">
                        <label htmlFor="nacamSection">Section NACAM (optionnel)</label>
                        <select
                          id="nacamSection"
                          className="input"
                          value={form.nacamSection ?? ''}
                          onChange={e =>
                            setForm(f => ({ ...f, nacamSection: e.target.value || null }))
                          }
                        >
                          <option value="">
                            Auto ({EDGEIA_NACAM_SECTION[form.targetSector]} depuis secteur cible)
                          </option>
                          {(nacam?.sections ?? []).map(s => (
                            <option key={s.section} value={s.section}>
                              {s.section} — {s.label}
                              {s.edgeiaSector ? ` → ${s.edgeiaSector}` : ' → null'}
                            </option>
                          ))}
                        </select>
                        <p className="field-hint">
                          Contexte qualité (prompt) — vide = dérivé du secteur cible ; hors mapping = null.
                          {' '}
                          <Link to="/nacam" className="chat-link">Référence catalogue INS</Link>
                        </p>
                        {(() => {
                          const key = form.nacamSection || EDGEIA_NACAM_SECTION[form.targetSector]
                          const sec = nacam?.sections.find(s => s.section === key)
                          if (!sec) return null
                          return (
                            <p className="field-hint">
                              {sec.nacamCodes ? `Codes ${sec.nacamCodes}. ` : ''}
                              Branches : {(sec.subsectors ?? []).slice(0, 2).join(' · ') || 'null'}
                              {sec.edgeiaSector ? '' : ' · edgeia_sector=null'}
                            </p>
                          )
                        })()}
                      </div>
                      <div className="field field--full">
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
                        <label htmlFor="region">Aire culturelle</label>
                        <select
                          id="region"
                          className="input"
                          value={form.region ?? 'CM'}
                          onChange={e => setForm(f => ({ ...f, region: e.target.value }))}
                        >
                          {CULTURAL_AREAS.map(a => (
                            <option key={a.code} value={a.code}>{a.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {genStep === 2 && (
                  <>
                    <h3 className="parcours-step-title">Résultats &amp; aperçu SMS</h3>
                    <p className="parcours-step-hint">
                      Canaux de diffusion et options d&apos;inférence — l&apos;aperçu SMS
                      s&apos;affiche à droite après génération.
                    </p>
                    <fieldset className="field channel-fieldset">
                      <legend>Canaux (traitement)</legend>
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
                                  patchForm({ channels: toggleChannel(form.channels, ch) })
                                }
                              />
                              <span className="channel-check-label">{channelLabel(ch)}</span>
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>
                    <div className="incentive-fields" style={{ marginTop: '1rem' }}>
                      <div className="field field--full">
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={!!form.fastMode}
                            onChange={e => {
                              const on = e.target.checked
                              patchForm({
                                fastMode: on,
                                skipRag: on ? true : form.skipRag,
                              })
                            }}
                          />
                          Mode rapide (CPU) — template few-shot local, sans inférence GGUF (~1–3 s)
                        </label>
                      </div>
                      <div className="field field--full">
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={!!form.skipRag || !!form.fastMode}
                            disabled={!!form.fastMode}
                            onChange={e => patchForm({ skipRag: e.target.checked })}
                          />
                          Skip enrichissement RAG
                          {form.fastMode ? ' (inclus dans mode rapide)' : ''}
                        </label>
                      </div>
                      <div className="field field--full">
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={form.situationalEvent === 'FUNERAL'}
                            onChange={e =>
                              patchForm({
                                situationalEvent: e.target.checked ? 'FUNERAL' : null,
                              })
                            }
                          />
                          Deuil imprévu (contexte situationnel)
                          <span className="field-hint">
                            {' '}
                            — hors calendrier ethno ; force ton EMPATHETIC + few-shots FUNERAL
                            même si une fête est active
                          </span>
                        </label>
                      </div>
                      <div className="field field--full">
                        <label htmlFor="incentive-temp">
                          Température&nbsp;
                          <span className="field-value">
                            {(form.temperature ?? 0.4).toFixed(1)}
                          </span>
                        </label>
                        <input
                          id="incentive-temp"
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.1}
                          value={form.temperature ?? 0.4}
                          onChange={e => {
                            const temperature = +e.target.value
                            patchForm({ temperature })
                            setDefaults(d => {
                              const next = { ...d, temperature }
                              saveIncentiveDefaults(next)
                              return next
                            })
                          }}
                          className="range-input"
                        />
                        <div className="range-labels">
                          <span>précis</span>
                          <span>créatif</span>
                        </div>
                        <p className="field-hint">
                          {form.fastMode
                            ? 'Mode rapide : diversifie parmi les templates few-shot locaux (T≤0.2 = toujours le même).'
                            : 'Mode qualité : sampling GGUF (top_p inclus). Comptez 1–6 min sur CPU.'}
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="parcours-nav">
                {genStep > 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setGenStep(s => Math.max(0, s - 1))}
                  >
                    ← Précédent
                  </button>
                ) : (
                  <span className="parcours-nav-spacer" />
                )}
                <span className="parcours-nav-spacer" />
                {genStep < 2 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setGenStep(s => Math.min(2, s + 1))}
                  >
                    Suivant →
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                    aria-busy={loading}
                  >
                    {loading ? (
                      <>
                        <span className="spinner" aria-hidden />
                        Génération… {loadElapsedSec}s
                      </>
                    ) : (
                      'Générer avec ces overrides'
                    )}
                  </button>
                )}
              </div>
            </form>
              </div>
            </details>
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
                <strong>Génération indisponible</strong>
                <span className="alert-hint">
                  {error.includes('502') || error.includes('fetch') || error.toLowerCase().includes('network')
                    ? 'Le service AI ou l’API ne répond pas. Réessayez dans un instant.'
                    : error}
                </span>
              </div>
            )}

            {loading && !result && (
              <div className="loading-state" role="status">
                <span className="spinner spinner--lg" aria-hidden />
                <p>
                  Génération en cours… {loadElapsedSec}s
                  {form.fastMode ? ' · mode rapide' : ''}
                </p>
                <p className="empty-hint">
                  Attente typique : {form.fastMode ? '1–5 s (templates few-shot locaux)' : '1–6 min (GGUF CPU)'} après warm-up.
                  Un seul appel SLM — les canaux ne multiplient pas l&apos;inférence.
                </p>
              </div>
            )}

            {loading && result && (
              <div className="loading-state" role="status" style={{ padding: '1rem' }}>
                <span className="spinner" aria-hidden />
                <p>Nouvelle génération en cours… {loadElapsedSec}s</p>
              </div>
            )}

            {!result && !error && !loading && (
              <div className="incentive-result-empty">
                <span className="empty-icon" aria-hidden>◇</span>
                <p>Prêt à générer</p>
                <p className="empty-hint">
                  Choisissez un scénario puis Générer, ou utilisez « Générer avec mes presets ».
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
                <p className="field-hint">
                  NACAM&nbsp;: {result.nacamSection ?? 'null'}
                </p>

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
                {form.situationalEvent === 'FUNERAL' && (
                  <p className="field-hint">
                    Deuil imprévu activé (situationnel) — prioritaire sur le calendrier ethno.
                  </p>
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
            <section className="panel dash-panel incentive-history">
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

      <IncentiveWizardModal
        open={modePickerOpen}
        onClose={() => setModePickerOpen(false)}
        onSelect={handleGenerationMode}
      />
      <BatchIncentiveModal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        defaults={defaults}
        onBatchComplete={handleBatchComplete}
      />
    </div>
  )
}
