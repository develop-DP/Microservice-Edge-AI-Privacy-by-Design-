// ── Enums ──────────────────────────────────────────────────────────────────

export type Sector =
  | 'RETAIL'
  | 'HEALTH'
  | 'TRANSPORT'
  | 'BANKING'
  | 'TELCO'
  | 'EDUCATION'
  | 'HOSPITALITY'

export type Channel = 'SMS' | 'WHATSAPP' | 'EMAIL' | 'PUSH'

export type LanguageCode = 'fr' | 'en' | 'camfranglais' | 'pidgin'

// Signaux utilisateur dérivés (Zero-PII) — étiquettes comportementales
export type LifecycleSegment = 'NEW' | 'REGULAR' | 'VIP' | 'AT_RISK' | 'DORMANT'
export type BalanceTier = 'LOW' | 'MEDIUM' | 'HIGH'
export type Recency = 'RECENT' | 'LAPSED'
export type Engagement = 'HIGH_OPENER' | 'LOW_OPENER'

// Buckets démographiques (Zero-PII) — jamais de valeur exacte
export type Sex = 'H' | 'F' | 'NA'
export type AgeBucket = 'AGE_18_25' | 'AGE_26_35' | 'AGE_36_50' | 'AGE_50_PLUS' | 'NA'

export type TontinePhase = 'COTISATION' | 'NEUTRE' | 'POST_PAYOUT'
export type TontineFreq = 'HEBDO' | 'MENSUEL'
export type OutcomeLabel = 'OPENED' | 'REDEEMED' | 'IGNORED' | 'OPTED_OUT'

// Signaux étendus Zero-PII (Privacy-by-Design)
export type Persona = 'JEUNE_URBAIN' | 'MERE_FAMILLE' | 'COMMERCANT' | 'SALARIE' | 'NA'
export type PastPurchasesBucket = 'NONE' | 'LOW_1_3' | 'MID_4_10' | 'HIGH_11_PLUS'
export type AvgBasketTier = 'LOW' | 'MEDIUM' | 'HIGH'
export type TimeOfDayBucket = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT'
export type RewardTypePreference = 'DISCOUNT' | 'CASHBACK' | 'POINTS' | 'VOUCHER' | 'NA'
export type AvailabilityWindow = 'ANY' | 'BUSINESS_HOURS' | 'EVENING_ONLY'
export type DeviceType = 'FEATURE_PHONE' | 'SMARTPHONE' | 'NA'

// ── Incentive (backend) ────────────────────────────────────────────────────

export interface IncentiveRequest {
  userUuid: string
  sourceSector: Sector
  targetSector: Sector
  availablePoints: number
  languageCode: LanguageCode
  region?: string
  channels?: Channel[]
  /** Skip POST /rag/query (prompt plus court). Défaut démo : true. */
  skipRag?: boolean
  /** Mode rapide : few-shot instantané (pas d'appel GGUF) — recommandé CPU. */
  fastMode?: boolean
  /** Température 0–2 : GGUF (qualité) ou diversité few-shot (rapide). Défaut 0.4. */
  temperature?: number
  /** max_tokens GGUF (qualité). Défaut 48. */
  maxTokens?: number
  /**
   * Événement situationnel imprévu (hors calendrier), ex. FUNERAL pour un deuil familial.
   * Prioritaire pour ton EMPATHETIC / few-shots même en saison festive.
   */
  situationalEvent?: string | null
  // Signaux dérivés optionnels (Zero-PII) transmis au SLM pour personnaliser
  lifecycleSegment?: LifecycleSegment
  balanceTier?: BalanceTier
  recency?: Recency
  engagement?: Engagement
  preferredChannel?: Channel
  // Buckets démographiques optionnels (Zero-PII) : pilotent civilité + registre
  // et modulent le score SI(t). Absent / 'NA' → aucun effet.
  sex?: Sex
  ageBucket?: AgeBucket
  // Tontine Zero-PII
  tontineMember?: boolean
  tontineDow?: number
  daysToNextTontine?: number
  tontinePhase?: TontinePhase
  tontineFreq?: TontineFreq
  // Signaux étendus Zero-PII
  persona?: Persona
  pastPurchasesBucket?: PastPurchasesBucket
  avgBasketTier?: AvgBasketTier
  timeOfDayBucket?: TimeOfDayBucket
  rewardTypePreference?: RewardTypePreference
  availabilityWindow?: AvailabilityWindow
  deviceType?: DeviceType
  daysSinceLastRedeem?: number | null
  /** Section NACAM (A–U). Absent / vide → null (dérivé du secteur cible si mapping 1:1). */
  nacamSection?: string | null
  /**
   * Métadonnées abstraites Zero-PII (collecte progressive).
   * `liquiditySelfReport` : 1 = très tendu, 5 = très à l'aise.
   */
  abstractMetadata?: {
    preferredLanguage?: string
    culturalArea?: string
    channelPreference?: Channel
    personaTag?: Persona
    rewardTypePreference?: RewardTypePreference
    liquiditySelfReport?: 1 | 2 | 3 | 4 | 5
  }
}

export interface ChannelDeliveryResult {
  channel: Channel
  status: 'QUEUED' | 'SENT' | 'SKIPPED' | 'FAILED' | string
  provider: string
  trackingId: string
  detail?: string
}

export interface IncentiveResponse {
  messageTemplate: string
  incentiveScore: number
  ruleScore?: number
  mlScore?: number
  blendAlpha?: number
  propensityModel?: string
  /** Ton simple ou composite (ex. BALANCED_PAYDAY_TONTINE). */
  detectedTone: DetectedTone
  activeEventType: string | null
  processingTimeMs: number
  channelDeliveries?: ChannelDeliveryResult[]
  /** Section NACAM résolue (null si hors mapping). */
  nacamSection?: string | null
  /** Id impression pour feedback outcomes (OPENED/REDEEMED/…). */
  outcomeId?: number | null
}

/** Tons UI — base + composites RagContextService. */
export type DetectedTone =
  | 'EMPATHETIC'
  | 'FESTIVE'
  | 'NEUTRAL'
  | 'URGENT'
  | 'BALANCED_PAYDAY_TONTINE'
  | 'FESTIVE_URGENT'
  | 'FESTIVE_MARKET'
  | (string & {})

export interface NacamSectionDto {
  section: string
  label: string
  nacamCodes: string | null
  subsectors: string[]
  activityTypes: string[]
  edgeiaSector: string | null
  classeur1: null
}

export interface NacamCatalogResponse {
  title: string
  policy: string
  sections: NacamSectionDto[]
}

// ── Benchmark (backend) ────────────────────────────────────────────────────

export interface BenchmarkReport {
  totalRequests: number
  avgLatencyMs: number
  p95LatencyMs: number
  p99LatencyMs: number
  maxLatencyMs: number
  minLatencyMs: number
  throughputRps: number
  heapUsedMb: number
  heapMaxMb: number
  piiLeakCount: number
  guardrailTriggers: number
  slmFallbackCount: number
}

// ── Chat completions (ai-service) ──────────────────────────────────────────

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatCompletionRequest {
  model?: string
  messages: ChatMessage[]
  max_tokens?: number
  temperature?: number
  top_p?: number
  stream?: boolean
  sector?: Sector
  language_code?: LanguageCode
  use_rag?: boolean
  apply_guardrails?: boolean
  /** auto = détection ; sms = 1 ligne ; conseil = réponse ouverte (température visible) */
  response_mode?: 'auto' | 'sms' | 'conseil'
}

/** Métadonnées EdgeIA émises en fin de SSE (`object: edgeia.meta`). */
export interface ChatStreamMeta {
  inference_ms: number
  rag_chunks_used: number
  guardrail_blocked: boolean
  stub_mode: boolean
  tokens_used: number
  response_mode?: string
}

export interface ChatCompletionResponse {
  id: string
  object: string
  created: number
  model: string
  choices: Array<{
    index: number
    message: { role: 'assistant'; content: string }
    finish_reason: string
  }>
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
  guardrail_blocked: boolean
  rag_chunks_used: number
  inference_ms: number
  stub_mode: boolean
}

export interface ChatModelsResponse {
  object: string
  data: Array<{
    id: string
    object: string
    owned_by?: string
    stub_mode?: boolean
    model_loaded?: boolean
    model_path?: string
    rag_backend?: string
  }>
}

// ── Health (AI + backend actuator) ─────────────────────────────────────────

export interface AiHealthResponse {
  status: string
  model_loaded: boolean
  model_path: string
  stub_mode: boolean
  qdrant_connected: boolean
  rag_backend: string
  n_threads: number
  warmup_inference_ms?: number | null
  generation_ready?: boolean
  load_error?: string | null
  model_loading?: boolean
  inference_busy?: boolean
  busy_ms?: number | null
  embedding_backend?: string | null
  embedding_dim?: number | null
}

export interface BackendHealthResponse {
  status: string
  components?: Record<string, { status?: string; details?: Record<string, unknown> }>
}

/** Presets opérateur partagés (GET/PUT /api/v1/settings/incentive-presets). */
export interface IncentivePresetDto {
  sourceSector: string
  targetSector: string
  availablePoints: number
  languageCode: string
  region: string
  channels: string[]
  sex: string
  ageBucket: string
  fastMode: boolean
  skipRag: boolean
  updatedAt?: string
}

/** Mode dispatch multicanal (GET /api/v1/config/channels). */
export interface ChannelConfigResponse {
  dispatchEnabled: boolean
  webhookConfigured: boolean
  mode: string
  hint: string
}

// ── RAG explorer (AI) ──────────────────────────────────────────────────────

export interface RagQueryRequest {
  query: string
  sector: string
  language_code: string
  top_k?: number
}

export interface RagQueryResponse {
  context_chunks: string[]
  retrieved_count: number
}

// ── Cultural events (backend CRUD) ─────────────────────────────────────────

export interface CulturalContextRequest {
  eventType: string
  eventName: string
  startDate: string
  endDate: string
  toneVector: 'EMPATHETIC' | 'FESTIVE' | 'NEUTRAL' | 'URGENT' | string
  region: string
  culturalArea?: string
  department?: string
}

export interface CulturalContextResponse {
  id: number
  eventType: string
  eventName: string
  startDate: string
  endDate: string
  toneVector: string
  region: string
  culturalArea?: string
  department?: string
  activeToday: boolean
}

// ── Scoring / Guardrails config ────────────────────────────────────────────

export interface ScoringConfigResponse {
  weightPoints: number
  weightCalendar: number
  weightLiquidity: number
  vernacularBoost: number
  pointsThresholdLow: number
  pointsThresholdHigh: number
  latencyTargetMs: number
  vernacularLanguages: string[]
  calendarFactors: Record<string, number>
  liquidityFactors: Record<string, number>
  ageModifiers?: Record<string, number>
  sexModifiers?: Record<string, number>
  blendAlpha?: number
  formula: string
}

export interface GuardrailConfigResponse {
  piiPattern: string
  forbiddenMedicalTerms: string[]
  requiredVariables: string[]
  fallbackTemplate: string
}

export interface GuardrailCheckResponse {
  blocked: boolean
  reason: string | null
  safeText: string
}

// ── Outcomes / feedback (backend) ──────────────────────────────────────────

export interface OutcomeRequest {
  userUuid: string
  outcomeId?: number | null
  label: OutcomeLabel
}

export interface OutcomeResponse {
  id: number
  userUuid: string
  featuresJson?: string
  ruleScore?: number | null
  mlScore?: number | null
  finalScore: number
  label: OutcomeLabel | string
  createdAt: string
  auditHash: string
}

export interface ToneStatsRow {
  detected_tone: string | null
  active_event_type: string | null
  impressions: number
  labeled: number
  positive: number
  positive_rate: number | null
}
