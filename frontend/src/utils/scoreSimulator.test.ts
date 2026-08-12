import { describe, expect, it } from 'vitest'
import { simulateScore } from '@/utils/scoreSimulator'

describe('simulateScore', () => {
  it('boosts dormant lifecycle over baseline', () => {
    const base = simulateScore(200, 'fr', 'NONE', null)
    const dormant = simulateScore(200, 'fr', 'NONE', null, { lifecycle: 'DORMANT' })
    expect(dormant.score).toBeGreaterThan(base.score)
  })

  it('balances payday+tontine below payday-only', () => {
    const payday = simulateScore(200, 'fr', 'PAYDAY', null)
    const both = simulateScore(200, 'fr', 'PAYDAY', null, { secondaryEvent: 'TONTINE' })
    const tontine = simulateScore(200, 'fr', 'TONTINE', null)
    expect(both.score).toBeLessThan(payday.score)
    expect(both.score).toBeGreaterThan(tontine.score)
  })

  it('applies cross-sector boost', () => {
    const same = simulateScore(200, 'fr', 'PAYDAY', null, {
      sourceSector: 'RETAIL',
      targetSector: 'RETAIL',
    })
    const cross = simulateScore(200, 'fr', 'PAYDAY', null, {
      sourceSector: 'BANKING',
      targetSector: 'HEALTH',
    })
    expect(cross.score).toBeGreaterThan(same.score)
  })

  it('blends liquidity self-report into score', () => {
    const tight = simulateScore(200, 'fr', 'PAYDAY', null, { liquiditySelfReport: 1 })
    const easy = simulateScore(200, 'fr', 'FUNERAL', null, { liquiditySelfReport: 5 })
    const funeral = simulateScore(200, 'fr', 'FUNERAL', null)
    const baseline = simulateScore(200, 'fr', 'PAYDAY', null)
    expect(tight.liquidityFactor).toBeLessThan(baseline.liquidityFactor)
    expect(easy.liquidityFactor).toBeGreaterThan(funeral.liquidityFactor)
    expect(easy.score).toBeGreaterThan(funeral.score)
  })

  it('maps ethno events with dedicated calendar/liquidity factors', () => {
    const rentree = simulateScore(200, 'fr', 'BACK_TO_SCHOOL', null)
    const harvest = simulateScore(200, 'fr', 'HARVEST', null)
    const ramadan = simulateScore(200, 'fr', 'RAMADAN', null)
    const diaspora = simulateScore(200, 'fr', 'DIASPORA_RETURN', null)
    const payday = simulateScore(200, 'fr', 'PAYDAY', null)

    expect(rentree.calendarFactor).toBe(0.85)
    expect(rentree.liquidityFactor).toBe(0.35)
    expect(harvest.calendarFactor).toBe(0.7)
    expect(harvest.liquidityFactor).toBe(0.8)
    expect(ramadan.calendarFactor).toBe(0.8)
    expect(ramadan.liquidityFactor).toBe(0.55)
    expect(diaspora.calendarFactor).toBe(0.85)
    expect(diaspora.liquidityFactor).toBe(0.9)
    expect(rentree.score).toBeLessThan(payday.score)
    expect(diaspora.score).toBeGreaterThan(ramadan.score)
  })
})
