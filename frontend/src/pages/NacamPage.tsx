import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchNacamCatalog } from '@/api/client'
import { sectorLabel } from '@/constants/options'
import type { NacamCatalogResponse, NacamSectionDto, Sector } from '@/types/api'

type Filter = 'all' | 'mapped' | 'null'

export default function NacamPage() {
  const [catalog, setCatalog] = useState<NacamCatalogResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    fetchNacamCatalog()
      .then(setCatalog)
      .catch(err => setError(err instanceof Error ? err.message : 'Catalogue NACAM indisponible'))
  }, [])

  const sections = useMemo(() => {
    const list = catalog?.sections ?? []
    if (filter === 'mapped') return list.filter(s => s.edgeiaSector)
    if (filter === 'null') return list.filter(s => !s.edgeiaSector)
    return list
  }, [catalog, filter])

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Référence soutenance</p>
          <h1>NACAM Rév.1</h1>
          <p className="page-subtitle">
            Catalogue INS (hors nav principale). Le job fidélité utilise le sélecteur
            dans <Link to="/incentives">Incitations</Link> + le bloc prompt qualité.
            18 sections ; 7 mappées EdgeIA, le reste <code>null</code>.
            Départements (Classeur1) : RAG <code>kind=region</code>.
          </p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">{error}</div>
      )}

      <div className="page-tabs" role="tablist" aria-label="Filtre NACAM">
        <button
          type="button"
          className={`page-tab${filter === 'all' ? ' is-active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Toutes ({catalog?.sections.length ?? 0})
        </button>
        <button
          type="button"
          className={`page-tab${filter === 'mapped' ? ' is-active' : ''}`}
          onClick={() => setFilter('mapped')}
        >
          Mappées EdgeIA
        </button>
        <button
          type="button"
          className={`page-tab${filter === 'null' ? ' is-active' : ''}`}
          onClick={() => setFilter('null')}
        >
          edgeia_sector = null
        </button>
      </div>

      <p className="field-hint">
        {catalog?.policy}{' '}
        <Link to="/incentives" className="chat-link">Utiliser dans Incitations</Link>
      </p>

      <div className="dash-panel-stack">
        {sections.map(sec => (
          <SectionCard
            key={sec.section}
            sec={sec}
            open={open === sec.section}
            onToggle={() => setOpen(open === sec.section ? null : sec.section)}
          />
        ))}
      </div>
    </div>
  )
}

function SectionCard({
  sec,
  open,
  onToggle,
}: {
  sec: NacamSectionDto
  open: boolean
  onToggle: () => void
}) {
  return (
    <article className="dash-panel">
      <button type="button" className="dash-panel-head" onClick={onToggle} style={{ width: '100%', textAlign: 'left' }}>
        <strong>Section {sec.section}</strong>
        {' · '}
        {sec.edgeiaSector
          ? sectorLabel(sec.edgeiaSector as Sector)
          : <code>null</code>}
        {sec.nacamCodes ? ` · codes ${sec.nacamCodes}` : ''}
        <p className="page-subtitle" style={{ margin: '0.35rem 0 0' }}>{sec.label}</p>
      </button>
      {open && (
        <div className="dash-panel-body">
          <h3>Branches</h3>
          <ul>
            {(sec.subsectors ?? []).map(b => <li key={b}>{b}</li>)}
          </ul>
          <h3>Types d’activité (exemples, pas PII)</h3>
          <ul>
            {(sec.activityTypes ?? []).map(a => <li key={a}>{a}</li>)}
          </ul>
          <p className="field-hint">classeur1 = {String(sec.classeur1)}</p>
        </div>
      )}
    </article>
  )
}
