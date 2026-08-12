import type {
  AgeBucket,
  LanguageCode,
  LifecycleSegment,
  ScoringConfigResponse,
  Sector,
  Sex,
} from '@/types/api'

export type SimEventType =
  | 'NONE'
  | 'PAYDAY'
  | 'FESTIVAL'
  | 'TONTINE'
  | 'MARKET_DAY'
  | 'FUNERAL'
  | 'BACK_TO_SCHOOL'
  | 'HARVEST'
  | 'RAMADAN'
  | 'DIASPORA_RETURN'
  | 'PAYDAY_TONTINE'

export type ScoreBreakdown = {
  pointsFactor: number
  calendarFactor: number
  liquidityFactor: number
  linguisticBoost: number
  ageModifier: number
  sexModifier: number
  lifecycleMod: number
  urgencyBoost: number
  crossBoost: number
  tontineFactor: number
  raw: number
  score: number
}

export type SimulateScoreOptions = {
  sex?: Sex
  ageBucket?: AgeBucket
  lifecycle?: LifecycleSegment | null
  daysSinceLastRedeem?: number | null
  sourceSector?: Sector | null
  targetSector?: Sector | null
  secondaryEvent?: SimEventType | null
  tontineMember?: boolean | null
  personaBoost?: number
  /** 1 = très tendu, 5 = très à l'aise — miroir ScoreEngine.blendLiquiditySelfReport */
  liquiditySelfReport?: number | null
}

const DEFAULT_WEIGHTS = {
  // Aligné sur ScoreEngine backend (mécanismes psychologiques : w_P=0.2, w_C=0.4, w_Lq=0.4)
  weightPoints: 0.2,
  weightCalendar: 0.4,
  weightLiquidity: 0.4,
  vernacularBoost: 1.1,
  pointsThresholdHigh: 500,
  vernacularLanguages: ['camfranglais', 'pidgin'] as string[],
  calendarFactors: {
    PAYDAY: 1.0,
    FESTIVAL: 0.95,
    BACK_TO_SCHOOL: 0.85,
    DIASPORA_RETURN: 0.85,
    RAMADAN: 0.8,
    MARKET_DAY: 0.75,
    HARVEST: 0.7,
    TONTINE: 0.45,
    FUNERAL: 0.1,
    DEFAULT: 0.5,
  } as Record<string, number>,
  liquidityFactors: {
    PAYDAY: 1.0,
    DIASPORA_RETURN: 0.9,
    FESTIVAL: 0.9,
    HARVEST: 0.8,
    MARKET_DAY: 0.7,
    RAMADAN: 0.55,
    TONTINE: 0.4,
    BACK_TO_SCHOOL: 0.35,
    FUNERAL: 0.2,
    DEFAULT: 0.5,
  } as Record<string, number>,
  ageModifiers: {
    AGE_18_25: 1.08,
    AGE_26_35: 1.04,
    AGE_36_50: 1.0,
    AGE_50_PLUS: 0.94,
    NA: 1.0,
  } as Record<string, number>,
  sexModifiers: {
    H: 1.02,
    F: 1.02,
    NA: 1.0,
  } as Record<string, number>,
  lifecycleModifiers: {
    VIP: 1.1,
    NEW: 1.06,
    REGULAR: 1.04,
    AT_RISK: 1.15,
    DORMANT: 1.18,
  } as Record<string, number>,
}

function calendarScore(map: Record<string, number>, eventType: SimEventType): number {
  if (eventType === 'NONE') return map.DEFAULT ?? 0.5
  if (eventType === 'PAYDAY_TONTINE') return 0.72
  return map[eventType] ?? map.DEFAULT ?? 0.5
}

function liquidityScore(map: Record<string, number>, eventType: SimEventType): number {
  if (eventType === 'NONE') return map.DEFAULT ?? 0.5
  if (eventType === 'PAYDAY_TONTINE') return 0.65
  return map[eventType] ?? map.DEFAULT ?? 0.5
}

function resolveComposite(
  primary: SimEventType,
  secondary?: SimEventType | null,
): SimEventType {
  if (primary === 'FUNERAL' || secondary === 'FUNERAL') return 'FUNERAL'
  const set = new Set([primary, secondary].filter(e => e && e !== 'NONE'))
  if (set.has('PAYDAY') && set.has('TONTINE')) return 'PAYDAY_TONTINE'
  if (primary === 'PAYDAY_TONTINE') return 'PAYDAY_TONTINE'
  return primary
}

function redeemUrgencyBoost(days: number | null | undefined, points: number): number {
  if (days == null || points <= 0) return 1
  if (days > 270) return 1.18
  if (days > 180) return 1.08
  if (days > 90) return 1.04
  return 1
}

function tontineFactor(
  sex: Sex,
  member: boolean | null | undefined,
  personaBoost: number | undefined,
): number {
  if (member === false) return 1
  const affinity = Math.min(1, Math.max(0, personaBoost ?? (sex === 'F' ? 0.55 : 0.3)))
  if (member === true) return 0.96 + 0.12 * affinity
  if ((personaBoost ?? 0) <= 0 && sex === 'NA') return 1
  return 0.92 + 0.16 * affinity
}

/** Miroir ScoreEngine.blendLiquiditySelfReport */
export function blendLiquiditySelfReport(
  eventLiquidity: number,
  selfReport: number | null | undefined,
): number {
  if (selfReport == null) return eventLiquidity
  const clamped = Math.max(1, Math.min(5, Math.round(selfReport)))
  const reported = 0.15 + (clamped - 1) * 0.2
  return Math.min(1, Math.max(0, 0.6 * eventLiquidity + 0.4 * reported))
}

/** Estimation client-side de SI(t) — alignée sur ScoreEngine backend. */
export function simulateScore(
  availablePoints: number,
  languageCode: LanguageCode,
  eventType: SimEventType,
  config: ScoringConfigResponse | null,
  options: SimulateScoreOptions = {},
): ScoreBreakdown {
  const {
    sex = 'NA',
    ageBucket = 'NA',
    lifecycle = null,
    daysSinceLastRedeem = null,
    sourceSector = null,
    targetSector = null,
    secondaryEvent = null,
    tontineMember = null,
    personaBoost,
    liquiditySelfReport = null,
  } = options

  const thresholdHigh = config?.pointsThresholdHigh ?? DEFAULT_WEIGHTS.pointsThresholdHigh
  let pointsFactor = 0
  if (availablePoints > 0) {
    pointsFactor =
      availablePoints >= thresholdHigh ? 1 : availablePoints / thresholdHigh
  }

  const calMap = config?.calendarFactors ?? DEFAULT_WEIGHTS.calendarFactors
  const liqMap = config?.liquidityFactors ?? DEFAULT_WEIGHTS.liquidityFactors
  const composite = resolveComposite(eventType, secondaryEvent)
  const calendarFactor = calendarScore(calMap, composite)
  const liquidityFactor = blendLiquiditySelfReport(
    liquidityScore(liqMap, composite),
    liquiditySelfReport,
  )

  const vernacular = config?.vernacularLanguages ?? DEFAULT_WEIGHTS.vernacularLanguages
  const boostBase = config?.vernacularBoost ?? DEFAULT_WEIGHTS.vernacularBoost
  const linguisticBoost = vernacular.includes(languageCode) ? boostBase : 1

  const wp = config?.weightPoints ?? DEFAULT_WEIGHTS.weightPoints
  const wc = config?.weightCalendar ?? DEFAULT_WEIGHTS.weightCalendar
  const wl = config?.weightLiquidity ?? DEFAULT_WEIGHTS.weightLiquidity

  const ageMap = config?.ageModifiers ?? DEFAULT_WEIGHTS.ageModifiers
  const sexMap = config?.sexModifiers ?? DEFAULT_WEIGHTS.sexModifiers
  const ageModifier = ageMap[ageBucket] ?? 1
  const sexModifier = sexMap[sex] ?? 1

  const lifecycleMod = lifecycle
    ? (DEFAULT_WEIGHTS.lifecycleModifiers[lifecycle] ?? 1)
    : 1
  const urgencyBoost = redeemUrgencyBoost(daysSinceLastRedeem, availablePoints)
  const crossBoost =
    sourceSector && targetSector && sourceSector !== targetSector ? 1.05 : 1
  const tFactor = tontineFactor(sex, tontineMember, personaBoost)

  let raw = pointsFactor * wp + calendarFactor * wc + liquidityFactor * wl
  // Bonus psychologiques (miroir ScoreEngine) : micro-offre de soulagement en
  // période de stress, ou offres de valeur post-salaire.
  if (liquidityFactor < 0.5 && availablePoints < 100) {
    raw += 0.15
  } else if (liquidityFactor >= 0.9 && calendarFactor >= 0.9) {
    raw += 0.1
  }
  const score = Math.min(
    1,
    raw *
      linguisticBoost *
      ageModifier *
      sexModifier *
      lifecycleMod *
      urgencyBoost *
      crossBoost *
      tFactor,
  )

  return {
    pointsFactor,
    calendarFactor,
    liquidityFactor,
    linguisticBoost,
    ageModifier,
    sexModifier,
    lifecycleMod,
    urgencyBoost,
    crossBoost,
    tontineFactor: tFactor,
    raw,
    score,
  }
}
