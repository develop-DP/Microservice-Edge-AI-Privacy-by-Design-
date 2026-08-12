import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { probeAiHealth, queryRag } from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import { appendAudit } from '@/utils/auditLog'
import { useToast } from '@/components/Toast'
import type { AiHealthResponse, LanguageCode, RagQueryResponse, Sector } from '@/types/api'

type ScoredChunk = {
  index: number
  text: string
  score: number
  tags: string[]
}

const EXAMPLE_QUERIES: { label: string; query: string; sector: Sector; language: LanguageCode }[] = [
  {
    label: 'Fête / payday',
    query: 'jour de paie points fidélité offre',
    sector: 'TELCO',
    language: 'fr',
  },
  {
    label: 'Mobile money',
    query: 'mobile money solde points nkap transfer',
    sector: 'BANKING',
    language: 'camfranglais',
  },
  {
    label: 'Camfranglais retail',
    query: 'panier points wack go redeem boutique',
    sector: 'RETAIL',
    language: 'camfranglais',
  },
  {
    label: 'Tontine',
    query: 'tontine semaine liquidité récompense',
    sector: 'BANKING',
    language: 'fr',
  },
  {
    label: 'Santé Zero-PII',
    query: 'bien-être points visite rendez-vous',
    sector: 'HEALTH',
    language: 'fr',
  },
  {
    label: 'Pidgin market',
    query: 'market points soft basket abeg',
    sector: 'RETAIL',
    language: 'pidgin',
  },
]

/** Stats corpus (lexique embarqué ai-service) — valeurs documentées, pas un appel réseau. */
const CORPUS_STATS = {
  sectors: 7,
  languages: 4,
  approxChunks: 180,
  categories: ['greetings', 'style_guidelines', 'sectors', 'events'],
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2)
}

/** Score de pertinence heuristique (l'API RAG ne renvoie pas de scores). */
function scoreChunk(query: string, chunk: string, rank: number, total: number): number {
  const q = new Set(tokenize(query))
  const c = tokenize(chunk)
  if (q.size === 0) return Math.max(0.35, 1 - rank / Math.max(total, 1))
  let hits = 0
  for (const t of c) if (q.has(t)) hits += 1
  const overlap = hits / q.size
  const position = 1 - rank / Math.max(total, 1)
  return Math.min(0.99, Math.round((0.55 * overlap + 0.35 * position + 0.1) * 100) / 100)
}

function tagChunk(text: string): string[] {
  const tags: string[] = []
  const low = text.toLowerCase()
  if (/point|solde|reward|fidélit/.test(low)) tags.push('fidélité')
  if (/paie|payday|tontine|marché|market|deuil|funeral|ramadan|récolte|harvest|rentrée|diaspora|école|school/.test(low)) tags.push('événement')
  if (/weh|wack|nkap|dey|abeg|fit|soft|go /.test(low)) tags.push('vernaculaire')
  if (/santé|health|bien-être|wellness/.test(low)) tags.push('santé')
  if (/data|airtime|telco|opérateur/.test(low)) tags.push('telco')
  if (tags.length === 0) tags.push('lexique')
  return tags
}

function friendlyRagError(raw: string): { title: string; hint: string } {
  const lower = raw.toLowerCase()
  if (lower.includes('502') || lower.includes('bad gateway')) {
    return {
      title: 'Service RAG temporairement indisponible',
      hint: 'Le service AI ne répond pas. Réessayez dans un instant — le lexique local reprendra dès qu’il sera de retour.',
    }
  }
  if (lower.includes('503') || lower.includes('indisponible')) {
    return {
      title: 'Service temporairement indisponible',
      hint: 'Réessayez dans un instant. Si le problème persiste, consultez le statut AI dans la barre du haut.',
    }
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      title: 'Connexion impossible',
      hint: 'Vérifiez que le frontend atteint le service AI, puis relancez la requête.',
    }
  }
  return {
    title: 'Requête RAG non aboutie',
    hint: 'Ajustez la requête ou réessayez. Si l’erreur revient, le service AI est probablement hors ligne.',
  }
}

export default function RagExplorerPage() {
  const toast = useToast()
  const [query, setQuery] = useState('offre fidélité points')
  const [sectors, setSectors] = useState<Sector[]>(['RETAIL'])
  const [language, setLanguage] = useState<LanguageCode>('fr')
  const [topK, setTopK] = useState(4)
  const [result, setResult] = useState<RagQueryResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterTag, setFilterTag] = useState<string | 'all'>('all')
  const [aiHealth, setAiHealth] = useState<AiHealthResponse | null>(null)

  useEffect(() => {
    void probeAiHealth().then(setAiHealth)
    const id = window.setInterval(() => {
      void probeAiHealth().then(setAiHealth)
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])

  const ragBackend = (aiHealth?.rag_backend || '').toLowerCase()
  const qdrantOk = aiHealth?.qdrant_connected === true && ragBackend === 'qdrant'
  const ragModeLabel = qdrantOk
    ? 'Qdrant (vectoriel)'
    : aiHealth
      ? `Lexique local (${aiHealth.rag_backend || 'lexicon-local'})`
      : 'AI hors ligne'

  const scored = useMemo<ScoredChunk[]>(() => {
    if (!result) return []
    const total = result.context_chunks.length
    return result.context_chunks.map((text, index) => ({
      index,
      text,
      score: scoreChunk(query, text, index, total),
      tags: tagChunk(text),
    }))
  }, [result, query])

  const allTags = useMemo(() => {
    const s = new Set<string>()
    for (const c of scored) for (const t of c.tags) s.add(t)
    return Array.from(s)
  }, [scored])

  const visible = useMemo(
    () =>
      filterTag === 'all' ? scored : scored.filter(c => c.tags.includes(filterTag)),
    [scored, filterTag],
  )

  const assembled = useMemo(() => {
    if (visible.length === 0) return ''
    return visible
      .map(
        (c, i) =>
          `[chunk ${i + 1} · score ${(c.score * 100).toFixed(0)}% · ${c.tags.join(', ')}]\n${c.text}`,
      )
      .join('\n\n---\n\n')
  }, [visible])

  async function runQuery(q: string, secs: Sector[], lang: LanguageCode, k: number) {
    const trimmed = q.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setResult(null)
    setFilterTag('all')
    const targetSectors = secs.length > 0 ? secs : (['RETAIL'] as Sector[])
    try {
      const responses = await Promise.all(
        targetSectors.map(sec =>
          queryRag({
            query: trimmed,
            sector: sec,
            language_code: lang,
            top_k: Math.max(1, Math.ceil(k / targetSectors.length)),
          }).catch(() => null)
        )
      )
      const valid = responses.filter((r): r is RagQueryResponse => r != null)
      const allChunks = Array.from(new Set(valid.flatMap(r => r.context_chunks)))
      const combinedResp: RagQueryResponse = {
        context_chunks: allChunks,
        retrieved_count: allChunks.length,
      }
      setResult(combinedResp)
      appendAudit('rag', `RAG · ${combinedResp.retrieved_count} chunk(s)`, {
        sectors: targetSectors.join(','),
        language: lang,
      })
      toast(`${combinedResp.retrieved_count} chunk(s) récupéré(s) (${targetSectors.join(', ')})`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runQuery(query, sectors, language, topK)
  }

  function applyExample(ex: (typeof EXAMPLE_QUERIES)[number]) {
    setQuery(ex.query)
    setSectors([ex.sector])
    setLanguage(ex.language)
    void runQuery(ex.query, [ex.sector], ex.language, topK)
  }

  function toggleSector(s: Sector) {
    setSectors(prev => {
      if (prev.includes(s)) {
        if (prev.length === 1) return prev // keep at least one
        return prev.filter(x => x !== s)
      }
      return [...prev, s]
    })
  }

  const errorUi = error ? friendlyRagError(error) : null

  return (
    <div className="page rag-page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Intelligence</p>
          <h1>Explorateur RAG</h1>
          <p className="page-subtitle">
            Mode actuel : <strong>{ragModeLabel}</strong>
            {qdrantOk
              ? ' — embeddings Qdrant.'
              : ' — corpus embarqué (pas de revendication Qdrant).'}{' '}
            <Link to="/chat" className="chat-link">
              tester dans le chat
            </Link>
            {' · '}
            <code>CHECK-RAG.cmd</code>
          </p>
        </div>
      </header>

      <section className="rag-kpi-strip" aria-label="Stats corpus">
        <div className="rag-kpi">
          <span className="rag-kpi-label">Secteurs</span>
          <strong className="rag-kpi-value">{CORPUS_STATS.sectors}</strong>
          <em className="rag-kpi-hint">Lexique embarqué</em>
        </div>
        <div className="rag-kpi">
          <span className="rag-kpi-label">Langues</span>
          <strong className="rag-kpi-value">{CORPUS_STATS.languages}</strong>
          <em className="rag-kpi-hint">fr · en · camfr · pidgin</em>
        </div>
        <div className="rag-kpi">
          <span className="rag-kpi-label">Chunks ≈</span>
          <strong className="rag-kpi-value">{CORPUS_STATS.approxChunks}</strong>
          <em className="rag-kpi-hint">phrases sectorielles</em>
        </div>
        <div className="rag-kpi">
          <span className="rag-kpi-label">Catégories</span>
          <strong className="rag-kpi-value">{CORPUS_STATS.categories.length}</strong>
          <em className="rag-kpi-hint">{CORPUS_STATS.categories.join(' · ')}</em>
        </div>
      </section>

      <div className="page-body page-body--rag">
        <section className="panel form-card dash-panel rag-query-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Requête</h2>
            <span className="dash-panel-meta">top_k={topK}</span>
          </div>

          <p className="parcours-step-hint">
            Filtrez par secteur et langue, puis interrogez le corpus culturel.
          </p>

          <div className="scenario-row rag-examples" aria-label="Exemples de requêtes">
            {EXAMPLE_QUERIES.map(ex => (
              <button
                key={ex.label}
                type="button"
                className="filter-chip"
                onClick={() => applyExample(ex)}
                disabled={loading}
              >
                {ex.label}
              </button>
            ))}
          </div>

          <form className="rag-form" onSubmit={handleSubmit} noValidate>
            <div className="rag-fields">
              <div className="field field--full">
                <label htmlFor="rag-query">Recherche</label>
                <textarea
                  id="rag-query"
                  className="input textarea"
                  rows={3}
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Ex. promotion points santé, tontine, camfranglais…"
                />
              </div>
              <div className="field field--full">
                <span className="field-label-text">Secteurs (multi-sélection)</span>
                <div className="lang-chip-row" role="group" aria-label="Secteurs">
                  {SECTORS.map(s => {
                    const active = sectors.includes(s)
                    return (
                      <button
                        key={s}
                        type="button"
                        className={`lang-chip${active ? ' is-active' : ''}`}
                        onClick={() => toggleSector(s)}
                      >
                        {sectorLabel(s)}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="field">
                <label htmlFor="rag-lang">Langue</label>
                <select
                  id="rag-lang"
                  className="input"
                  value={language}
                  onChange={e => setLanguage(e.target.value as LanguageCode)}
                >
                  {LANGUAGES.map(l => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>
              <div className="field field--full">
                <label htmlFor="rag-topk">
                  top_k&nbsp;<span className="field-value">{topK}</span>
                </label>
                <input
                  id="rag-topk"
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={topK}
                  onChange={e => setTopK(+e.target.value)}
                  className="range-input"
                />
                <div className="range-labels"><span>1</span><span>8</span></div>
              </div>
            </div>

            <div className="parcours-nav rag-form-nav">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || !query.trim()}
              >
                {loading ? (
                  <>
                    <span className="spinner" aria-hidden />
                    Recherche…
                  </>
                ) : (
                  'Interroger le RAG'
                )}
              </button>
            </div>
          </form>
        </section>

        <section className="panel result-card dash-panel rag-results-panel" aria-live="polite">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Chunks scorés</h2>
            <span className="dash-panel-meta">
              {result ? `${result.retrieved_count} trouvé(s)` : '—'}
            </span>
          </div>

          {error && errorUi && (
            <div className="alert alert-error rag-error" role="alert">
              <div className="rag-error-body">
                <strong>{errorUi.title}</strong>
                <p className="rag-error-detail">{error}</p>
                <p className="rag-error-hint">{errorUi.hint}</p>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={loading || !query.trim()}
                  onClick={() => void runQuery(query, sectors, language, topK)}
                >
                  Réessayer
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Récupération du contexte culturel…</p>
            </div>
          )}

          {!result && !error && !loading && (
            <div className="incentive-result-empty rag-empty">
              <span className="empty-icon" aria-hidden>◈</span>
              <p>Aucun chunk pour l’instant</p>
              <p className="empty-hint">
                Lancez une requête ou choisissez un exemple. Les scores de pertinence sont estimés côté client.
              </p>
            </div>
          )}

          {result && (
            <div className="rag-results-body">
              {allTags.length > 0 && (
                <div className="filter-chips">
                  <button
                    type="button"
                    className={`filter-chip${filterTag === 'all' ? ' is-active' : ''}`}
                    onClick={() => setFilterTag('all')}
                  >
                    Tous ({scored.length})
                  </button>
                  {allTags.map(t => (
                    <button
                      key={t}
                      type="button"
                      className={`filter-chip${filterTag === t ? ' is-active' : ''}`}
                      onClick={() => setFilterTag(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}

              {visible.length === 0 ? (
                <div className="incentive-result-empty rag-empty rag-empty--compact">
                  <p>Aucun chunk pour ce filtre</p>
                </div>
              ) : (
                <div className="rag-chunk-list">
                  {visible.map(c => (
                    <article key={c.index} className="rag-result">
                      <div className="rag-result-head">
                        <span className="rag-result-rank">{c.index + 1}</span>
                        {c.tags.map(t => (
                          <span key={t} className="status-badge status-badge--violet">{t}</span>
                        ))}
                        <div className="rag-result-score">
                          <div className="weight-track">
                            <div
                              className="weight-fill weight-fill--green"
                              style={{ width: `${c.score * 100}%` }}
                            />
                          </div>
                          <strong>{(c.score * 100).toFixed(0)} %</strong>
                        </div>
                      </div>
                      <p className="rag-result-text">{c.text}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {assembled && (
        <section className="panel dash-panel rag-assembled">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Contexte assemblé (prompt)</h2>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                void navigator.clipboard
                  .writeText(assembled)
                  .then(() => toast('Contexte copié', 'info'))
                  .catch(() => toast('Copie impossible', 'error'))
              }}
            >
              Copier
            </button>
          </div>
          <p className="panel-subtitle">
            Texte qui serait injecté dans le system prompt du SLM pour secteur{' '}
            <strong>{sectors.map(s => sectorLabel(s)).join(', ')}</strong> / <strong>{language}</strong>.
          </p>
          <pre className="rag-context-pre">
            <span className="ctx-label"># RAG context · {sectors.join(', ')} · {language}</span>
            {'\n\n'}
            {assembled}
          </pre>
        </section>
      )}
    </div>
  )
}
