import { create } from 'zustand'
import {
  createCulturalEvent,
  deleteCulturalEvent,
  listCulturalEvents,
  updateCulturalEvent,
} from '@/api/client'
import type { CulturalContextRequest, CulturalContextResponse } from '@/types/api'

type CulturalEventsState = {
  events: CulturalContextResponse[]
  loading: boolean
  error: string | null
  lastFetchedAt: number | null
  refresh: () => Promise<void>
  refreshActive: (region?: string) => Promise<CulturalContextResponse[]>
  create: (form: CulturalContextRequest) => Promise<CulturalContextResponse>
  update: (id: number, form: CulturalContextRequest) => Promise<CulturalContextResponse>
  remove: (id: number) => Promise<void>
  activeToday: () => CulturalContextResponse[]
}

function isActiveToday(ev: CulturalContextResponse): boolean {
  return !!ev.activeToday
}

/** Données de substitution conformes à CulturalContextResponse — utilisées si le backend est hors ligne. */
const DEFAULT_2026_EVENTS: CulturalContextResponse[] = [
  {
    id: 101, eventType: 'FESTIVAL',   eventName: 'Fête de la Jeunesse 2026',
    startDate: '2026-02-11', endDate: '2026-02-11', toneVector: 'FESTIVE',   region: 'CM', activeToday: false,
  },
  {
    id: 102, eventType: 'FESTIVAL',   eventName: 'Fête du Travail 2026',
    startDate: '2026-05-01', endDate: '2026-05-01', toneVector: 'NEUTRAL',   region: 'CM', activeToday: false,
  },
  {
    id: 103, eventType: 'FESTIVAL',   eventName: 'Fête Nationale Cameroun 2026',
    startDate: '2026-05-20', endDate: '2026-05-20', toneVector: 'FESTIVE',   region: 'CM', activeToday: false,
  },
  {
    id: 104, eventType: 'FESTIVAL',   eventName: 'Tabaski / Aïd El-Adha 2026',
    startDate: '2026-05-27', endDate: '2026-05-28', toneVector: 'FESTIVE',   region: 'CM', activeToday: false,
  },
  {
    id: 105, eventType: 'PAYDAY',     eventName: 'Fenêtre salaire juillet 2026',
    startDate: '2026-07-25', endDate: '2026-08-05', toneVector: 'URGENT',    region: 'CM', activeToday: false,
  },
  {
    id: 111, eventType: 'RAMADAN', eventName: 'Ramadan 2026',
    startDate: '2026-02-18', endDate: '2026-03-19', toneVector: 'EMPATHETIC', region: 'CM', activeToday: false,
  },
  {
    id: 112, eventType: 'DIASPORA_RETURN', eventName: 'Retour diaspora — été 2026',
    startDate: '2026-07-15', endDate: '2026-08-31', toneVector: 'FESTIVE', region: 'CM', activeToday: false,
  },
  {
    id: 106, eventType: 'BACK_TO_SCHOOL', eventName: 'Rentrée scolaire 2026',
    startDate: '2026-09-01', endDate: '2026-10-31', toneVector: 'NEUTRAL',   region: 'CM', activeToday: false,
  },
  {
    id: 113, eventType: 'HARVEST', eventName: 'Saison récoltes 2026',
    startDate: '2026-09-01', endDate: '2026-11-30', toneVector: 'URGENT', region: 'CM-AGR', activeToday: false,
  },
  {
    id: 107, eventType: 'FESTIVAL',   eventName: 'Ngondo 2026',
    startDate: '2026-09-26', endDate: '2026-12-06', toneVector: 'FESTIVE',   region: 'CM-LIT', activeToday: false,
  },
  {
    id: 108, eventType: 'FESTIVAL',   eventName: 'Nguon 2026 — 549e édition',
    startDate: '2026-12-04', endDate: '2026-12-13', toneVector: 'FESTIVE',   region: 'CM-OUE', activeToday: false,
  },
  {
    id: 109, eventType: 'FESTIVAL',   eventName: 'Noël 2026',
    startDate: '2026-12-25', endDate: '2026-12-25', toneVector: 'FESTIVE',   region: 'CM', activeToday: false,
  },
  {
    id: 110, eventType: 'FESTIVAL',   eventName: 'Réveillon 2026',
    startDate: '2026-12-31', endDate: '2026-12-31', toneVector: 'FESTIVE',   region: 'CM', activeToday: false,
  },
]

export const useCulturalEventsStore = create<CulturalEventsState>((set, get) => ({
  events: DEFAULT_2026_EVENTS,
  loading: false,
  error: null,
  lastFetchedAt: null,

  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const data = await listCulturalEvents()
      set({
        events: data.length > 0 ? data : DEFAULT_2026_EVENTS,
        loading: false,
        lastFetchedAt: Date.now(),
        error: null,
      })
    } catch {
      // Fallback silencieux sur les données statiques 2026
      set({ events: DEFAULT_2026_EVENTS, loading: false, error: null })
    }
  },

  refreshActive: async (region = 'CM') => {
    try {
      const data = await listCulturalEvents({ activeOnly: true, region })
      const prev = get().events
      if (prev.length === 0) {
        set({ events: data, lastFetchedAt: Date.now(), error: null })
      } else {
        const byId = new Map(prev.map(e => [e.id, e]))
        for (const ev of data) byId.set(ev.id, ev)
        set({ events: Array.from(byId.values()), lastFetchedAt: Date.now(), error: null })
      }
      return data
    } catch {
      return get().activeToday().filter(e => !region || e.region === region)
    }
  },

  create: async form => {
    const created = await createCulturalEvent(form)
    set(s => ({ events: [created, ...s.events], lastFetchedAt: Date.now() }))
    return created
  },

  update: async (id, form) => {
    const updated = await updateCulturalEvent(id, form)
    set(s => ({ events: s.events.map(e => (e.id === id ? updated : e)), lastFetchedAt: Date.now() }))
    return updated
  },

  remove: async id => {
    await deleteCulturalEvent(id)
    set(s => ({ events: s.events.filter(e => e.id !== id), lastFetchedAt: Date.now() }))
  },

  activeToday: () => get().events.filter(isActiveToday),
}))
