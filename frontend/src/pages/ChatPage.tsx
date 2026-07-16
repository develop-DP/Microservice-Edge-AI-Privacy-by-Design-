import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createChatCompletion,
  createChatCompletionStream,
  fetchAiHealth,
  listChatModels,
} from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import { appendAudit } from '@/utils/auditLog'
import { useToast } from '@/components/Toast'
import { IconDownload, IconFile, IconTrash } from '@/components/icons'
import type {
  AiHealthResponse,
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

/** Message affiché : ChatMessage + horodatage local (jamais envoyé à l'API). */
type UiMessage = ChatMessage & { at: string }

/** Suggestions réalistes du domaine fidélisation Cameroun / mobile money. */
const PROMPT_SUGGESTIONS: { label: string; prompt: string }[] = [
  {
    label: 'Relance mobile money (camfranglais)',
    prompt:
      'Rédige un SMS de relance fidélité en camfranglais pour un client qui a [SOLDE_POINTS] points mobile money non utilisés — ton amical, max 160 caractères.',
  },
  {
    label: 'Offre jour de paie',
    prompt:
      'Propose un message push pour le jour de paie : inciter [CIVILITE] à convertir [SOLDE_POINTS] points en réduction data chez [NOM_SECTEUR].',
  },
  {
    label: 'Passage banque → santé',
    prompt:
      'Un client du secteur banque n’a jamais utilisé ses points en pharmacie. Rédige une incitation Zero-PII pour un passage vers le secteur santé.',
  },
  {
    label: 'Ton pendant un deuil',
    prompt:
      'Quel ton adopter pour communiquer pendant une période de deuil au Cameroun ? Donne un exemple de message sobre et respectueux.',
  },
  {
    label: 'Tontine & fidélité',
    prompt:
      'Explique comment adapter une offre de fidélité la semaine de la tontine, puis rédige un exemple de SMS en français.',
  },
]

function nowIso(): string {
  return new Date().toISOString()
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export default function ChatPage() {
  const [input,      setInput]      = useState('')
  const [history,    setHistory]    = useState<UiMessage[]>([])
  const [sector,     setSector]     = useState<Sector>('TELCO')
  const [language,   setLanguage]   = useState<LanguageCode>('fr')
  const [useRag,     setUseRag]     = useState(true)
  const [guardrails, setGuardrails] = useState(true)
  const [stream,     setStream]     = useState(true)
  const [temperature, setTemperature] = useState(0.2)
  const [maxTokens,  setMaxTokens]  = useState(200)
  const [models,     setModels]     = useState<ChatModelsResponse | null>(null)
  const [health,     setHealth]     = useState<AiHealthResponse | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [streamingText, setStreamingText] = useState<string | null>(null)
  const toast = useToast()

  const [lastMeta, setLastMeta] = useState<{
    inferenceMs: number
    ragChunks: number
    guardrailBlocked: boolean
    stubMode: boolean
    tokens: number
    modelId: string
  } | null>(null)
  const [healthLoading, setHealthLoading] = useState(false)

  const bottomRef = useRef<HTMLDivElement>(null)
  const historyBeforeSubmit = useRef<UiMessage[]>([])

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true)
    try {
      const h = await fetchAiHealth()
      setHealth(h)
    } catch {
      setHealth(null)
    } finally {
      setHealthLoading(false)
    }
  }, [])

  useEffect(() => {
    listChatModels()
      .then(setModels)
      .catch(() => setModels(null))
    void refreshHealth()
  }, [refreshHealth])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, loading, streamingText])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const userText = input.trim()
    if (!userText) return

    const userMsg: UiMessage = { role: 'user', content: userText, at: nowIso() }
    const nextHistory = [...history, userMsg]
    historyBeforeSubmit.current = history
    setHistory(nextHistory)
    setInput('')
    setLoading(true)
    setError(null)
    setLastMeta(null)
    setStreamingText(stream ? '' : null)

    const payload = {
      messages: [SYSTEM_MSG, ...nextHistory.map(({ role, content }) => ({ role, content }))],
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
        const assistantMsg: UiMessage = {
          role: 'assistant',
          content: content || '(réponse vide)',
          at: nowIso(),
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
            modelId:          modelInfo?.id ?? 'edgeia-local',
          })
          appendAudit('chat', `Chat SSE · ${meta.inference_ms} ms`, {
            rag: meta.rag_chunks_used,
            blocked: meta.guardrail_blocked,
            stub: meta.stub_mode,
          })
        } else {
          appendAudit('chat', 'Chat SSE terminé')
        }
      } else {
        const resp = await createChatCompletion(payload)
        const assistantMsg: UiMessage = {
          role: 'assistant',
          content: resp.choices[0]?.message?.content ?? '(réponse vide)',
          at: nowIso(),
        }
        setHistory([...nextHistory, assistantMsg])
        setLastMeta({
          inferenceMs:      resp.inference_ms,
          ragChunks:        resp.rag_chunks_used,
          guardrailBlocked: resp.guardrail_blocked,
          stubMode:         resp.stub_mode,
          tokens:           resp.usage.total_tokens,
          modelId:          resp.model ?? modelInfo?.id ?? 'edgeia-local',
        })
        appendAudit('chat', `Chat · ${resp.inference_ms} ms`, {
          rag: resp.rag_chunks_used,
          blocked: resp.guardrail_blocked,
          stub: resp.stub_mode,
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

  function handleExport() {
    const payload = {
      exportedAt: nowIso(),
      settings: { sector, language, useRag, guardrails, temperature, maxTokens },
      lastMeta,
      messages: history,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `edgeia-chat-${new Date().toISOString().slice(0, 16).replace(':', 'h')}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast('Conversation exportée en JSON')
  }

  function copyMessage(content: string) {
    void navigator.clipboard
      .writeText(content)
      .then(() => toast('Message copié', 'info'))
      .catch(() => toast('Copie impossible', 'error'))
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit(e as unknown as React.FormEvent)
    }
  }

  const modelInfo = models?.data?.[0]
  const lastAssistantBlocked = lastMeta?.guardrailBlocked === true
  const ggufOk = health != null && !health.stub_mode && health.model_loaded

  return (
    <div className="page chat-page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Intelligence</p>
          <h1>Chat AI local</h1>
          <p className="page-subtitle">
            Poste de test du SLM embarqué — GGUF local, contexte culturel RAG et garde-fous
            Zero-PII{stream ? ' · flux SSE temps réel' : ''}.
          </p>
        </div>
        <div className="dash-home-tools">
          {health === null ? (
            <span className="svc-chip">
              <span className="svc-chip-dot" />
              Service AI : inconnu
            </span>
          ) : (
            <span className={`svc-chip ${ggufOk ? 'is-ok' : 'is-warn'}`}>
              <span className="svc-chip-dot" />
              {ggufOk
                ? `GGUF chargé · ${health.n_threads} threads`
                : health.stub_mode
                  ? 'Mode stub (réponses simulées)'
                  : 'Modèle non chargé'}
            </span>
          )}
          {health?.rag_backend && (
            <span className="svc-chip is-ok">
              <span className="svc-chip-dot" />
              RAG {health.rag_backend}
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => void refreshHealth()}
            disabled={healthLoading}
            title="Actualiser la santé AI"
          >
            {healthLoading ? '…' : '↻'}
          </button>
        </div>
      </header>

      {modelInfo && (
        <div className="model-banner">
          <span>Modèle&nbsp;<strong>{modelInfo.id}</strong></span>
          <span className={`pill ${modelInfo.stub_mode ? 'pill-warn' : 'pill-ok'}`}>
            {modelInfo.stub_mode
              ? 'Stub Zero-PII (aucun GGUF chargé)'
              : 'GGUF chargé'}
          </span>
          <span className="pill pill-muted">RAG&nbsp;{modelInfo.rag_backend ?? 'local'}</span>
          <Link to="/dashboard" className="chat-link" style={{ marginLeft: 'auto' }}>
            Santé services →
          </Link>
        </div>
      )}

      {lastMeta && (
        <div className="chat-meta-strip" aria-label="Dernière réponse">
          <span className="pill pill-muted">{lastMeta.modelId}</span>
          <span className="pill pill-muted">{lastMeta.inferenceMs} ms</span>
          <span className="pill pill-muted">
            RAG {lastMeta.ragChunks} chunk(s)
            {lastMeta.ragChunks > 0 && (
              <>
                {' · '}
                <Link to="/rag" className="chat-link">sources</Link>
              </>
            )}
          </span>
          <span className={`pill ${lastMeta.guardrailBlocked ? 'pill-warn' : 'pill-ok'}`}>
            {lastMeta.guardrailBlocked ? 'Guardrail déclenché' : 'Guardrails OK'}
          </span>
          <span className={`pill ${lastMeta.stubMode ? 'pill-warn' : 'pill-ok'}`}>
            {lastMeta.stubMode ? 'Stub' : 'GGUF'}
          </span>
          <span className="pill pill-muted">{lastMeta.tokens} tokens</span>
          <Link to="/settings" className="chat-link" style={{ fontSize: '0.76rem' }}>
            Paramètres
          </Link>
        </div>
      )}

      <div className="chat-layout">
        <aside className="panel chat-config dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Paramètres du SLM</h2>
            <span className="dash-panel-meta">
              {history.length} msg · {sectorLabel(sector)}
            </span>
          </div>

          <div className="field">
            <span className="field-label-text">Langue / style</span>
            <div className="lang-chip-row" role="group" aria-label="Langue">
              {LANGUAGES.map(l => (
                <button
                  key={l.code}
                  type="button"
                  className={`lang-chip${language === l.code ? ' is-active' : ''}`}
                  onClick={() => setLanguage(l.code)}
                  title={l.label}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="chat-sector">Secteur (contexte RAG)</label>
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
            <div className="range-labels"><span>précis</span><span>créatif</span></div>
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
              Enrichir avec RAG (lexique culturel)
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
                      <Link to="/rag" className="chat-link">explorer</Link>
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
                <span className="metric-label">Modèle</span>
                <span className="metric-value">{lastMeta.modelId}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Mode</span>
                <span className="metric-value">{lastMeta.stubMode ? 'stub' : 'GGUF'}</span>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="chat-meta">
              <div className="chat-meta-title">Historique session</div>
              <ul className="dash-event-mini">
                {history.slice(-4).reverse().map((msg, i) => (
                  <li key={`${msg.at}-${i}`}>
                    <span className="dash-event-dot" />
                    <div>
                      <strong>{msg.role === 'user' ? 'Vous' : 'Assistant'}</strong>
                      <span>
                        {msg.content.slice(0, 48)}
                        {msg.content.length > 48 ? '…' : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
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
                <p>Testez le SLM avec un scénario fidélisation</p>
                <p className="empty-hint">
                  Suggestions Cameroun / mobile money — cliquez pour préremplir&nbsp;:
                </p>
                <div className="placeholder-pills" style={{ justifyContent: 'center' }}>
                  {PROMPT_SUGGESTIONS.map(s => (
                    <button
                      key={s.label}
                      type="button"
                      className="empty-example"
                      style={{ marginTop: 0 }}
                      onClick={() => setInput(s.prompt)}
                      title={s.prompt}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {history.map((msg, i) => {
              const isLastAssistant =
                msg.role === 'assistant' && i === history.length - 1
              const blocked = isLastAssistant && lastAssistantBlocked
              return (
                <div
                  key={`${msg.role}-${i}-${msg.at}`}
                  className={`chat-bubble chat-bubble--${msg.role}${blocked ? ' chat-bubble--blocked' : ''}`}
                >
                  <div className="chat-bubble-head">
                    <div className="chat-bubble-role">
                      {msg.role === 'user' ? 'Vous' : blocked ? 'Assistant · guardrail' : 'Assistant'}
                    </div>
                    <span className="chat-bubble-time">{fmtTime(msg.at)}</span>
                    <button
                      type="button"
                      className="chat-copy"
                      onClick={() => copyMessage(msg.content)}
                      aria-label="Copier ce message"
                      title="Copier"
                    >
                      <IconFile size={12} />
                    </button>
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
                onClick={handleExport}
                disabled={history.length === 0}
                title="Exporter la conversation en JSON"
              >
                <IconDownload size={15} />
                Exporter
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleClear}
                disabled={history.length === 0 && streamingText === null}
                title="Effacer la conversation"
              >
                <IconTrash size={15} />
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
