import { describe, expect, it } from 'vitest'
import {
  DEFAULT_INCENTIVE_PRESET,
  defaultsFromPresetDto,
  defaultsToPresetPayload,
  presetSourceLabel,
} from '@/utils/incentiveDefaults'

describe('incentiveDefaults — presets serveur', () => {
  it('round-trip DTO ↔ defaults', () => {
    const payload = defaultsToPresetPayload(DEFAULT_INCENTIVE_PRESET)
    expect(payload.channels).toEqual(['PUSH'])
    expect(payload.fastMode).toBe(true)
    expect(payload.skipRag).toBe(true)

    const back = defaultsFromPresetDto({
      ...payload,
      sourceSector: 'BANKING',
      targetSector: 'TELCO',
      channels: ['SMS', 'PUSH'],
      fastMode: false,
      skipRag: false,
      updatedAt: '2026-01-01T00:00:00Z',
    })
    expect(back.sourceSector).toBe('BANKING')
    expect(back.targetSector).toBe('TELCO')
    expect(back.channels).toEqual(['SMS', 'PUSH'])
    expect(back.fastMode).toBe(false)
    expect(back.skipRag).toBe(false)
  })

  it('force skipRag quand fastMode dans le payload', () => {
    const payload = defaultsToPresetPayload({
      ...DEFAULT_INCENTIVE_PRESET,
      fastMode: true,
      skipRag: false,
    })
    expect(payload.skipRag).toBe(true)
  })

  it('libellés source presets', () => {
    expect(presetSourceLabel('server')).toBe('presets serveur')
    expect(presetSourceLabel('local-cache')).toMatch(/cache local/)
    expect(presetSourceLabel('default')).toMatch(/défaut/)
  })
})
