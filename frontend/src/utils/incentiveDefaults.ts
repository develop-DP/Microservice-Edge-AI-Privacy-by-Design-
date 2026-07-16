import type { AgeBucket, Channel, IncentiveRequest, LanguageCode, Sector, Sex } from '@/types/api'
import { generateUUID } from '@/utils/uuid'

const KEY = 'ls_incentive_defaults'

export type IncentiveDefaults = {
  sourceSector: Sector
  targetSector: Sector
  availablePoints: number
  languageCode: LanguageCode
  region: string
  channels: Channel[]
  sex: Sex
  ageBucket: AgeBucket
}

export const DEFAULT_INCENTIVE_PRESET: IncentiveDefaults = {
  sourceSector: 'RETAIL',
  targetSector: 'HEALTH',
  availablePoints: 500,
  languageCode: 'fr',
  region: 'CM',
  channels: ['PUSH'],
  sex: 'NA',
  ageBucket: 'NA',
}

export function loadIncentiveDefaults(): IncentiveDefaults {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_INCENTIVE_PRESET }
    const parsed = JSON.parse(raw) as Partial<IncentiveDefaults>
    return {
      ...DEFAULT_INCENTIVE_PRESET,
      ...parsed,
      channels:
        Array.isArray(parsed.channels) && parsed.channels.length > 0
          ? parsed.channels
          : DEFAULT_INCENTIVE_PRESET.channels,
    }
  } catch {
    return { ...DEFAULT_INCENTIVE_PRESET }
  }
}

export function saveIncentiveDefaults(defaults: IncentiveDefaults): void {
  localStorage.setItem(KEY, JSON.stringify(defaults))
}

export function clearIncentiveDefaults(): void {
  localStorage.removeItem(KEY)
}

export function formFromDefaults(): IncentiveRequest {
  const d = loadIncentiveDefaults()
  return {
    userUuid: generateUUID(),
    sourceSector: d.sourceSector,
    targetSector: d.targetSector,
    availablePoints: d.availablePoints,
    languageCode: d.languageCode,
    region: d.region,
    channels: [...d.channels],
    sex: d.sex,
    ageBucket: d.ageBucket,
  }
}
