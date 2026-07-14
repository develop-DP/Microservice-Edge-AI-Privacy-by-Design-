import { useState } from 'react'
import { Link } from 'react-router-dom'
import { queryRag } from '@/api/client'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import type { LanguageCode, RagQueryResponse, Sector } from '@/types/api'

export default function RagExplorerPage() {
  const [query, setQuery] = useState('offre fidélité points')
  const [sector, setSector] = useState<Sector>('RETAIL')
  const [language, setLanguage] = useState<LanguageCode>('fr')
  const [topK, setTopK] = useState(3)
  const [result, setResult] = useState<RagQueryResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return

    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const resp = await queryRag({
        query: q,
        sector,
        language_code: language,
        top_k: topK,
      })
      setResult(resp)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page rag-page page-enter">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Explorateur RAG</h1>
        <p className="page-subtitle">
          Aperçu des chunks lexicaux — <code>POST /rag/query</code>
          {' · '}
          <Link to="/chat" className="chat-link">Ouvrir le chat</Link>
        </p>
      </div>

      <div className="page-body">
        <section className="panel form-card">
          <h2>Requête</h2>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="rag-query">Requête</label>
              <textarea
                id="rag-query"
                className="input textarea"
                rows={3}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Ex. promotion points santé…"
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
                top_k&nbsp;
                <span className="field-value">{topK}</span>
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

            <button type="submit" className="btn btn-primary w-full" disabled={loading || !query.trim()}>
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

        <section className="panel result-card" aria-live="polite">
          <h2>Chunks récupérés</h2>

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
              <p>Lancez une requête pour visualiser le lexique culturel</p>
            </div>
          )}

          {result && (
            <div className="result-content result-reveal">
              <div className="metric-row">
                <span className="metric-label">Chunks trouvés</span>
                <span className="metric-value">{result.retrieved_count}</span>
              </div>

              {result.context_chunks.length === 0 ? (
                <div className="empty-state">
                  <p>Aucun chunk pour cette combinaison secteur / langue</p>
                </div>
              ) : (
                <ol className="rag-chunks">
                  {result.context_chunks.map((chunk, i) => (
                    <li key={i} className="rag-chunk">
                      <span className="rag-chunk-index">Chunk {i + 1}</span>
                      {chunk}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
