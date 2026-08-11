import { describe, expect, it } from 'vitest'
import { EDGEIA_NACAM_SECTION, SECTORS, sectorLabel } from '@/constants/options'

describe('EDGEIA_NACAM_SECTION', () => {
  it('maps all seven CDC sectors to INS letters', () => {
    expect(SECTORS).toHaveLength(7)
    expect(EDGEIA_NACAM_SECTION).toEqual({
      RETAIL: 'G',
      HEALTH: 'Q',
      TRANSPORT: 'H',
      BANKING: 'K',
      TELCO: 'J',
      EDUCATION: 'P',
      HOSPITALITY: 'I',
    })
  })

  it('exposes NACAM letter in sector labels', () => {
    for (const s of SECTORS) {
      expect(sectorLabel(s)).toContain(`NACAM ${EDGEIA_NACAM_SECTION[s]}`)
    }
  })
})
