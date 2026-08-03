import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  listCulturalEvents: vi.fn(),
  createCulturalEvent: vi.fn(),
  updateCulturalEvent: vi.fn(),
  deleteCulturalEvent: vi.fn(),
}))

import {
  createCulturalEvent,
  listCulturalEvents,
} from '@/api/client'
import { useCulturalEventsStore } from '@/store/culturalEventsStore'
import type { CulturalContextResponse } from '@/types/api'

const sample: CulturalContextResponse = {
  id: 1,
  eventType: 'PAYDAY',
  eventName: 'Salaire',
  startDate: '2026-07-01',
  endDate: '2026-07-31',
  toneVector: 'NEUTRAL',
  region: 'CM',
  activeToday: true,
}

describe('culturalEventsStore', () => {
  beforeEach(() => {
    useCulturalEventsStore.setState({
      events: [],
      loading: false,
      error: null,
      lastFetchedAt: null,
    })
    vi.mocked(listCulturalEvents).mockReset()
    vi.mocked(createCulturalEvent).mockReset()
  })

  it('refresh loads events into shared store', async () => {
    vi.mocked(listCulturalEvents).mockResolvedValue([sample])
    await useCulturalEventsStore.getState().refresh()
    expect(useCulturalEventsStore.getState().events).toEqual([sample])
    expect(useCulturalEventsStore.getState().loading).toBe(false)
  })

  it('create prepends and keeps dashboard sync source', async () => {
    vi.mocked(createCulturalEvent).mockResolvedValue({ ...sample, id: 2, eventName: 'Nouveau' })
    await useCulturalEventsStore.getState().create({
      eventType: 'PAYDAY',
      eventName: 'Nouveau',
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      toneVector: 'NEUTRAL',
      region: 'CM',
    })
    expect(useCulturalEventsStore.getState().events[0].eventName).toBe('Nouveau')
    expect(useCulturalEventsStore.getState().activeToday()[0]?.id).toBe(2)
  })
})
