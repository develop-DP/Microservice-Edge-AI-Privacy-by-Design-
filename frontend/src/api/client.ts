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
} from '@/types/api'

const API_BASE = '/api/v1'
const AI_BASE = '/v1'

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`${res.status} — ${text}`)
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

// ── AI Service (Membre C) ──────────────────────────────────────────────────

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
    throw new Error(`${res.status} — ${text}`)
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
