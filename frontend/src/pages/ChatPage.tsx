import { useEffect, useRef, useState } from 'react'
import { createChatCompletion, listChatModels } from '@/api/client'
import type {
  ChatMessage,
  ChatModelsResponse,
  LanguageCode,
  Sector,
} from '@/types/api'

const SECTORS: Sector[] = ['RETAIL', 'HEALTH', 'TRANSPORT']
const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'fr',           label: 'Français'     },
  { code: 'en',           label: 'English'       },
  { code: 'camfranglais', label: 'Camfranglais'  },
  { code: 'pidgin',       label: 'Pidgin'        },
]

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
  const [models,     setModels]     = useState<ChatModelsResponse | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)

  // Métadonnées du dernier tour
  const [lastMeta, setLastMeta] = useState<{
    inferenceMs: number
    ragChunks: number
    guardrailBlocked: boolean
    stubMode: boolean
    tokens: number
  } | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listChatModels()
      .then(setModels)
      .catch(() => setModels(null))
  }, [])

  // Auto-scroll vers le dernier message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, loading])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const userText = input.trim()
    if (!userText) return

    const userMsg: ChatMessage = { role: 'user', content: userText }
    const nextHistory = [...history, userMsg]
    setHistory(nextHistory)
    setInput('')
    setLoading(true)
    setError(null)
    setLastMeta(null)

    try {
      const resp = await createChatCompletion({
        messages: [SYSTEM_MSG, ...nextHistory],
        max_tokens: 200,
        temperature: 0.2,
        sector,
        language_code: language,
        use_rag: useRag,
        apply_guardrails: guardrails,
      })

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
      // Retire le message utilisateur si la requête a échoué
      setHistory(history)
    } finally {
      setLoading(false)
    }
  }

  function handleClear() {
    setHistory([])
    setLastMeta(null)
    setError(null)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit(e as unknown as React.FormEvent)
    }
  }

  const modelInfo = models?.data?.[0]

  return (
    <div className="page chat-page">
      <div className="page-header">
        <h1>Chat AI local</h1>
        <p className="page-subtitle">
          POST <code>/v1/chat/completions</code> — GGUF · RAG · guardrails Zero-PII
        </p>
      </div>

      {/* ── Banner modèle ──────────────────────────────────────────────── */}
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
        {/* ── Panneau gauche : config ────────────────────────────────── */}
        <aside className="card chat-config">
          <h2>Contexte</h2>

          <div className="field">
            <label htmlFor="chat-sector">Secteur (RAG)</label>
            <select
              id="chat-sector"
              className="input"
              value={sector}
              onChange={e => setSector(e.target.value as Sector)}
            >
              {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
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
          </div>

          {/* Méta du dernier tour */}
          {lastMeta && (
            <div className="chat-meta">
              <div className="chat-meta-title">Dernier tour</div>
              <div className="metric-row">
                <span className="metric-label">Latence</span>
                <span className="metric-value">{lastMeta.inferenceMs} ms</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Chunks RAG</span>
                <span className="metric-value">{lastMeta.ragChunks}</span>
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

        {/* ── Panneau droit : historique + saisie ───────────────────── */}
        <div className="chat-main">
          {/* Historique */}
          <div
            className="chat-history"
            role="log"
            aria-live="polite"
            aria-label="Historique de conversation"
          >
            {history.length === 0 && !loading && (
              <div className="empty-state">
                <span className="empty-icon">◎</span>
                <p>Démarrez la conversation ci-dessous</p>
              </div>
            )}

            {history.map((msg, i) => (
              <div
                key={i}
                className={`chat-bubble chat-bubble--${msg.role}`}
              >
                <div className="chat-bubble-role">
                  {msg.role === 'user' ? 'Vous' : 'Assistant'}
                </div>
                <div className="chat-bubble-content">{msg.content}</div>
              </div>
            ))}

            {loading && (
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

          {/* Saisie */}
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
                disabled={history.length === 0}
                title="Effacer la conversation"
              >
                Effacer
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || !input.trim()}
              >
                {loading ? 'Génération…' : 'Envoyer'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
