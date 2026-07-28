import type { AgeBucket, LanguageCode, ScoringConfigResponse, Sex } from '@/types/api'

export type SimEventType = 'NONE' | 'PAYDAY' | 'FESTIVAL' | 'TONTINE' | 'MARKET_DAY' | 'FUNERAL'

export type ScoreBreakdown = {
  pointsFactor: number
  calendarFactor: number
  liquidityFactor: number
  linguisticBoost: number
  ageModifier: number
  sexModifier: number
  raw: number
  score: number
}

const DEFAULT_WEIGHTS = {
  weightPoints: 0.4,
  weightCalendar: 0.3,
  weightLiquidity: 0.3,
  vernacularBoost: 1.1,
  pointsThresholdHigh: 500,
  vernacularLanguages: ['camfranglais', 'pidgin'] as string[],
  calendarFactors: {
    PAYDAY: 1.0,
    FESTIVAL: 0.95,
    MARKET_DAY: 0.75,
    TONTINE: 0.45,
    FUNERAL: 0.1,
    DEFAULT: 0.5,
  },
  liquidityFactors: {
    PAYDAY: 1.0,
    FESTIVAL: 0.9,
    MARKET_DAY: 0.7,
    TONTINE: 0.4,
    FUNERAL: 0.2,
    DEFAULT: 0.5,
  },
  // Modulateurs démographiques (miroir de ScoreEngine.AGE_MODIFIERS / SEX_MODIFIERS)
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
}

function factor(
  map: Record<string, number>,
  eventType: SimEventType,
): number {
  if (eventType === 'NONE') return map.DEFAULT ?? 0.5
  return map[eventType] ?? map.DEFAULT ?? 0.5
}

/** Estimation client-side de SI(t) — alignée sur ScoreEngine backend. */
export function simulateScore(
  availablePoints: number,
  languageCode: LanguageCode,
  eventType: SimEventType,
  config: ScoringConfigResponse | null,
  sex: Sex = 'NA',
  ageBucket: AgeBucket = 'NA',
): ScoreBreakdown {
  const thresholdHigh = config?.pointsThresholdHigh ?? DEFAULT_WEIGHTS.pointsThresholdHigh

  let pointsFactor = 0
  if (availablePoints > 0) {
    pointsFactor =
      availablePoints >= thresholdHigh
        ? 1
        : availablePoints / thresholdHigh
  }

  const calMap = config?.calendarFactors ?? DEFAULT_WEIGHTS.calendarFactors
  const liqMap = config?.liquidityFactors ?? DEFAULT_WEIGHTS.liquidityFactors
  const calendarFactor = factor(calMap, eventType)
  const liquidityFactor = factor(liqMap, eventType)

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

  const raw = pointsFactor * wp + calendarFactor * wc + liquidityFactor * wl
  const score = Math.min(1, raw * linguisticBoost * ageModifier * sexModifier)

  return {
    pointsFactor,
    calendarFactor,
    liquidityFactor,
    linguisticBoost,
    ageModifier,
    sexModifier,
    raw,
    score,
  }
}
