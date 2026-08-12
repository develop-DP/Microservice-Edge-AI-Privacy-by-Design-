/**
 * Vue calendrier mensuel pour EventsPage.
 * Grille 7×5 — chaque jour affiche un point coloré par ton d'événement actif.
 * Cliquer sur un jour ouvre un mini-panneau avec les événements + bouton Ajouter.
 */
import { useMemo, useState } from 'react'
import { IconChevronLeft, IconChevronRight, IconPlus } from '@/components/icons'
import { CULTURAL_AREAS, DEPARTMENTS } from '@/constants/options'
import type { CulturalContextResponse } from '@/types/api'

const TONE_COLOR: Record<string, string> = {
  EMPATHETIC: 'var(--green)',
  FESTIVE:    'var(--teal)',
  NEUTRAL:    'var(--indigo)',
  URGENT:     'var(--amber)',
}

const DOW_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

function isoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

function firstDowOfMonth(year: number, month: number): number {
  const d = new Date(year, month, 1).getDay()
  return (d + 6) % 7
}

type DayCell = {
  iso: string
  day: number
  inMonth: boolean
  isToday: boolean
  events: CulturalContextResponse[]
}

type Props = {
  events: CulturalContextResponse[]
  onAddForDay: (date: string) => void
  onEditEvent: (ev: CulturalContextResponse) => void
}

export default function CalendarView({ events, onAddForDay, onEditEvent }: Props) {
  const today = new Date().toISOString().slice(0, 10)
  const todayDate = new Date()

  const [year,  setYear]  = useState(todayDate.getFullYear())
  const [month, setMonth] = useState(todayDate.getMonth())
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [areaFilter, setAreaFilter] = useState<string>('ALL')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')

  const monthLabel = new Date(year, month, 1).toLocaleString('fr-FR', {
    month: 'long',
    year: 'numeric',
  })

  // Filtrer les événements par Aire Culturelle & Département
  const filteredEvents = useMemo(() => {
    return events.filter(ev => {
      if (areaFilter !== 'ALL') {
        const areaMatch = ev.culturalArea === areaFilter || ev.region.includes(areaFilter)
        if (!areaMatch) return false
      }
      if (deptFilter !== 'ALL') {
        const deptMatch = ev.department === deptFilter || (ev.region && ev.region.includes(deptFilter))
        if (!deptMatch) return false
      }
      return true
    })
  }, [events, areaFilter, deptFilter])

  // Construire la grille des jours
  const cells = useMemo<DayCell[]>(() => {
    const days = daysInMonth(year, month)
    const firstDow = firstDowOfMonth(year, month)
    const result: DayCell[] = []

    const prevDays = daysInMonth(year, month === 0 ? 11 : month - 1)
    for (let i = firstDow - 1; i >= 0; i--) {
      const d = prevDays - i
      const prevMonth = month === 0 ? 11 : month - 1
      const prevYear  = month === 0 ? year - 1 : year
      const iso = isoDate(prevYear, prevMonth, d)
      result.push({ iso, day: d, inMonth: false, isToday: iso === today, events: [] })
    }

    for (let d = 1; d <= days; d++) {
      const iso = isoDate(year, month, d)
      const dayEvents = filteredEvents.filter(ev => ev.startDate <= iso && ev.endDate >= iso)
      result.push({ iso, day: d, inMonth: true, isToday: iso === today, events: dayEvents })
    }

    const nextMonth = month === 11 ? 0 : month + 1
    const nextYear  = month === 11 ? year + 1 : year
    let d = 1
    while (result.length < 42) {
      const iso = isoDate(nextYear, nextMonth, d)
      result.push({ iso, day: d++, inMonth: false, isToday: iso === today, events: [] })
    }
    return result
  }, [year, month, filteredEvents, today])

  const selectedEvents = useMemo(
    () => (selectedDay ? filteredEvents.filter(ev => ev.startDate <= selectedDay && ev.endDate >= selectedDay) : []),
    [selectedDay, filteredEvents],
  )

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear(y => y - 1) }
    else setMonth(m => m - 1)
    setSelectedDay(null)
  }

  function nextMonth() {
    if (month === 11) { setMonth(0); setYear(y => y + 1) }
    else setMonth(m => m + 1)
    setSelectedDay(null)
  }

  return (
    <div className="cal-wrap">
      {/* Navigation mois et Filtres Aire Culturelle / Département */}
      <div className="cal-nav" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button type="button" className="btn btn-ghost btn-xs" onClick={prevMonth} aria-label="Mois précédent">
            <IconChevronLeft size={16} />
          </button>
          <span className="cal-nav-label">{monthLabel}</span>
          <button type="button" className="btn btn-ghost btn-xs" onClick={nextMonth} aria-label="Mois suivant">
            <IconChevronRight size={16} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs cal-nav-today"
            onClick={() => { setYear(todayDate.getFullYear()); setMonth(todayDate.getMonth()); setSelectedDay(today) }}
          >
            Aujourd'hui
          </button>
        </div>

        {/* Filtres culturels */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: 'auto' }}>
          <select
            className="form-select select-xs"
            value={areaFilter}
            onChange={e => setAreaFilter(e.target.value)}
            title="Filtre Aire Culturelle"
            aria-label="Filtre Aire Culturelle"
            style={{ fontSize: '0.8rem', padding: '0.2rem 0.5rem' }}
          >
            <option value="ALL">Toutes les aires culturelles</option>
            {CULTURAL_AREAS.map(a => (
              <option key={a.code} value={a.code}>{a.label}</option>
            ))}
          </select>

          <select
            className="form-select select-xs"
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
            title="Filtre Département"
            aria-label="Filtre Département"
            style={{ fontSize: '0.8rem', padding: '0.2rem 0.5rem' }}
          >
            {DEPARTMENTS.map(d => (
              <option key={d.code} value={d.code}>{d.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Grille */}
      <div className="cal-grid" role="grid" aria-label={`Calendrier ${monthLabel}`}>
        {/* En-têtes jours */}
        {DOW_LABELS.map(d => (
          <div key={d} className="cal-dow" role="columnheader" aria-label={d}>{d}</div>
        ))}

        {/* Cases */}
        {cells.map(cell => (
          <button
            key={cell.iso}
            type="button"
            role="gridcell"
            aria-label={`${cell.iso}${cell.events.length > 0 ? `, ${cell.events.length} événement(s)` : ''}`}
            aria-selected={selectedDay === cell.iso}
            className={[
              'cal-day',
              !cell.inMonth ? 'cal-day--other' : '',
              cell.isToday ? 'cal-day--today' : '',
              selectedDay === cell.iso ? 'cal-day--selected' : '',
            ].filter(Boolean).join(' ')}
            onClick={() => setSelectedDay(d => d === cell.iso ? null : cell.iso)}
          >
            <span className="cal-day-num">{cell.day}</span>
            {cell.events.length > 0 && (
              <span className="cal-day-dots">
                {cell.events.slice(0, 3).map((ev, i) => (
                  <span
                    key={i}
                    className="cal-day-dot"
                    style={{ background: TONE_COLOR[ev.toneVector] ?? 'var(--indigo)' }}
                    title={ev.eventName}
                  />
                ))}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Panneau latéral jour sélectionné */}
      {selectedDay && (
        <div className="cal-detail" aria-label={`Événements du ${selectedDay}`}>
          <div className="cal-detail-head">
            <span className="cal-detail-date">
              {new Date(selectedDay + 'T12:00:00').toLocaleDateString('fr-FR', {
                weekday: 'long', day: 'numeric', month: 'long',
              })}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => onAddForDay(selectedDay)}
              title="Ajouter un événement ce jour"
            >
              <IconPlus size={13} />
              Ajouter
            </button>
          </div>
          {selectedEvents.length === 0 ? (
            <p className="cal-detail-empty">Aucun événement ce jour.</p>
          ) : (
            <ul className="cal-event-list">
              {selectedEvents.map(ev => (
                <li key={ev.id} className="cal-event-item">
                  <span
                    className="cal-event-dot"
                    style={{ background: TONE_COLOR[ev.toneVector] ?? 'var(--indigo)' }}
                  />
                  <div className="cal-event-body">
                    <strong>{ev.eventName}</strong>
                    <span>{ev.startDate} → {ev.endDate}</span>
                    <span className="cal-event-tone">{ev.toneVector}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => onEditEvent(ev)}
                  >
                    Éditer
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
