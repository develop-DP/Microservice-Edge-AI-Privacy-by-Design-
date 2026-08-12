import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createChatCompletion,
  createChatCompletionStream,
  listChatModels,
  probeAiHealth,
} from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import { appendAudit } from '@/utils/auditLog'
import { useToast } from '@/components/Toast'
import { useNotifications } from '@/components/NotificationStore'
import { IconDownload, IconFile, IconTrash } from '@/components/icons'
import type {
  ChatMessage,
  ChatModelsResponse,
  LanguageCode,
  Sector,
} from '@/types/api'

const SYSTEM_MSG_SMS: ChatMessage = {
  role: 'system',
  content:
    'Tu es un assistant de fidélité Zero-PII. Utilise uniquement les placeholders [CIVILITE], [SOLDE_POINTS] et [NOM_SECTEUR]. N\'invente aucune donnée personnelle. Réponds en une seule ligne SMS.',
}

const SYSTEM_MSG_CONSEIL: ChatMessage = {
  role: 'system',
  content:
    'Tu es un conseiller communication fidélité Zero-PII pour le Cameroun. Réponds clairement (ton, contexte, exemple). Placeholders SMS uniquement dans les exemples : [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]. Varie le phrasé.',
}

type ChatResponseMode = 'auto' | 'sms' | 'conseil'

/** Message affiché : ChatMessage + horodatage local (jamais envoyé à l'API). */
type UiMessage = ChatMessage & { at: string }

/** Suggestions réalistes du domaine fidélisation Cameroun / mobile money. */
const PROMPT_SUGGESTIONS: { label: string; prompt: string; mode?: ChatResponseMode }[] = [
  {
    label: 'Relance mobile money (camfranglais)',
    prompt:
      'Rédige un SMS de relance fidélité en camfranglais pour un client qui a [SOLDE_POINTS] points mobile money non utilisés — ton amical, max 160 caractères.',
    mode: 'sms',
  },
  {
    label: 'Offre jour de paie',
    prompt:
      'Propose un message push pour le jour de paie : inciter [CIVILITE] à convertir [SOLDE_POINTS] points en réduction data chez [NOM_SECTEUR].',
    mode: 'sms',
  },
  {
    label: 'Passage banque → santé',
    prompt:
      'Un client du secteur banque n’a jamais utilisé ses points en pharmacie. Rédige une incitation Zero-PII pour un passage vers le secteur santé.',
    mode: 'sms',
  },
  {
    label: 'Ton pendant un deuil',
    prompt:
      'Quel ton adopter pour communiquer pendant une période de deuil au Cameroun ? Donne un exemple de message sobre et respectueux.',
    mode: 'conseil',
  },
  {
    label: 'Tontine & fidélité',
    prompt:
      'Explique comment adapter une offre de fidélité la semaine de la tontine, puis rédige un exemple de SMS en français.',
    mode: 'conseil',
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
  const [useRag,     setUseRag]     = useState(false)
  const [guardrails, setGuardrails] = useState(true)
  const [stream,     setStream]     = useState(true)
  const [temperature, setTemperature] = useState(0.4)
  const [maxTokens,  setMaxTokens]  = useState(48)
  const [responseMode, setResponseMode] = useState<ChatResponseMode>('auto')
  const [models,     setModels]     = useState<ChatModelsResponse | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [streamingText, setStreamingText] = useState<string | null>(null)
  const toast = useToast()
  const { pushNotif } = useNotifications()

  const [lastMeta, setLastMeta] = useState<{
    inferenceMs: number
    ragChunks: number
    guardrailBlocked: boolean
    stubMode: boolean
    tokens: number
    modelId: string
  } | null>(null)
  const [slmBusy, setSlmBusy] = useState(false)
  const [busyMs, setBusyMs] = useState<number | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const historyBeforeSubmit = useRef<UiMessage[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    listChatModels()
      .then(setModels)
      .catch(() => setModels(null))
  }, [])

  useEffect(() => {
    let cancelled = false
    const tick = () => {
      void probeAiHealth().then(h => {
        if (cancelled || !h) return
        setSlmBusy(!!h.inference_busy)
        setBusyMs(h.busy_ms ?? null)
      })
    }
    tick()
    const id = window.setInterval(tick, 8_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [])

  const [elapsedSec, setElapsedSec] = useState(0)

  useEffect(() => {
    // Remplacer 'smooth' par 'auto' évite les reflows massifs pendant le streaming
    bottomRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [history, loading, streamingText])

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0)
      return
    }
    const timer = setInterval(() => {
      setElapsedSec(s => s + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [loading])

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

    const systemMsg =
      responseMode === 'conseil' ? SYSTEM_MSG_CONSEIL : SYSTEM_MSG_SMS
    const payload = {
      messages: [systemMsg, ...nextHistory.map(({ role, content }) => ({ role, content }))],
      max_tokens: maxTokens,
      temperature,
      top_p: temperature >= 0.7 ? 0.95 : 0.9,
      sector,
      language_code: language,
      use_rag: useRag,
      apply_guardrails: guardrails,
      response_mode: responseMode,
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
      const msg = err instanceof Error ? err.message : 'Erreur inconnue'
      setError(msg)
      setHistory(historyBeforeSubmit.current)
      setStreamingText(null)
      pushNotif('error', 'Chat indisponible', msg.slice(0, 120))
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
      settings: { sector, language, useRag, guardrails, temperature, maxTokens, responseMode },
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

  function applySuggestion(prompt: string, mode?: ChatResponseMode) {
    setInput(prompt)
    if (mode) {
      setResponseMode(mode)
      if (mode === 'conseil' && maxTokens < 120) {
        setMaxTokens(160)
      }
    }
    // Utiliser setTimeout (macrotask) au lieu de rAF évite de forcer un reflow synchrone juste après le rendu
    setTimeout(() => textareaRef.current?.focus(), 10)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit(e as unknown as React.FormEvent)
    }
  }

  const modelInfo = models?.data?.[0]
  const lastAssistantBlocked = lastMeta?.guardrailBlocked === true
  const showEmpty = history.length === 0 && !loading && streamingText === null

  return (
    <div className="page chat-page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Intelligence</p>
          <h1>Chat AI</h1>
          <p className="page-subtitle">
            Poste de travail et de test du SLM embarqué — Contexte culturel et garde-fous Zero-PII.
          </p>
        </div>
      </header>
      {slmBusy && !loading && (
        <div className="status-banner status-banner--warn" role="status">
          <strong>Modèle occupé</strong>
          <span>
            Une autre génération GGUF est en cours
            {busyMs != null && busyMs > 1500
              ? ` depuis ~${Math.round(busyMs / 1000)} s`
              : ''}
            . Une seule inférence à la fois (verrou CPU) — patientez puis réessayez.
          </span>
        </div>
      )}

      {lastMeta && (
        <div className="chat-status-bar" aria-label="Dernier tour">
          <div className="parcours-status">
            <span className="parcours-status-pill">{lastMeta.inferenceMs} ms</span>
            {lastMeta.ragChunks > 0 && (
              <span className="parcours-status-pill">
                RAG {lastMeta.ragChunks} ·{' '}
                <Link to="/rag" className="chat-link">sources</Link>
              </span>
            )}
            <span className={`parcours-status-pill${lastMeta.guardrailBlocked ? ' is-warn' : ' is-ok'}`}>
              {lastMeta.guardrailBlocked ? '⚠ Guardrail' : '✓ Guardrails OK'}
            </span>
          </div>
        </div>
      )}

      <div className="chat-layout page-body--chat">
        <aside className="panel chat-config dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Paramètres</h2>
            <span className="dash-panel-meta">
              {history.length} msg · {sectorLabel(sector)}
            </span>
          </div>

          <p className="parcours-step-hint chat-config-hint">
            Langue et secteur définissent le contexte culturel injecté.
          </p>

          <div className="chat-config-fields">
            <div className="field field--full">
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

            <div className="field field--full">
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
          </div>

          <details className="parcours-more chat-config-more">
            <summary>Options avancées</summary>
            <div className="parcours-more-body">
              <div className="field field--full">
                <span className="field-label-text">Mode de réponse</span>
                <div className="lang-chip-row" role="group" aria-label="Mode de réponse">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'sms', label: 'SMS' },
                      { id: 'conseil', label: 'Conseil' },
                    ] as const
                  ).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      className={`lang-chip${responseMode === m.id ? ' is-active' : ''}`}
                      onClick={() => {
                        setResponseMode(m.id)
                        if (m.id === 'conseil' && maxTokens < 120) setMaxTokens(160)
                      }}
                      title={
                        m.id === 'auto'
                          ? 'Détecte SMS vs conseil selon la question'
                          : m.id === 'sms'
                            ? 'Une ligne Zero-PII (température peu visible)'
                            : 'Réponse ouverte — la température change vraiment le texte'
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="field-hint" style={{ marginTop: '0.35rem' }}>
                  En mode SMS, prompt + polish + stop ligne écrasent souvent la température.
                  Pour « ton de deuil », utilisez Conseil (ou Auto).
                </p>
              </div>

              <div className="chat-config-fields">
                <div className="field">
                  <label htmlFor="chat-temp">
                    Température&nbsp;
                    <span className="field-value">{temperature.toFixed(1)}</span>
                  </label>
                  <input
                    id="chat-temp"
                    type="range"
                    min={0}
                    max={1.5}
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
                    min={40}
                    max={300}
                    step={10}
                    value={maxTokens}
                    onChange={e => setMaxTokens(+e.target.value)}
                    className="range-input"
                  />
                  <div className="range-labels"><span>40</span><span>300</span></div>
                </div>
              </div>

              <div className="field toggles-col">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={useRag}
                    onChange={e => setUseRag(e.target.checked)}
                  />
                  Enrichir avec RAG
                  <span className="field-hint"> (off par défaut — plus rapide sur CPU)</span>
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
            </div>
          </details>

          {lastMeta && (
            <details className="parcours-more chat-config-more">
              <summary>Dernier tour</summary>
              <div className="parcours-more-body">
                <div className="chat-meta">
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
                    <span className="metric-value">{lastMeta.stubMode ? 'stub' : 'local'}</span>
                  </div>
                </div>
              </div>
            </details>
          )}

          {history.length > 0 && (
            <details className="parcours-more chat-config-more">
              <summary>Historique session</summary>
              <div className="parcours-more-body">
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
            </details>
          )}
        </aside>

        <div className="chat-main panel dash-panel">
          <div
            className="chat-history"
            role="log"
            aria-live="polite"
            aria-label="Historique de conversation"
          >
            {showEmpty && (
              <div className="incentive-result-empty chat-empty">
                <span className="empty-icon" aria-hidden>
                  <IconFile size={18} />
                </span>
                <p>Conversation prête</p>
                <p className="empty-hint">
                  Choisissez une suggestion sous la zone de saisie pour démarrer un scénario fidélisation.
                </p>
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
                <div className="chat-typing-row" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div className="chat-typing">
                    <span /><span /><span />
                  </div>
                  <span className="field-hint" style={{ fontSize: '0.8rem' }}>
                    Génération AI en cours… ({elapsedSec}s)
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="alert alert-error chat-error" role="alert">
                <div className="chat-error-body">
                  <strong>
                    {error.toLowerCase().includes('occup') || error.toLowerCase().includes('busy')
                      ? 'SLM occupé'
                      : 'Réponse indisponible'}
                  </strong>
                  <p>
                    {error.toLowerCase().includes('502') ||
                    error.toLowerCase().includes('fetch') ||
                    error.toLowerCase().includes('network')
                      ? 'Le service AI ne répond pas pour le moment.'
                      : error}
                  </p>
                  <p className="chat-error-hint">
                    {error.toLowerCase().includes('occup') || error.toLowerCase().includes('busy')
                      ? 'Une seule génération GGUF à la fois. Laissez finir l’inférence en cours, puis renvoyez. Préférez Incentives « mode rapide » pour la démo fluide.'
                      : 'Vérifiez le statut des services, puis renvoyez le message.'}
                  </p>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form className="chat-input-form" onSubmit={handleSubmit} noValidate>
            {showEmpty && (
              <div className="chat-suggestions" aria-label="Suggestions">
                <span className="chat-suggestions-label">Suggestions</span>
                {PROMPT_SUGGESTIONS.map(s => (
                  <button
                    key={s.label}
                    type="button"
                    className="empty-example"
                    onClick={() => applySuggestion(s.prompt, s.mode)}
                    title={s.prompt}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <textarea
              ref={textareaRef}
              className="input textarea chat-textarea"
              rows={3}
              placeholder="Shift+Entrée pour nouvelle ligne, Entrée pour envoyer…"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              aria-label="Message"
            />
            <div className="chat-actions parcours-nav">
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
              <span className="parcours-nav-spacer" />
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
