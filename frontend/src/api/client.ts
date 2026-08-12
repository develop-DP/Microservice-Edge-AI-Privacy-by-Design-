import { authHeaders } from '@/auth/auth'
import { applySseDataLine, parseSseChatStream, type SseParseState } from '@/api/sse'
import { emitGlobalError } from '@/api/errorBus'
import type {
  IncentiveRequest,
  IncentiveResponse,
  BenchmarkReport,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatModelsResponse,
  ChatStreamMeta,
  AiHealthResponse,
  BackendHealthResponse,
  RagQueryRequest,
  RagQueryResponse,
  CulturalContextRequest,
  CulturalContextResponse,
  ScoringConfigResponse,
  GuardrailConfigResponse,
  GuardrailCheckResponse,
  IncentivePresetDto,
  ChannelConfigResponse,
  NacamCatalogResponse,
  NacamSectionDto,
  OutcomeResponse,
  OutcomeLabel,
  ToneStatsRow,
} from '@/types/api'

const API_BASE = '/api/v1'
const AI_BASE = '/v1'

/** Transforme les réponses HTTP en messages lisibles (401, 503, ProblemDetail…). */
export function formatApiError(status: number, body: string): string {
  const trimmed = body.trim()
  let detail = trimmed

  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed) as {
        detail?: string | Array<{ msg?: string }>
        title?: string
        message?: string
        error?: string
      }
      if (typeof json.detail === 'string') detail = json.detail
      else if (Array.isArray(json.detail)) {
        detail = json.detail.map(d => d.msg ?? JSON.stringify(d)).join('; ')
      } else if (json.title) detail = json.title
      else if (json.message) detail = json.message
      else if (json.error) detail = json.error
    } catch {
      /* keep raw body */
    }
  }

  if (status === 401) {
    return 'Authentification requise — reconnectez-vous via /login (Keycloak ou session démo).'
  }
  if (status === 403) {
    return 'Accès refusé — jeton invalide ou droits insuffisants.'
  }
  if (status === 502 || status === 504) {
    return (
      `Passerelle (${status}) — AI :8000 injoignable (Vite proxy). ` +
      `Vérifiez curl http://127.0.0.1:8000/health puis relancez scripts\\dev-host-ai.cmd ` +
      `(ou STOP-HOST.cmd puis DEV-NODOCKER.cmd). Warm-up GGUF CPU peut prendre 30–45 min.`
    )
  }
  if (status === 503) {
    const lower = (detail || '').toLowerCase()
    if (lower.includes('occup') || lower.includes('busy') || lower.includes('déjà en cours')) {
      return (
        'SLM occupé — une génération GGUF est déjà en cours. ' +
        'Attendez la fin (souvent plusieurs minutes sur CPU) avant de renvoyer. ' +
        'Une seule requête GGUF à la fois.'
      )
    }
    return `Service indisponible — ${detail || 'réessayez dans un instant'}`
  }
  if (status >= 500) {
    return `Erreur serveur (${status}) — ${detail || 'voir les logs backend / AI'}`
  }
  if (detail && detail !== status.toString()) {
    return `${status} — ${detail}`
  }
  return `Erreur HTTP ${status}`
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    const msg = formatApiError(res.status, text || res.statusText)
    // Pousser les erreurs critiques vers la cloche de notifications
    if (res.status === 503 || res.status >= 500) {
      emitGlobalError({
        tone: 'error',
        title: `Erreur ${res.status}`,
        detail: msg,
      })
    }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

/**
 * Wrapper fetch qui intercepte les erreurs réseau (WinError 10054,
 * ERR_CONNECTION_REFUSED, etc.) et les signale via le bus de notifications.
 */
async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur réseau inconnue'
    emitGlobalError({
      tone: 'error',
      title: 'Connexion impossible',
      detail: `Le serveur ne répond pas. ${message}`,
    })
    throw err
  }
}

function jsonHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...authHeaders(),
  }
}

// ── Backend (Membre B) ─────────────────────────────────────────────────────

export async function generateIncentive(
  payload: IncentiveRequest,
  opts?: { signal?: AbortSignal },
): Promise<IncentiveResponse> {
  const res = await safeFetch(`${API_BASE}/incentive`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
    signal: opts?.signal,
  })
  return handleResponse<IncentiveResponse>(res)
}

export async function runBenchmark(
  n: number,
  concurrency: number,
): Promise<BenchmarkReport> {
  const params = new URLSearchParams({ n: String(n), concurrency: String(concurrency) })
  const res = await safeFetch(`${API_BASE}/benchmark?${params}`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<BenchmarkReport>(res)
}

export async function fetchBackendHealth(): Promise<BackendHealthResponse> {
  const res = await fetch('/actuator/health', { headers: authHeaders() })
  const data = await handleResponse<BackendHealthResponse>(res)
  if (data.status?.toLowerCase() === 'down') {
    throw new Error('Backend unreachable')
  }
  return data
}

/** Ops probe — never throws; null when Spring is down (Vite soft-proxy or HTTP error). */
export async function probeBackendHealth(): Promise<BackendHealthResponse | null> {
  try {
    const res = await fetch('/actuator/health', { headers: authHeaders() })
    if (!res.ok) return null
    const data = (await res.json()) as BackendHealthResponse
    if (data.status?.toLowerCase() === 'down') return null
    return data
  } catch {
    return null
  }
}

export async function listCulturalEvents(opts?: {
  activeOnly?: boolean
  region?: string
}): Promise<CulturalContextResponse[]> {
  const params = new URLSearchParams()
  if (opts?.activeOnly) params.set('activeOnly', 'true')
  if (opts?.region) params.set('region', opts.region)
  const qs = params.toString()
  const res = await fetch(`${API_BASE}/cultural-events${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(),
  })
  return handleResponse<CulturalContextResponse[]>(res)
}

export async function createCulturalEvent(
  payload: CulturalContextRequest,
): Promise<CulturalContextResponse> {
  const res = await fetch(`${API_BASE}/cultural-events`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<CulturalContextResponse>(res)
}

export async function updateCulturalEvent(
  id: number,
  payload: CulturalContextRequest,
): Promise<CulturalContextResponse> {
  const res = await fetch(`${API_BASE}/cultural-events/${id}`, {
    method: 'PUT',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<CulturalContextResponse>(res)
}

export async function deleteCulturalEvent(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/cultural-events/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(formatApiError(res.status, text || res.statusText))
  }
}

export async function fetchScoringConfig(): Promise<ScoringConfigResponse> {
  const res = await fetch(`${API_BASE}/config/scoring`, { headers: authHeaders() })
  return handleResponse<ScoringConfigResponse>(res)
}

export async function fetchIncentivePresets(): Promise<IncentivePresetDto> {
  const res = await fetch(`${API_BASE}/settings/incentive-presets`, {
    headers: authHeaders(),
  })
  return handleResponse<IncentivePresetDto>(res)
}

export async function saveIncentivePresets(
  payload: Omit<IncentivePresetDto, 'updatedAt'>,
): Promise<IncentivePresetDto> {
  const res = await fetch(`${API_BASE}/settings/incentive-presets`, {
    method: 'PUT',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<IncentivePresetDto>(res)
}

export async function fetchNacamCatalog(): Promise<NacamCatalogResponse> {
  const res = await fetch(`${API_BASE}/nacam`, { headers: authHeaders() })
  return handleResponse<NacamCatalogResponse>(res)
}

export async function fetchNacamSection(section: string): Promise<NacamSectionDto> {
  const res = await fetch(`${API_BASE}/nacam/${encodeURIComponent(section)}`, {
    headers: authHeaders(),
  })
  return handleResponse<NacamSectionDto>(res)
}

export async function fetchChannelConfig(): Promise<ChannelConfigResponse> {
  const res = await fetch(`${API_BASE}/config/channels`, { headers: authHeaders() })
  return handleResponse<ChannelConfigResponse>(res)
}

export async function fetchGuardrailConfig(): Promise<GuardrailConfigResponse> {
  const res = await fetch(`${API_BASE}/guardrails/config`, { headers: authHeaders() })
  return handleResponse<GuardrailConfigResponse>(res)
}

export async function checkGuardrail(text: string): Promise<GuardrailCheckResponse> {
  const res = await safeFetch(`${API_BASE}/guardrails/check`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ text }),
  })
  return handleResponse<GuardrailCheckResponse>(res)
}

export async function labelOutcome(payload: {
  userUuid: string
  outcomeId?: number | null
  label: OutcomeLabel
}): Promise<OutcomeResponse> {
  const res = await safeFetch(`${API_BASE}/outcomes`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<OutcomeResponse>(res)
}

export async function fetchToneStats(): Promise<ToneStatsRow[]> {
  const res = await fetch(`${API_BASE}/outcomes/tone-stats`, { headers: authHeaders() })
  return handleResponse<ToneStatsRow[]>(res)
}

/** Télécharge le NDJSON d'export outcomes (blob). */
export async function downloadOutcomesExport(): Promise<Blob> {
  const res = await safeFetch(`${API_BASE}/outcomes/export`, { headers: authHeaders() })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(formatApiError(res.status, text || res.statusText))
  }
  return res.blob()
}

export async function updateBlendAlpha(blendAlpha: number): Promise<ScoringConfigResponse> {
  const res = await safeFetch(`${API_BASE}/config/scoring`, {
    method: 'PUT',
    headers: jsonHeaders(),
    body: JSON.stringify({ blendAlpha }),
  })
  return handleResponse<ScoringConfigResponse>(res)
}

// ── AI Service (Membre C) ──────────────────────────────────────────────────

export async function fetchAiHealth(): Promise<AiHealthResponse> {
  const res = await fetch('/health', { headers: authHeaders() })
  const data = await handleResponse<AiHealthResponse>(res)
  if (data.status === 'unreachable') {
    throw new Error(
      'Passerelle — AI :8000 injoignable. Relancez scripts\\dev-host-ai.cmd ' +
        '(warm-up GGUF CPU peut prendre 30–45 min).',
    )
  }
  return data
}

/** Ops probe — never throws; null when AI is down (Vite soft-proxy or HTTP error). */
export async function probeAiHealth(): Promise<AiHealthResponse | null> {
  try {
    const res = await fetch('/health', { headers: authHeaders() })
    if (!res.ok) return null
    const data = (await res.json()) as AiHealthResponse
    if (data.status === 'unreachable') return null
    return data
  } catch {
    return null
  }
}

export async function queryRag(payload: RagQueryRequest): Promise<RagQueryResponse> {
  const res = await safeFetch('/rag/query', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<RagQueryResponse>(res)
}

export async function listChatModels(): Promise<ChatModelsResponse> {
  const res = await fetch(`${AI_BASE}/models`, { headers: authHeaders() })
  return handleResponse<ChatModelsResponse>(res)
}

export async function createChatCompletion(
  payload: ChatCompletionRequest,
): Promise<ChatCompletionResponse> {
  const res = await safeFetch(`${AI_BASE}/chat/completions`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ ...payload, stream: false }),
  })
  return handleResponse<ChatCompletionResponse>(res)
}

/**
 * Chat SSE (`stream=true`) — callbacks progressifs + méta EdgeIA en fin de flux.
 */
export async function createChatCompletionStream(
  payload: ChatCompletionRequest,
  onDelta: (accumulated: string) => void,
): Promise<{ content: string; meta: ChatStreamMeta | null }> {
  const res = await safeFetch(`${AI_BASE}/chat/completions`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ ...payload, stream: true }),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(formatApiError(res.status, text || res.statusText))
  }

  if (!res.body) {
    const parsed = parseSseChatStream(await res.text())
    onDelta(parsed.content)
    return parsed
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const state: SseParseState = { content: '', meta: null }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (applySseDataLine(line, state)) onDelta(state.content)
    }
  }

  if (buffer.trim() && applySseDataLine(buffer, state)) {
    onDelta(state.content)
  }

  return state
}
