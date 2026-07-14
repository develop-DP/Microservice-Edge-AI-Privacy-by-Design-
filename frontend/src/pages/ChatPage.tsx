import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { createChatCompletion, createChatCompletionStream, listChatModels } from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import type {
  ChatMessage,
  ChatModelsResponse,
  LanguageCode,
  Sector,
} from '@/types/api'

const SYSTEM_MSG: ChatMessage = {
  role: 'system',
  content:
    'Tu es un assistant de fidélité Zero-PII. Utilise uniquement les placeholders [CIVILITE], [SOLDE_POINTS] et [NOM_SECTEUR]. N\'invente aucune donnée personnelle.',
}

export default function ChatPage() {
  const [input,      setInput]      = useState('')
  const [history,    setHistory]    = useState<ChatMessage[]>([])
  const [sector,     setSector]     = useState<Sector>('RETAIL')
  const [language,   setLanguage]   = useState<LanguageCode>('fr')
  const [useRag,     setUseRag]     = useState(true)
  const [guardrails, setGuardrails] = useState(true)
  const [stream,     setStream]     = useState(true)
  const [temperature, setTemperature] = useState(0.2)
  const [maxTokens,  setMaxTokens]  = useState(200)
  const [models,     setModels]     = useState<ChatModelsResponse | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [streamingText, setStreamingText] = useState<string | null>(null)

  const [lastMeta, setLastMeta] = useState<{
    inferenceMs: number
    ragChunks: number
    guardrailBlocked: boolean
    stubMode: boolean
    tokens: number
  } | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const historyBeforeSubmit = useRef<ChatMessage[]>([])

  useEffect(() => {
    listChatModels()
      .then(setModels)
      .catch(() => setModels(null))
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, loading, streamingText])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const userText = input.trim()
    if (!userText) return

    const userMsg: ChatMessage = { role: 'user', content: userText }
    const nextHistory = [...history, userMsg]
    historyBeforeSubmit.current = history
    setHistory(nextHistory)
    setInput('')
    setLoading(true)
    setError(null)
    setLastMeta(null)
    setStreamingText(stream ? '' : null)

    const payload = {
      messages: [SYSTEM_MSG, ...nextHistory],
      max_tokens: maxTokens,
      temperature,
      sector,
      language_code: language,
      use_rag: useRag,
      apply_guardrails: guardrails,
    }

    try {
      if (stream) {
        const { content, meta } = await createChatCompletionStream(payload, accumulated => {
          setStreamingText(accumulated)
        })
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: content || '(réponse vide)',
        }
        setHistory([...nextHistory, assistantMsg])
        setStreamingText(null)
        if (meta) {
          setLastMeta({
            inferenceMs:      meta.inference_ms,
            ragChunks:        meta.rag_chunks_used,
            guardrailBlocked: meta.guardrail_blocked,
            stubMode:         meta.stub_mode,
            tokens:           meta.tokens_used,
          })
        }
      } else {
        const resp = await createChatCompletion(payload)
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: resp.choices[0]?.message?.content ?? '(réponse vide)',
        }
        setHistory([...nextHistory, assistantMsg])
        setLastMeta({
          inferenceMs:      resp.inference_ms,
          ragChunks:        resp.rag_chunks_used,
          guardrailBlocked: resp.guardrail_blocked,
          stubMode:         resp.stub_mode,
          tokens:           resp.usage.total_tokens,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
      setHistory(historyBeforeSubmit.current)
      setStreamingText(null)
    } finally {
      setLoading(false)
    }
  }

  function handleClear() {
    setHistory([])
    setLastMeta(null)
    setError(null)
    setStreamingText(null)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit(e as unknown as React.FormEvent)
    }
  }

  const modelInfo = models?.data?.[0]
  const lastAssistantBlocked = lastMeta?.guardrailBlocked === true

  return (
    <div className="page chat-page page-enter">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Chat AI local</h1>
        <p className="page-subtitle">
          POST <code>/v1/chat/completions</code> — GGUF · RAG · guardrails Zero-PII
          {stream ? ' · SSE' : ''}
          {' · '}
          <Link to="/rag" className="chat-link">Aperçu chunks RAG</Link>
          {' · '}
          <Link to="/status" className="chat-link">Statut</Link>
        </p>
      </div>

      {modelInfo && (
        <div className="model-banner">
          <span>Modèle&nbsp;<strong>{modelInfo.id}</strong></span>
          <span className={`pill ${modelInfo.stub_mode ? 'pill-warn' : 'pill-ok'}`}>
            {modelInfo.stub_mode
              ? 'Stub Zero-PII (aucun GGUF chargé)'
              : 'GGUF chargé'}
          </span>
          <span className="pill pill-muted">RAG&nbsp;{modelInfo.rag_backend ?? 'local'}</span>
        </div>
      )}

      <div className="chat-layout">
        <aside className="panel chat-config">
          <h2>Contexte</h2>

          <div className="field">
            <label htmlFor="chat-sector">Secteur (RAG)</label>
            <select
              id="chat-sector"
              className="input"
              value={sector}
              onChange={e => setSector(e.target.value as Sector)}
            >
              {SECTORS.map(s => (
                <option key={s} value={s}>{sectorLabel(s)}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="chat-lang">Langue</label>
            <select
              id="chat-lang"
              className="input"
              value={language}
              onChange={e => setLanguage(e.target.value as LanguageCode)}
            >
              {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>

          <div className="field">
            <label htmlFor="chat-temp">
              Température&nbsp;
              <span className="field-value">{temperature.toFixed(1)}</span>
            </label>
            <input
              id="chat-temp"
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={temperature}
              onChange={e => setTemperature(+e.target.value)}
              className="range-input"
            />
            <div className="range-labels"><span>0</span><span>1</span></div>
          </div>

          <div className="field">
            <label htmlFor="chat-tokens">
              max_tokens&nbsp;
              <span className="field-value">{maxTokens}</span>
            </label>
            <input
              id="chat-tokens"
              type="range"
              min={50}
              max={500}
              step={10}
              value={maxTokens}
              onChange={e => setMaxTokens(+e.target.value)}
              className="range-input"
            />
            <div className="range-labels"><span>50</span><span>500</span></div>
          </div>

          <div className="field toggles-col">
            <label className="toggle">
              <input
                type="checkbox"
                checked={useRag}
                onChange={e => setUseRag(e.target.checked)}
              />
              Enrichir avec RAG
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={guardrails}
                onChange={e => setGuardrails(e.target.checked)}
              />
              Guardrails Zero-PII
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={stream}
                onChange={e => setStream(e.target.checked)}
              />
              Streaming SSE
            </label>
          </div>

          {lastMeta && (
            <div className="chat-meta">
              <div className="chat-meta-title">Dernier tour</div>
              <div className="metric-row">
                <span className="metric-label">Latence</span>
                <span className="metric-value">{lastMeta.inferenceMs} ms</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Chunks RAG</span>
                <span className="metric-value">
                  {lastMeta.ragChunks}
                  {lastMeta.ragChunks > 0 && (
                    <>
                      {' · '}
                      <Link to="/rag" className="chat-link">voir</Link>
                    </>
                  )}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Guardrail</span>
                <span className={`metric-value ${lastMeta.guardrailBlocked ? 'text-warning' : 'text-success'}`}>
                  {lastMeta.guardrailBlocked ? 'intervention' : 'OK'}
                </span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Tokens</span>
                <span className="metric-value">{lastMeta.tokens}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Mode</span>
                <span className="metric-value">{lastMeta.stubMode ? 'stub' : 'GGUF'}</span>
              </div>
            </div>
          )}
        </aside>

        <div className="chat-main">
          <div
            className="chat-history"
            role="log"
            aria-live="polite"
            aria-label="Historique de conversation"
          >
            {history.length === 0 && !loading && streamingText === null && (
              <div className="empty-state">
                <span className="empty-icon">◎</span>
                <p>Démarrez la conversation ci-dessous</p>
              </div>
            )}

            {history.map((msg, i) => {
              const isLastAssistant =
                msg.role === 'assistant' && i === history.length - 1
              const blocked = isLastAssistant && lastAssistantBlocked
              return (
                <div
                  key={`${msg.role}-${i}-${msg.content.slice(0, 24)}`}
                  className={`chat-bubble chat-bubble--${msg.role}${blocked ? ' chat-bubble--blocked' : ''}`}
                >
                  <div className="chat-bubble-role">
                    {msg.role === 'user' ? 'Vous' : blocked ? 'Assistant · guardrail' : 'Assistant'}
                  </div>
                  <div className="chat-bubble-content">{msg.content}</div>
                </div>
              )
            })}

            {streamingText !== null && (
              <div className="chat-bubble chat-bubble--assistant chat-bubble--streaming">
                <div className="chat-bubble-role">Assistant</div>
                <div className="chat-bubble-content">
                  {streamingText || (
                    <span className="chat-typing"><span /><span /><span /></span>
                  )}
                </div>
              </div>
            )}

            {loading && streamingText === null && (
              <div className="chat-bubble chat-bubble--assistant">
                <div className="chat-bubble-role">Assistant</div>
                <div className="chat-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}

            {error && (
              <div className="alert alert-error" role="alert">
                <strong>Erreur</strong> — {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form className="chat-input-form" onSubmit={handleSubmit} noValidate>
            <textarea
              className="input textarea chat-textarea"
              rows={3}
              placeholder="Shift+Entrée pour nouvelle ligne, Entrée pour envoyer…"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              aria-label="Message"
            />
            <div className="chat-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleClear}
                disabled={history.length === 0 && streamingText === null}
                title="Effacer la conversation"
              >
                Effacer
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || !input.trim()}
              >
                {loading ? (
                  <>
                    <span className="spinner" aria-hidden />
                    Génération…
                  </>
                ) : (
                  'Envoyer'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
