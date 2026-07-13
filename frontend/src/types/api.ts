// ── Enums ──────────────────────────────────────────────────────────────────

export type Sector = 'RETAIL' | 'HEALTH' | 'TRANSPORT'

export type LanguageCode = 'fr' | 'en' | 'camfranglais' | 'pidgin'

// ── Incentive (backend) ────────────────────────────────────────────────────

export interface IncentiveRequest {
  userUuid: string
  sourceSector: Sector
  targetSector: Sector
  availablePoints: number
  languageCode: LanguageCode
  region?: string
}

export interface IncentiveResponse {
  messageTemplate: string
  incentiveScore: number
  detectedTone: 'EMPATHETIC' | 'FESTIVE' | 'NEUTRAL' | 'URGENT'
  activeEventType: string | null
  processingTimeMs: number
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
  sector?: Sector
  language_code?: LanguageCode
  use_rag?: boolean
  apply_guardrails?: boolean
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
