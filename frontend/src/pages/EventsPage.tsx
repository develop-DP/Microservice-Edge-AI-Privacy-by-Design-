import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createCulturalEvent,
  deleteCulturalEvent,
  listCulturalEvents,
  updateCulturalEvent,
} from '@/api/client'
import { appendAudit } from '@/utils/auditLog'
import { EVENT_LABELS } from '@/constants/options'
import Modal from '@/components/Modal'
import Pagination from '@/components/Pagination'
import { usePagination } from '@/hooks/usePagination'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import {
  IconCalendar,
  IconDots,
  IconEdit,
  IconPlus,
  IconSearch,
  IconSort,
  IconTrash,
} from '@/components/icons'
import type { CulturalContextRequest, CulturalContextResponse } from '@/types/api'

const TONES = ['EMPATHETIC', 'FESTIVE', 'NEUTRAL', 'URGENT'] as const
const TYPES = ['PAYDAY', 'TONTINE', 'MARKET_DAY', 'FUNERAL'] as const

type StatusFilter = 'all' | 'active' | 'upcoming' | 'past'
type SortKey = 'start-desc' | 'start-asc' | 'name'

const emptyForm = (): CulturalContextRequest => ({
  eventType: 'PAYDAY',
  eventName: '',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  toneVector: 'NEUTRAL',
  region: 'CM',
})

function eventStatus(ev: CulturalContextResponse): StatusFilter {
  if (ev.activeToday) return 'active'
  const today = new Date().toISOString().slice(0, 10)
  return ev.startDate > today ? 'upcoming' : 'past'
}

/** Progression temporelle de l'événement (0 % avant, 100 % après). */
function eventProgress(ev: CulturalContextResponse): number {
  const start = new Date(ev.startDate).getTime()
  const end = new Date(ev.endDate).getTime() + 86_400_000
  const now = Date.now()
  if (now <= start) return 0
  if (now >= end) return 100
  return Math.round(((now - start) / Math.max(end - start, 1)) * 100)
}

const STATUS_BADGE: Record<StatusFilter, { label: string; tone: string }> = {
  all: { label: '', tone: 'muted' },
  active: { label: 'En cours', tone: 'green' },
  upcoming: { label: 'À venir', tone: 'blue' },
  past: { label: 'Terminé', tone: 'muted' },
}

export default function EventsPage() {
  const [events, setEvents] = useState<CulturalContextResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<CulturalContextRequest>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>('start-desc')
  const [menuId, setMenuId] = useState<number | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const toast = useToast()

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listCulturalEvents()
      setEvents(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuId(null)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: events.length, active: 0, upcoming: 0, past: 0 }
    for (const ev of events) c[eventStatus(ev)] += 1
    return c
  }, [events])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = events.filter(ev => {
      if (statusFilter !== 'all' && eventStatus(ev) !== statusFilter) return false
      if (!q) return true
      return (
        ev.eventName.toLowerCase().includes(q) ||
        (EVENT_LABELS[ev.eventType] ?? ev.eventType).toLowerCase().includes(q) ||
        ev.region.toLowerCase().includes(q) ||
        ev.toneVector.toLowerCase().includes(q)
      )
    })
    list = [...list].sort((a, b) => {
      switch (sortKey) {
        case 'start-asc':
          return a.startDate.localeCompare(b.startDate)
        case 'name':
          return a.eventName.localeCompare(b.eventName, 'fr')
        default:
          return b.startDate.localeCompare(a.startDate)
      }
    })
    return list
  }, [events, search, statusFilter, sortKey])

  const pager = usePagination(visible, {
    pageSize: 8,
    resetKey: `${search}|${statusFilter}|${sortKey}`,
  })

  function startCreate() {
    setEditingId(null)
    setForm(emptyForm())
    setModalOpen(true)
  }

  function startEdit(ev: CulturalContextResponse) {
    setEditingId(ev.id)
    setForm({
      eventType: ev.eventType,
      eventName: ev.eventName,
      startDate: ev.startDate,
      endDate: ev.endDate,
      toneVector: ev.toneVector,
      region: ev.region,
    })
    setMenuId(null)
    setModalOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (editingId != null) {
        await updateCulturalEvent(editingId, form)
        appendAudit('system', `Événement #${editingId} mis à jour`, { type: form.eventType })
        toast(`Événement « ${form.eventName} » mis à jour`)
      } else {
        await createCulturalEvent(form)
        appendAudit('system', `Événement créé · ${form.eventType}`, { name: form.eventName })
        toast(`Événement « ${form.eventName} » créé`)
      }
      setForm(emptyForm())
      setEditingId(null)
      setModalOpen(false)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur sauvegarde')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Supprimer cet événement culturel ?')) return
    setError(null)
    setMenuId(null)
    try {
      await deleteCulturalEvent(id)
      appendAudit('system', `Événement #${id} supprimé`)
      toast(`Événement #${id} supprimé`, 'info')
      if (editingId === id) {
        setEditingId(null)
        setForm(emptyForm())
        setModalOpen(false)
      }
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur suppression')
    }
  }

  const chips: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Tous' },
    { id: 'active', label: 'En cours' },
    { id: 'upcoming', label: 'À venir' },
    { id: 'past', label: 'Terminés' },
  ]

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Culture</p>
          <h1>Contexte culturel</h1>
          <p className="page-subtitle">
            Calendrier anonymisé (région / type / ton) — influence le score SI(t) et le ton des
            messages.{' '}
            <Link to="/incentives?tab=rules" className="chat-link">Voir la formule</Link>
            {' · '}
            <Link to="/incentives?tab=generation" className="chat-link">Générer</Link>
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={startCreate}>
          <IconPlus size={16} />
          Nouvel événement
        </button>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Erreur</strong> — {error}
        </div>
      )}

      <section className="panel dash-panel">
        <div className="list-toolbar">
          <div className="list-search">
            <span className="list-search-icon" aria-hidden>
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              className="input"
              placeholder="Rechercher par nom, type, région ou ton…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Rechercher un événement"
            />
          </div>
          <label className="btn btn-ghost" style={{ gap: '0.45rem' }}>
            <IconSort size={15} />
            <select
              value={sortKey}
              onChange={e => setSortKey(e.target.value as SortKey)}
              aria-label="Trier"
              style={{
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                color: 'inherit',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="start-desc">Plus récents</option>
              <option value="start-asc">Plus anciens</option>
              <option value="name">Nom A→Z</option>
            </select>
          </label>
        </div>

        <div className="filter-chips" role="group" aria-label="Filtrer par statut">
          {chips.map(c => (
            <button
              key={c.id}
              type="button"
              className={`filter-chip${statusFilter === c.id ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(c.id)}
            >
              {c.label} <span className="filter-chip-count">({counts[c.id]})</span>
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="pastel-list" aria-hidden>
          {[0, 1, 2].map(i => (
            <div key={i} className="item-card">
              <div className="item-card-main">
                <Skeleton width="45%" height="1rem" />
                <Skeleton width="70%" height="0.7rem" />
                <Skeleton width="55%" height="0.7rem" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && visible.length === 0 && (
        <div className="panel dash-panel">
          <div className="empty-state">
            <span className="empty-icon" aria-hidden>
              <IconCalendar size={26} />
            </span>
            <p>
              {events.length === 0
                ? 'Aucun événement culturel enregistré'
                : 'Aucun événement ne correspond à la recherche ou au filtre'}
            </p>
            {events.length === 0 ? (
              <button type="button" className="empty-example" onClick={startCreate}>
                Créer le premier événement
              </button>
            ) : (
              <button
                type="button"
                className="empty-example"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                }}
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        </div>
      )}

      {!loading && visible.length > 0 && (
        <>
          <ul className="pastel-list" style={{ gap: '0.75rem' }}>
          {pager.pageItems.map(ev => {
            const status = eventStatus(ev)
            const badge = STATUS_BADGE[status]
            const progress = eventProgress(ev)
            return (
              <li key={ev.id} className="item-card">
                <div className="item-card-main">
                  <div className="item-card-title">
                    {ev.eventName}
                    <span className={`status-badge status-badge--${badge.tone}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="item-card-meta">
                    <span>
                      Type&nbsp;: <strong>{EVENT_LABELS[ev.eventType] ?? ev.eventType}</strong>
                    </span>
                    <span>
                      Ton&nbsp;: <strong>{ev.toneVector}</strong>
                    </span>
                    <span>
                      Région&nbsp;: <strong>{ev.region}</strong>
                    </span>
                    <span>
                      Période&nbsp;: <strong>{ev.startDate} → {ev.endDate}</strong>
                    </span>
                  </div>
                  <div className="progress-row">
                    <span>Avancement</span>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${progress}%` }} />
                    </div>
                    <span>{progress} %</span>
                  </div>
                </div>
                <div className="item-card-actions">
                  <button type="button" className="btn btn-primary" onClick={() => startEdit(ev)}>
                    Modifier
                  </button>
                  <div className="kebab-menu" ref={menuId === ev.id ? menuRef : undefined}>
                    <button
                      type="button"
                      className="kebab-btn"
                      aria-label={`Actions pour ${ev.eventName}`}
                      aria-expanded={menuId === ev.id}
                      onClick={() => setMenuId(id => (id === ev.id ? null : ev.id))}
                    >
                      <IconDots size={17} />
                    </button>
                    {menuId === ev.id && (
                      <div className="kebab-panel" role="menu">
                        <button
                          type="button"
                          className="kebab-item"
                          role="menuitem"
                          onClick={() => startEdit(ev)}
                        >
                          <IconEdit size={15} />
                          Éditer
                        </button>
                        <button
                          type="button"
                          className="kebab-item kebab-item--danger"
                          role="menuitem"
                          onClick={() => void handleDelete(ev.id)}
                        >
                          <IconTrash size={15} />
                          Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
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
            itemLabel="événements"
          />
        </>
      )}

      <Modal
        open={modalOpen}
        title={editingId != null ? `Modifier l'événement #${editingId}` : 'Nouvel événement culturel'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Annuler
            </button>
            <button
              type="submit"
              form="event-form"
              className="btn btn-primary"
              disabled={saving || !form.eventName.trim()}
            >
              {saving ? 'Enregistrement…' : editingId != null ? 'Mettre à jour' : 'Créer'}
            </button>
          </>
        }
      >
        <form id="event-form" onSubmit={handleSave} noValidate>
          <div className="field">
            <label htmlFor="ev-name">Nom</label>
            <input
              id="ev-name"
              className="input"
              value={form.eventName}
              onChange={e => setForm(f => ({ ...f, eventName: e.target.value }))}
              required
              maxLength={255}
            />
          </div>
          <div className="field-row gap-md">
            <div className="field flex-1">
              <label htmlFor="ev-type">Type</label>
              <select
                id="ev-type"
                className="input"
                value={form.eventType}
                onChange={e => setForm(f => ({ ...f, eventType: e.target.value }))}
              >
                {TYPES.map(t => (
                  <option key={t} value={t}>{EVENT_LABELS[t] ?? t}</option>
                ))}
              </select>
            </div>
            <div className="field flex-1">
              <label htmlFor="ev-tone">Ton</label>
              <select
                id="ev-tone"
                className="input"
                value={form.toneVector}
                onChange={e => setForm(f => ({ ...f, toneVector: e.target.value }))}
              >
                {TONES.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field-row gap-md">
            <div className="field flex-1">
              <label htmlFor="ev-start">Début</label>
              <input
                id="ev-start"
                type="date"
                className="input"
                value={form.startDate}
                onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                required
              />
            </div>
            <div className="field flex-1">
              <label htmlFor="ev-end">Fin</label>
              <input
                id="ev-end"
                type="date"
                className="input"
                value={form.endDate}
                onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                required
              />
            </div>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="ev-region">Région</label>
            <input
              id="ev-region"
              className="input"
              value={form.region}
              onChange={e => setForm(f => ({ ...f, region: e.target.value }))}
              maxLength={32}
              required
            />
          </div>
          <div className="modal-info" style={{ marginTop: '1rem' }}>
            <strong>Zero-PII</strong>
            <ul>
              <li>Aucune donnée personnelle — uniquement type, ton, région et dates.</li>
              <li>Les événements actifs boostent le score SI(t) et adaptent le ton.</li>
            </ul>
          </div>
        </form>
      </Modal>
    </div>
  )
}
