import { describe, expect, it } from 'vitest'
import { applySseDataLine, parseSseChatStream } from '@/api/sse'

describe('parseSseChatStream', () => {
  it('agrège les deltas et lit edgeia.meta', () => {
    const raw = [
      'data: {"object":"chat.completion.chunk","choices":[{"delta":{"role":"assistant","content":""}}]}',
      'data: {"object":"chat.completion.chunk","choices":[{"delta":{"content":"Bonjour"}}]}',
      'data: {"object":"chat.completion.chunk","choices":[{"delta":{"content":" [CIVILITE]"}}]}',
      'data: {"object":"chat.completion.chunk","choices":[{"delta":{},"finish_reason":"stop"}]}',
      'data: {"object":"edgeia.meta","inference_ms":12,"rag_chunks_used":2,"guardrail_blocked":false,"stub_mode":true,"tokens_used":8}',
      'data: [DONE]',
      '',
    ].join('\n')

    const { content, meta } = parseSseChatStream(raw)
    expect(content).toBe('Bonjour [CIVILITE]')
    expect(meta).toEqual({
      inference_ms: 12,
      rag_chunks_used: 2,
      guardrail_blocked: false,
      stub_mode: true,
      tokens_used: 8,
    })
  })
})

describe('applySseDataLine', () => {
  it('ignore les lignes non-data et [DONE]', () => {
    const state = { content: '', meta: null }
    expect(applySseDataLine('event: ping', state)).toBe(false)
    expect(applySseDataLine('data: [DONE]', state)).toBe(false)
    expect(state.content).toBe('')
  })
})
