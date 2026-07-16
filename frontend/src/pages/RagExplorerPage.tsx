import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { queryRag } from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import { appendAudit } from '@/utils/auditLog'
import { useToast } from '@/components/Toast'
import type { LanguageCode, RagQueryResponse, Sector } from '@/types/api'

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
  if (/paie|payday|tontine|marché|market|deuil|funeral/.test(low)) tags.push('événement')
  if (/weh|wack|nkap|dey|abeg|fit|soft|go /.test(low)) tags.push('vernaculaire')
  if (/santé|health|bien-être|wellness/.test(low)) tags.push('santé')
  if (/data|airtime|telco|opérateur/.test(low)) tags.push('telco')
  if (tags.length === 0) tags.push('lexique')
  return tags
}

export default function RagExplorerPage() {
  const toast = useToast()
  const [query, setQuery] = useState('offre fidélité points')
  const [sector, setSector] = useState<Sector>('RETAIL')
  const [language, setLanguage] = useState<LanguageCode>('fr')
  const [topK, setTopK] = useState(4)
  const [result, setResult] = useState<RagQueryResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterTag, setFilterTag] = useState<string | 'all'>('all')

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

  async function runQuery(q: string, sec: Sector, lang: LanguageCode, k: number) {
    const trimmed = q.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setResult(null)
    setFilterTag('all')
    try {
      const resp = await queryRag({
        query: trimmed,
        sector: sec,
        language_code: lang,
        top_k: k,
      })
      setResult(resp)
      appendAudit('rag', `RAG · ${resp.retrieved_count} chunk(s)`, {
        sector: sec,
        language: lang,
      })
      toast(`${resp.retrieved_count} chunk(s) récupéré(s)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runQuery(query, sector, language, topK)
  }

  function applyExample(ex: (typeof EXAMPLE_QUERIES)[number]) {
    setQuery(ex.query)
    setSector(ex.sector)
    setLanguage(ex.language)
    void runQuery(ex.query, ex.sector, ex.language, topK)
  }

  return (
    <div className="page rag-page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Intelligence</p>
          <h1>RAG Explorer</h1>
          <p className="page-subtitle">
            Explorez le lexique culturel injecté dans les prompts —{' '}
            <Link to="/chat" className="chat-link">tester dans le chat</Link>
            {' · '}
            <code>POST /rag/query</code>
          </p>
        </div>
      </header>

      <section className="kpi-grid kpi-grid--dash" aria-label="Stats corpus">
        <div className="kpi-card">
          <div className="kpi-label">Secteurs</div>
          <div className="kpi-value">{CORPUS_STATS.sectors}</div>
          <div className="kpi-hint">Lexique embarqué</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Langues</div>
          <div className="kpi-value">{CORPUS_STATS.languages}</div>
          <div className="kpi-hint">fr · en · camfr · pidgin</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Chunks ≈</div>
          <div className="kpi-value">{CORPUS_STATS.approxChunks}</div>
          <div className="kpi-hint">phrases sectorielles</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Catégories</div>
          <div className="kpi-value">{CORPUS_STATS.categories.length}</div>
          <div className="kpi-hint">{CORPUS_STATS.categories.join(' · ')}</div>
        </div>
      </section>

      <div className="scenario-row" aria-label="Exemples de requêtes">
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

      <div className="page-body">
        <section className="panel form-card dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Requête</h2>
            <span className="dash-panel-meta">top_k={topK}</span>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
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
            <div className="field-row gap-md">
              <div className="field flex-1">
                <label htmlFor="rag-sector">Secteur</label>
                <select
                  id="rag-sector"
                  className="input"
                  value={sector}
                  onChange={e => setSector(e.target.value as Sector)}
                >
                  {SECTORS.map(s => (
                    <option key={s} value={s}>{sectorLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div className="field flex-1">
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
            </div>
            <div className="field">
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
            </div>
            <button
              type="submit"
              className="btn btn-primary w-full"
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
          </form>
        </section>

        <section className="panel result-card dash-panel" aria-live="polite">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Chunks scorés</h2>
            <span className="dash-panel-meta">
              {result ? `${result.retrieved_count} trouvé(s)` : '—'}
            </span>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <strong>Erreur</strong> — {error}
            </div>
          )}

          {loading && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Récupération du contexte culturel…</p>
            </div>
          )}

          {!result && !error && !loading && (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden>◈</span>
              <p>Lancez une requête ou cliquez un exemple ci-dessus</p>
              <p className="empty-hint">
                Les scores de pertinence sont estimés côté client (overlap lexical + rang).
              </p>
            </div>
          )}

          {result && (
            <>
              {allTags.length > 0 && (
                <div className="filter-chips" style={{ marginBottom: '0.75rem' }}>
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
                <div className="empty-state">
                  <p>Aucun chunk pour ce filtre</p>
                </div>
              ) : (
                visible.map(c => (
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
                ))
              )}
            </>
          )}
        </section>
      </div>

      {assembled && (
        <section className="panel dash-panel">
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
            <strong>{sectorLabel(sector)}</strong> / <strong>{language}</strong>.
          </p>
          <pre className="rag-context-pre">
            <span className="ctx-label"># RAG context · {sector} · {language}</span>
            {'\n\n'}
            {assembled}
          </pre>
        </section>
      )}
    </div>
  )
}
