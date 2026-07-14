import { authHeaders } from '@/auth/auth'
import { applySseDataLine, parseSseChatStream, type SseParseState } from '@/api/sse'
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
    return 'Authentification requise — connectez-vous via la barre JWT (profil prod / soutenance).'
  }
  if (status === 403) {
    return 'Accès refusé — jeton invalide ou droits insuffisants.'
  }
  if (status === 503) {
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
    throw new Error(formatApiError(res.status, text || res.statusText))
  }
  return res.json() as Promise<T>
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
): Promise<IncentiveResponse> {
  const res = await fetch(`${API_BASE}/incentive`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<IncentiveResponse>(res)
}

export async function runBenchmark(
  n: number,
  concurrency: number,
): Promise<BenchmarkReport> {
  const params = new URLSearchParams({ n: String(n), concurrency: String(concurrency) })
  const res = await fetch(`${API_BASE}/benchmark?${params}`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse<BenchmarkReport>(res)
}

export async function fetchBackendHealth(): Promise<BackendHealthResponse> {
  const res = await fetch('/actuator/health', { headers: authHeaders() })
  return handleResponse<BackendHealthResponse>(res)
}

// ── AI Service (Membre C) ──────────────────────────────────────────────────

export async function fetchAiHealth(): Promise<AiHealthResponse> {
  const res = await fetch('/health', { headers: authHeaders() })
  return handleResponse<AiHealthResponse>(res)
}

export async function queryRag(payload: RagQueryRequest): Promise<RagQueryResponse> {
  const res = await fetch('/rag/query', {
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
  const res = await fetch(`${AI_BASE}/chat/completions`, {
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
  const res = await fetch(`${AI_BASE}/chat/completions`, {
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
