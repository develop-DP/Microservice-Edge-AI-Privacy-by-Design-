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

// ── Incentive (backend) ────────────────────────────────────────────────────

export interface IncentiveRequest {
  userUuid: string
  sourceSector: Sector
  targetSector: Sector
  availablePoints: number
  languageCode: LanguageCode
  region?: string
  channels?: Channel[]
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
  detectedTone: 'EMPATHETIC' | 'FESTIVE' | 'NEUTRAL' | 'URGENT'
  activeEventType: string | null
  processingTimeMs: number
  channelDeliveries?: ChannelDeliveryResult[]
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
  stream?: boolean
  sector?: Sector
  language_code?: LanguageCode
  use_rag?: boolean
  apply_guardrails?: boolean
}

/** Métadonnées EdgeIA émises en fin de SSE (`object: edgeia.meta`). */
export interface ChatStreamMeta {
  inference_ms: number
  rag_chunks_used: number
  guardrail_blocked: boolean
  stub_mode: boolean
  tokens_used: number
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
}

export interface BackendHealthResponse {
  status: string
  components?: Record<string, { status?: string; details?: Record<string, unknown> }>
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
