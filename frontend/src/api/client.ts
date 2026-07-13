import type {
  IncentiveRequest,
  IncentiveResponse,
  BenchmarkReport,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatModelsResponse,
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

// ── Backend (Membre B) ─────────────────────────────────────────────────────

export async function generateIncentive(
  payload: IncentiveRequest,
): Promise<IncentiveResponse> {
  const res = await fetch(`${API_BASE}/incentive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<IncentiveResponse>(res)
}

export async function runBenchmark(
  n: number,
  concurrency: number,
): Promise<BenchmarkReport> {
  const params = new URLSearchParams({ n: String(n), concurrency: String(concurrency) })
  const res = await fetch(`${API_BASE}/benchmark?${params}`, { method: 'POST' })
  return handleResponse<BenchmarkReport>(res)
}

// ── AI Service (Membre C) ──────────────────────────────────────────────────

export async function listChatModels(): Promise<ChatModelsResponse> {
  const res = await fetch(`${AI_BASE}/models`)
  return handleResponse<ChatModelsResponse>(res)
}

export async function createChatCompletion(
  payload: ChatCompletionRequest,
): Promise<ChatCompletionResponse> {
  const res = await fetch(`${AI_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<ChatCompletionResponse>(res)
}
