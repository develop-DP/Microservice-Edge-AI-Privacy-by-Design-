import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { appendAudit } from '@/utils/auditLog'
import { EVENT_LABELS } from '@/constants/options'
import Modal from '@/components/Modal'
import CalendarView from '@/components/CalendarView'
import { useToast } from '@/components/Toast'
import {
  IconCalendar,
  IconList,
  IconPlus,
} from '@/components/icons'
import { useCulturalEventsStore } from '@/store/culturalEventsStore'
import type { CulturalContextRequest, CulturalContextResponse } from '@/types/api'

const TONES = ['EMPATHETIC', 'FESTIVE', 'NEUTRAL', 'URGENT'] as const
const TYPES = [
  'PAYDAY',
  'FESTIVAL',
  'MARKET_DAY',
  'TONTINE',
  'FUNERAL',
  'BACK_TO_SCHOOL',
  'HARVEST',
  'RAMADAN',
  'DIASPORA_RETURN',
] as const

import { CULTURAL_AREAS, DEPARTMENTS } from '@/constants/options'

type ViewMode = 'calendar' | 'list'

const emptyForm = (startDate?: string): CulturalContextRequest => ({
  eventType: 'PAYDAY',
  eventName: '',
  startDate: startDate ?? new Date().toISOString().slice(0, 10),
  endDate: startDate ?? new Date().toISOString().slice(0, 10),
  toneVector: 'NEUTRAL',
  region: 'CM',
  culturalArea: 'CM',
  department: 'ALL',
})

export default function EventsPage() {
  const events = useCulturalEventsStore(s => s.events)
  const loading = useCulturalEventsStore(s => s.loading)
  const storeError = useCulturalEventsStore(s => s.error)
  const refreshStore = useCulturalEventsStore(s => s.refresh)
  const createEvent = useCulturalEventsStore(s => s.create)
  const updateEvent = useCulturalEventsStore(s => s.update)
  const removeEvent = useCulturalEventsStore(s => s.remove)

  const [localError, setLocalError] = useState<string | null>(null)
  const error = localError ?? storeError
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<CulturalContextRequest>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('calendar')
  const toast = useToast()

  const refresh = useCallback(async () => {
    setLocalError(null)
    await refreshStore()
  }, [refreshStore])

  useEffect(() => {
    void refresh()
  }, [refresh])

  function startCreate(date?: string) {
    setEditingId(null)
    setForm(emptyForm(date))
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
      culturalArea: ev.culturalArea ?? ev.region,
      department: ev.department ?? 'ALL',
    })
    setModalOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setLocalError(null)
    try {
      if (editingId != null) {
        await updateEvent(editingId, form)
        appendAudit('system', `Événement #${editingId} mis à jour`, { type: form.eventType })
        toast(`Événement « ${form.eventName} » mis à jour`)
      } else {
        await createEvent(form)
        appendAudit('system', `Événement créé · ${form.eventType}`, { name: form.eventName })
        toast(`Événement « ${form.eventName} » créé`)
      }
      setForm(emptyForm())
      setEditingId(null)
      setModalOpen(false)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erreur sauvegarde')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Supprimer cet événement culturel ?')) return
    setLocalError(null)
    try {
      await removeEvent(id)
      appendAudit('system', `Événement #${id} supprimé`)
      toast(`Événement #${id} supprimé`, 'info')
      if (editingId === id) {
        setEditingId(null)
        setForm(emptyForm())
        setModalOpen(false)
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erreur suppression')
    }
  }

  // Résumé pour vue liste : active / à venir
  const activeEvents = useMemo(() => events.filter(e => e.activeToday), [events])
  const upcomingEvents = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return events.filter(e => !e.activeToday && e.startDate > today).slice(0, 6)
  }, [events])

  const statusLabel = (ev: CulturalContextResponse) => {
    if (ev.activeToday) return <span className="status-badge status-badge--green">En cours</span>
    const today = new Date().toISOString().slice(0, 10)
    return ev.startDate > today
      ? <span className="status-badge status-badge--blue">À venir</span>
      : <span className="status-badge status-badge--muted">Terminé</span>
  }

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Culture</p>
          <h1>Contexte culturel</h1>
          <p className="page-subtitle">
            Calendrier ethno-économique — influence le score SI(t) et le ton des messages.{' '}
            <Link to="/incentives?tab=rules" className="chat-link">Voir la formule</Link>
            {' · '}
            <Link to="/incentives" className="chat-link">Générer</Link>
          </p>
        </div>
        <div className="dash-home-tools">
          {/* Bascule vue calendrier / liste */}
          <div className="page-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`page-tab${viewMode === 'calendar' ? ' is-active' : ''}`}
              onClick={() => setViewMode('calendar')}
              aria-label="Vue calendrier"
            >
              <IconCalendar size={14} style={{ marginRight: 4 }} />
              Calendrier
            </button>
            <button
              type="button"
              className={`page-tab${viewMode === 'list' ? ' is-active' : ''}`}
              onClick={() => setViewMode('list')}
              aria-label="Vue liste"
            >
              <IconList size={14} style={{ marginRight: 4 }} />
              Liste
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => startCreate()}>
            <IconPlus size={16} />
            Nouvel événement
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Contexte culturel indisponible</strong>
          <span className="alert-hint">
            {error.toLowerCase().includes('502') || error.toLowerCase().includes('network')
              ? "L'API backend ne répond pas. Les événements réapparaîtront dès qu'elle sera de retour."
              : error}
          </span>
        </div>
      )}

      {/* ── Vue Calendrier ─────────────────────────────────────────────────── */}
      {viewMode === 'calendar' && (
        <section className="panel dash-panel">
          {loading ? (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Chargement du calendrier…</p>
            </div>
          ) : (
            <CalendarView
              events={events}
              onAddForDay={(date) => startCreate(date)}
              onEditEvent={startEdit}
            />
          )}
        </section>
      )}

      {/* ── Vue Liste ──────────────────────────────────────────────────────── */}
      {viewMode === 'list' && (
        <>
          {/* Événements actifs */}
          {activeEvents.length > 0 && (
            <section className="panel dash-panel">
              <div className="dash-panel-head">
                <h2 className="dash-panel-title">Événements actifs aujourd'hui</h2>
                <span className="dash-svc-badge is-ok">{activeEvents.length}</span>
              </div>
              <ul className="events-list">
                {activeEvents.map(ev => (
                  <li key={ev.id} className="event-list-item">
                    <div className="event-list-item-main">
                      <strong>{ev.eventName}</strong>
                      <span>{EVENT_LABELS[ev.eventType] ?? ev.eventType} · {ev.toneVector}</span>
                      <span className="data-table-mono">{ev.startDate} → {ev.endDate}</span>
                    </div>
                    <div className="event-list-item-actions">
                      {statusLabel(ev)}
                      <button type="button" className="btn btn-primary btn-xs" onClick={() => startEdit(ev)}>
                        Modifier
                      </button>
                      <button type="button" className="btn btn-danger btn-xs" onClick={() => void handleDelete(ev.id)}>
                        Supprimer
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Événements à venir */}
          {upcomingEvents.length > 0 && (
            <section className="panel dash-panel">
              <div className="dash-panel-head">
                <h2 className="dash-panel-title">Prochains événements</h2>
                <span className="dash-panel-meta">{upcomingEvents.length} prochains</span>
              </div>
              <ul className="events-list">
                {upcomingEvents.map(ev => (
                  <li key={ev.id} className="event-list-item">
                    <div className="event-list-item-main">
                      <strong>{ev.eventName}</strong>
                      <span>{EVENT_LABELS[ev.eventType] ?? ev.eventType} · {ev.toneVector}</span>
                      <span className="data-table-mono">{ev.startDate} → {ev.endDate}</span>
                    </div>
                    <div className="event-list-item-actions">
                      {statusLabel(ev)}
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => startEdit(ev)}>
                        Modifier
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {loading && (
            <div className="loading-state" role="status">
              <span className="spinner spinner--lg" aria-hidden />
              <p>Chargement…</p>
            </div>
          )}

          {!loading && events.length === 0 && (
            <div className="panel dash-panel">
              <div className="empty-state">
                <span className="empty-icon" aria-hidden><IconCalendar size={26} /></span>
                <p>Aucun événement culturel enregistré</p>
                <p className="empty-hint">Créez un événement (payday, tontine, marché…) pour calibrer le ton des messages.</p>
                <button type="button" className="empty-example" onClick={() => startCreate()}>
                  Créer le premier événement
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal création / édition */}
      <Modal
        open={modalOpen}
        title={editingId != null ? `Modifier l'événement #${editingId}` : 'Nouvel événement culturel'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Annuler
            </button>
            {editingId != null && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => { void handleDelete(editingId); setModalOpen(false) }}
              >
                Supprimer
              </button>
            )}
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
            <label htmlFor="ev-name">Nom de l'événement</label>
            <input
              id="ev-name"
              className="input"
              value={form.eventName}
              onChange={e => setForm(f => ({ ...f, eventName: e.target.value }))}
              required
              maxLength={255}
              placeholder="Ex. Ngondo 2026, Rentrée scolaire, Payday décembre…"
            />
          </div>
          <div className="field-row gap-md">
            <div className="field flex-1">
              <label htmlFor="ev-type">Type d'événement</label>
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
              <label htmlFor="ev-start">Date de début</label>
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
              <label htmlFor="ev-end">Date de fin</label>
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
          <div className="field-row gap-md">
            <div className="field flex-1">
              <label htmlFor="ev-area">Aire culturelle</label>
              <select
                id="ev-area"
                className="input"
                value={form.region}
                onChange={e => setForm(f => ({ ...f, region: e.target.value, culturalArea: e.target.value }))}
              >
                {CULTURAL_AREAS.map(a => (
                  <option key={a.code} value={a.code}>{a.label}</option>
                ))}
              </select>
            </div>
            <div className="field flex-1">
              <label htmlFor="ev-dept">Département (Sous-paramètre)</label>
              <select
                id="ev-dept"
                className="input"
                value={form.department ?? 'ALL'}
                onChange={e => setForm(f => ({ ...f, department: e.target.value }))}
              >
                {DEPARTMENTS.map(d => (
                  <option key={d.code} value={d.code}>{d.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="modal-info" style={{ marginTop: '1rem' }}>
            <strong>Zero-PII</strong> — uniquement type, ton, aire culturelle, département et dates. Aucune donnée personnelle.
          </div>
        </form>
      </Modal>
    </div>
  )
}
