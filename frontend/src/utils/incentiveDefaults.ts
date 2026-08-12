import type { AgeBucket, Channel, IncentiveRequest, LanguageCode, Sector, Sex } from '@/types/api'
import type { IncentivePresetDto } from '@/types/api'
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
  /** Mode rapide : few-shot instantané (skip GGUF/RAG) — démo CPU. */
  fastMode: boolean
  /** Skip enrichissement RAG (forcé si fastMode). */
  skipRag: boolean
  /** Température sampling / diversité few-shot (0–1.5). */
  temperature: number
}

/** Origine des presets affichés dans l'UI. */
export type PresetSource = 'server' | 'local-cache' | 'default'

export const DEFAULT_INCENTIVE_PRESET: IncentiveDefaults = {
  sourceSector: 'RETAIL',
  targetSector: 'HEALTH',
  availablePoints: 500,
  languageCode: 'fr',
  region: 'CM',
  channels: ['PUSH'],
  sex: 'NA',
  ageBucket: 'NA',
  fastMode: true,
  skipRag: true,
  temperature: 0.4,
}

function normalizeDefaults(parsed: Partial<IncentiveDefaults>): IncentiveDefaults {
  const fastMode = parsed.fastMode ?? DEFAULT_INCENTIVE_PRESET.fastMode
  return {
    ...DEFAULT_INCENTIVE_PRESET,
    ...parsed,
    channels:
      Array.isArray(parsed.channels) && parsed.channels.length > 0
        ? (parsed.channels as Channel[])
        : DEFAULT_INCENTIVE_PRESET.channels,
    fastMode,
    skipRag: fastMode ? true : (parsed.skipRag ?? DEFAULT_INCENTIVE_PRESET.skipRag),
    temperature:
      typeof parsed.temperature === 'number' && Number.isFinite(parsed.temperature)
        ? Math.max(0, Math.min(1.5, parsed.temperature))
        : DEFAULT_INCENTIVE_PRESET.temperature,
  }
}

export function loadIncentiveDefaults(): IncentiveDefaults {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_INCENTIVE_PRESET }
    return normalizeDefaults(JSON.parse(raw) as Partial<IncentiveDefaults>)
  } catch {
    return { ...DEFAULT_INCENTIVE_PRESET }
  }
}

/** Cache local (fallback offline) — miroir des presets serveur. */
export function saveIncentiveDefaults(defaults: IncentiveDefaults): void {
  const normalized: IncentiveDefaults = {
    ...defaults,
    channels: defaults.channels.length > 0 ? defaults.channels : ['PUSH'],
    skipRag: defaults.fastMode ? true : !!defaults.skipRag,
    fastMode: !!defaults.fastMode,
    temperature:
      typeof defaults.temperature === 'number'
        ? Math.max(0, Math.min(1.5, defaults.temperature))
        : DEFAULT_INCENTIVE_PRESET.temperature,
  }
  localStorage.setItem(KEY, JSON.stringify(normalized))
}

export function clearIncentiveDefaults(): void {
  localStorage.removeItem(KEY)
}

export function defaultsFromPresetDto(dto: IncentivePresetDto): IncentiveDefaults {
  const local = loadIncentiveDefaults()
  return normalizeDefaults({
    sourceSector: dto.sourceSector as Sector,
    targetSector: dto.targetSector as Sector,
    availablePoints: dto.availablePoints,
    languageCode: dto.languageCode as LanguageCode,
    region: dto.region,
    channels: dto.channels as Channel[],
    sex: dto.sex as Sex,
    ageBucket: dto.ageBucket as AgeBucket,
    fastMode: dto.fastMode,
    skipRag: dto.skipRag,
    // température = réglage UI local (pas encore en preset serveur)
    temperature: local.temperature,
  })
}

export function defaultsToPresetPayload(d: IncentiveDefaults): Omit<IncentivePresetDto, 'updatedAt'> {
  return {
    sourceSector: d.sourceSector,
    targetSector: d.targetSector,
    availablePoints: d.availablePoints,
    languageCode: d.languageCode,
    region: d.region,
    channels: d.channels.length > 0 ? d.channels : ['PUSH'],
    sex: d.sex,
    ageBucket: d.ageBucket,
    fastMode: !!d.fastMode,
    skipRag: d.fastMode ? true : !!d.skipRag,
  }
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
    fastMode: d.fastMode,
    skipRag: d.fastMode ? true : d.skipRag,
    temperature: d.temperature ?? 0.4,
  }
}

export function presetSourceLabel(source: PresetSource): string {
  switch (source) {
    case 'server':
      return 'presets serveur'
    case 'local-cache':
      return 'cache local (hors ligne)'
    default:
      return 'valeurs par défaut'
  }
}
