import type { ChatStreamMeta } from '@/types/api'

type SsePayload = {
  object?: string
  choices?: Array<{ delta?: { content?: string } }>
  inference_ms?: number
  rag_chunks_used?: number
  guardrail_blocked?: boolean
  stub_mode?: boolean
  tokens_used?: number
}

export type SseParseState = {
  content: string
  meta: ChatStreamMeta | null
}

/**
 * Applique une ligne SSE (`data: …`) à l'état courant.
 * Retourne true si un delta texte a été ajouté.
 */
export function applySseDataLine(line: string, state: SseParseState): boolean {
  if (!line.startsWith('data:')) return false
  const payload = line.slice(5).trim()
  if (!payload || payload === '[DONE]') return false

  try {
    const obj = JSON.parse(payload) as SsePayload
    if (obj.object === 'edgeia.meta') {
      state.meta = {
        inference_ms: Number(obj.inference_ms ?? 0),
        rag_chunks_used: Number(obj.rag_chunks_used ?? 0),
        guardrail_blocked: Boolean(obj.guardrail_blocked),
        stub_mode: Boolean(obj.stub_mode),
        tokens_used: Number(obj.tokens_used ?? 0),
      }
      return false
    }
    const piece = obj.choices?.[0]?.delta?.content
    if (typeof piece === 'string' && piece.length > 0) {
      state.content += piece
      return true
    }
  } catch {
    // ignore malformed SSE lines
  }
  return false
}

/**
 * Parse un flux SSE OpenAI-like (`data: {...}` / `data: [DONE]`).
 * Extrait le texte assistant + éventuel événement `edgeia.meta`.
 */
export function parseSseChatStream(raw: string): SseParseState {
  const state: SseParseState = { content: '', meta: null }
  for (const line of raw.split(/\r?\n/)) {
    applySseDataLine(line, state)
  }
  return state
}
