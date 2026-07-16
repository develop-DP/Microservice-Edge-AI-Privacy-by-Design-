import { useMemo, useRef, useState } from 'react'
import {
  clearAuditLog,
  exportAuditJson,
  importAuditJson,
  listAuditEntries,
  type AuditKind,
} from '@/utils/auditLog'
import Modal from '@/components/Modal'
import Pagination from '@/components/Pagination'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/components/Toast'
import {
  IconDownload,
  IconLogs,
  IconSearch,
  IconSort,
  IconTrash,
  IconUpload,
} from '@/components/icons'

const KINDS: { id: AuditKind | 'all'; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'incentive', label: 'Incitation' },
  { id: 'chat', label: 'Chat' },
  { id: 'rag', label: 'RAG' },
  { id: 'benchmark', label: 'Benchmark' },
  { id: 'guardrail', label: 'Guardrails' },
  { id: 'system', label: 'Système' },
]

function kindBadgeTone(kind: AuditKind): string {
  switch (kind) {
    case 'guardrail':
      return 'amber'
    case 'benchmark':
      return 'violet'
    case 'incentive':
      return 'green'
    case 'chat':
      return 'blue'
    case 'rag':
      return 'blue'
    default:
      return 'muted'
  }
}

export default function AuditPage() {
  const [filter, setFilter] = useState<AuditKind | 'all'>('all')
  const [search, setSearch] = useState('')
  const [sortDesc, setSortDesc] = useState(true)
  const [tick, setTick] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [importMsg, setImportMsg] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const toast = useToast()

  const allEntries = useMemo(() => {
    void tick
    return listAuditEntries()
  }, [tick])

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: allEntries.length }
    for (const e of allEntries) {
      map[e.kind] = (map[e.kind] ?? 0) + 1
    }
    return map
  }, [allEntries])

  const entries = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = filter === 'all' ? allEntries : allEntries.filter(e => e.kind === filter)
    if (q) {
      list = list.filter(
        e =>
          e.summary.toLowerCase().includes(q) ||
          (e.detail && JSON.stringify(e.detail).toLowerCase().includes(q)),
      )
    }
    return sortDesc ? list : [...list].reverse()
  }, [allEntries, filter, search, sortDesc])

  const pager = usePagination(entries, {
    pageSize: 10,
    resetKey: `${filter}|${search}|${sortDesc}`,
  })

  function refresh() {
    setTick(t => t + 1)
  }

  function handleClear() {
    if (!confirm('Effacer le journal de session ?')) return
    clearAuditLog()
    toast('Journal de session effacé', 'info')
    refresh()
  }

  function handleExport() {
    const blob = new Blob([exportAuditJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `edgeia-audit-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast('Journal exporté en JSON')
  }

  async function importFile(file: File) {
    setImportMsg(null)
    try {
      const text = await file.text()
      const added = importAuditJson(text)
      setImportMsg(
        added > 0
          ? `${added} entrée(s) importée(s) avec succès.`
          : 'Aucune nouvelle entrée (doublons ignorés).',
      )
      toast(
        added > 0 ? `${added} entrée(s) importée(s)` : 'Aucune nouvelle entrée',
        added > 0 ? 'success' : 'info',
      )
      refresh()
    } catch (err) {
      setImportMsg(
        `Import impossible — ${err instanceof Error ? err.message : 'fichier invalide'}`,
      )
      toast('Import impossible — fichier invalide', 'error')
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void importFile(file)
  }

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Preuve &amp; système</p>
          <h1>Journaux &amp; Audit</h1>
          <p className="page-subtitle">
            Journal local de session (Zero-PII) — UUID tronqués, scores, latences, checks
            guardrail
          </p>
        </div>
        <div className="dash-home-tools">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setImportMsg(null)
              setImportOpen(true)
            }}
          >
            <IconUpload size={15} />
            Importer
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleExport}
            disabled={allEntries.length === 0}
          >
            <IconDownload size={15} />
            Export JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleClear}
            disabled={allEntries.length === 0}
          >
            <IconTrash size={15} />
            Effacer
          </button>
        </div>
      </header>

      <section className="panel dash-panel">
        <div className="list-toolbar">
          <div className="list-search">
            <span className="list-search-icon" aria-hidden>
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              className="input"
              placeholder="Rechercher dans le journal…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Rechercher une entrée"
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setSortDesc(v => !v)}
            title="Inverser l'ordre"
          >
            <IconSort size={15} />
            {sortDesc ? 'Plus récents' : 'Plus anciens'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={refresh}>
            Rafraîchir
          </button>
        </div>

        <div className="filter-chips" role="group" aria-label="Filtrer par type">
          {KINDS.map(k => (
            <button
              key={k.id}
              type="button"
              className={`filter-chip${filter === k.id ? ' is-active' : ''}`}
              onClick={() => setFilter(k.id)}
            >
              {k.label} <span className="filter-chip-count">({counts[k.id] ?? 0})</span>
            </button>
          ))}
        </div>

        {entries.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden>
              <IconLogs size={26} />
            </span>
            <p>
              {allEntries.length === 0
                ? 'Aucune entrée — générez une incitation, chattez, interrogez le RAG, lancez un benchmark ou testez un guardrail'
                : 'Aucune entrée ne correspond à la recherche ou au filtre'}
            </p>
            {allEntries.length > 0 && (
              <button
                type="button"
                className="empty-example"
                onClick={() => {
                  setSearch('')
                  setFilter('all')
                }}
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="pastel-list" style={{ gap: '0.65rem' }}>
              {pager.pageItems.map(e => (
              <li key={e.id} className="item-card" style={{ padding: '0.85rem 1rem' }}>
                <div className="item-card-main">
                  <div className="item-card-title" style={{ fontSize: '0.92rem' }}>
                    {e.summary}
                    <span className={`status-badge status-badge--${kindBadgeTone(e.kind)}`}>
                      {KINDS.find(k => k.id === e.kind)?.label ?? e.kind}
                    </span>
                  </div>
                  <div className="item-card-meta">
                    <span>{new Date(e.at).toLocaleString()}</span>
                  </div>
                  {e.detail && (
                    <code className="delivery-tracking">{JSON.stringify(e.detail)}</code>
                  )}
                </div>
              </li>
              ))}
            </ul>
            <Pagination
              page={pager.page}
              pageCount={pager.pageCount}
              total={pager.total}
              from={pager.from}
              to={pager.to}
              pageSize={pager.pageSize}
              canPrev={pager.canPrev}
              canNext={pager.canNext}
              onPage={pager.setPage}
              onPrev={pager.prev}
              onNext={pager.next}
              onPageSize={pager.setPageSize}
              itemLabel="entrées"
            />
          </>
        )}
      </section>

      <Modal
        open={importOpen}
        title="Importer un journal d'audit"
        onClose={() => setImportOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileRef.current?.click()}
            >
              Choisir un fichier
            </button>
          </>
        }
      >
        <div
          className={`modal-dropzone${dragOver ? ' is-over' : ''}`}
          onDragOver={e => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click()
          }}
          aria-label="Zone de dépôt de fichier"
        >
          <span className="modal-dropzone-icon" aria-hidden>
            <IconUpload size={30} />
          </span>
          <strong>Glissez-déposez votre fichier JSON ici</strong>
          <span>ou cliquez pour parcourir</span>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={e => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
            e.target.value = ''
          }}
        />
        {importMsg && (
          <div
            className={importMsg.startsWith('Import impossible') ? 'alert alert-error' : 'modal-info'}
            role="status"
          >
            {importMsg}
          </div>
        )}
        <div className="modal-info">
          <strong>Format du fichier JSON</strong>
          <ul>
            <li>Export généré par « Export JSON » sur cette page.</li>
            <li>Tableau d&apos;entrées : id, at (ISO), kind, summary, detail.</li>
            <li>Les doublons (même id) sont ignorés — Zero-PII garanti.</li>
          </ul>
        </div>
      </Modal>
    </div>
  )
}
