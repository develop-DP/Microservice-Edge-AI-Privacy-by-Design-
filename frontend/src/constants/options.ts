import type {
  AgeBucket,
  AvailabilityWindow,
  AvgBasketTier,
  BalanceTier,
  Channel,
  DeviceType,
  Engagement,
  LanguageCode,
  LifecycleSegment,
  PastPurchasesBucket,
  Persona,
  Recency,
  RewardTypePreference,
  Sector,
  Sex,
  TimeOfDayBucket,
  TontineFreq,
  TontinePhase,
} from '@/types/api'

export const SECTORS: Sector[] = [
  'RETAIL',
  'HEALTH',
  'TRANSPORT',
  'BANKING',
  'TELCO',
  'EDUCATION',
  'HOSPITALITY',
]

export const SECTOR_LABELS: Record<Sector, string> = {
  RETAIL: 'Commerce (NACAM G)',
  HEALTH: 'Santé (NACAM Q)',
  TRANSPORT: 'Transport (NACAM H)',
  BANKING: 'Banque (NACAM K)',
  TELCO: 'Télécom (NACAM J)',
  EDUCATION: 'Éducation (NACAM P)',
  HOSPITALITY: 'Hôtellerie (NACAM I)',
}

/** Mapping 1:1 EdgeIA → section NACAM (les autres sections INS restent null). */
export const EDGEIA_NACAM_SECTION: Record<Sector, string> = {
  RETAIL: 'G',
  HEALTH: 'Q',
  TRANSPORT: 'H',
  BANKING: 'K',
  TELCO: 'J',
  EDUCATION: 'P',
  HOSPITALITY: 'I',
}

export const CHANNELS: Channel[] = ['SMS', 'WHATSAPP', 'EMAIL', 'PUSH']

export const CHANNEL_LABELS: Record<Channel, string> = {
  SMS: 'SMS',
  WHATSAPP: 'WhatsApp',
  EMAIL: 'E-mail',
  PUSH: 'Push',
}

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  QUEUED: 'En file',
  SENT: 'Envoyé',
  SKIPPED: 'Ignoré',
  FAILED: 'Échec',
}

export const EVENT_LABELS: Record<string, string> = {
  PAYDAY: 'Jour de paie',
  FESTIVAL: 'Fête (Noël, Tabaski…)',
  MARKET_DAY: 'Jour de marché',
  TONTINE: 'Tontine (cotisation)',
  FUNERAL: 'Deuil / funérailles',
  BACK_TO_SCHOOL: 'Rentrée scolaire',
  HARVEST: 'Récolte (cacao, café…)',
  RAMADAN: 'Ramadan',
  DIASPORA_RETURN: 'Retour diaspora',
}

export const TONTINE_PHASES: TontinePhase[] = ['COTISATION', 'NEUTRE', 'POST_PAYOUT']
export const TONTINE_PHASE_LABELS: Record<TontinePhase, string> = {
  COTISATION: 'Cotisation (liquidité ↓)',
  NEUTRE: 'Neutre',
  POST_PAYOUT: 'Post-payout',
}

export const TONTINE_FREQS: TontineFreq[] = ['HEBDO', 'MENSUEL']
export const TONTINE_FREQ_LABELS: Record<TontineFreq, string> = {
  HEBDO: 'Hebdomadaire',
  MENSUEL: 'Mensuelle',
}

export const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
  { code: 'camfranglais', label: 'Camfranglais' },
  { code: 'pidgin', label: 'Pidgin' },
]

// ── Signaux utilisateur dérivés (Zero-PII) ──────────────────────────────────

export const LIFECYCLE_SEGMENTS: LifecycleSegment[] = [
  'NEW',
  'REGULAR',
  'VIP',
  'AT_RISK',
  'DORMANT',
]

export const LIFECYCLE_SEGMENT_LABELS: Record<LifecycleSegment, string> = {
  NEW: 'Nouveau',
  REGULAR: 'Régulier',
  VIP: 'VIP',
  AT_RISK: 'À risque (churn)',
  DORMANT: 'Dormant',
}

export const BALANCE_TIERS: BalanceTier[] = ['LOW', 'MEDIUM', 'HIGH']

export const BALANCE_TIER_LABELS: Record<BalanceTier, string> = {
  LOW: 'Faible',
  MEDIUM: 'Moyen',
  HIGH: 'Élevé',
}

export const RECENCIES: Recency[] = ['RECENT', 'LAPSED']

export const RECENCY_LABELS: Record<Recency, string> = {
  RECENT: 'Récent',
  LAPSED: 'Inactif',
}

export const ENGAGEMENTS: Engagement[] = ['HIGH_OPENER', 'LOW_OPENER']

export const ENGAGEMENT_LABELS: Record<Engagement, string> = {
  HIGH_OPENER: 'Réceptif',
  LOW_OPENER: 'Peu réceptif',
}

// ── Buckets démographiques (Zero-PII) ───────────────────────────────────────

export const SEXES: Sex[] = ['NA', 'H', 'F']

export const SEX_LABELS: Record<Sex, string> = {
  NA: 'Non précisé',
  H: 'Homme',
  F: 'Femme',
}

/** Civilité rendue pour [CIVILITE] selon le sexe (Zero-PII : reste un libellé neutre). */
export const SEX_CIVILITY: Record<Sex, string> = {
  NA: 'Cher(e) client(e)',
  H: 'Cher client',
  F: 'Chère cliente',
}

export const AGE_BUCKETS: AgeBucket[] = [
  'NA',
  'AGE_18_25',
  'AGE_26_35',
  'AGE_36_50',
  'AGE_50_PLUS',
]

export const AGE_BUCKET_LABELS: Record<AgeBucket, string> = {
  NA: 'Non précisé',
  AGE_18_25: '18-25 ans',
  AGE_26_35: '26-35 ans',
  AGE_36_50: '36-50 ans',
  AGE_50_PLUS: '50 ans et +',
}

// ── Signaux étendus Zero-PII (Privacy-by-Design) ────────────────────────────

export const PERSONAS: Persona[] = [
  'NA',
  'JEUNE_URBAIN',
  'MERE_FAMILLE',
  'COMMERCANT',
  'SALARIE',
]

export const PERSONA_LABELS: Record<Persona, string> = {
  NA: 'Non précisé',
  JEUNE_URBAIN: 'Jeune urbain',
  MERE_FAMILLE: 'Mère de famille',
  COMMERCANT: 'Commerçant',
  SALARIE: 'Salarié',
}

export const PAST_PURCHASES_BUCKETS: PastPurchasesBucket[] = [
  'NONE',
  'LOW_1_3',
  'MID_4_10',
  'HIGH_11_PLUS',
]

export const PAST_PURCHASES_LABELS: Record<PastPurchasesBucket, string> = {
  NONE: 'Aucun',
  LOW_1_3: '1–3',
  MID_4_10: '4–10',
  HIGH_11_PLUS: '11+',
}

export const AVG_BASKET_TIERS: AvgBasketTier[] = ['LOW', 'MEDIUM', 'HIGH']

export const AVG_BASKET_LABELS: Record<AvgBasketTier, string> = {
  LOW: 'Faible',
  MEDIUM: 'Moyen',
  HIGH: 'Élevé',
}

export const TIME_OF_DAY_BUCKETS: TimeOfDayBucket[] = [
  'MORNING',
  'AFTERNOON',
  'EVENING',
  'NIGHT',
]

export const TIME_OF_DAY_LABELS: Record<TimeOfDayBucket, string> = {
  MORNING: 'Matin',
  AFTERNOON: 'Après-midi',
  EVENING: 'Soir',
  NIGHT: 'Nuit',
}

export const REWARD_TYPE_PREFERENCES: RewardTypePreference[] = [
  'NA',
  'DISCOUNT',
  'CASHBACK',
  'POINTS',
  'VOUCHER',
]

export const REWARD_TYPE_LABELS: Record<RewardTypePreference, string> = {
  NA: 'Non précisé',
  DISCOUNT: 'Remise',
  CASHBACK: 'Cashback',
  POINTS: 'Points',
  VOUCHER: 'Bon / voucher',
}

export const AVAILABILITY_WINDOWS: AvailabilityWindow[] = [
  'ANY',
  'BUSINESS_HOURS',
  'EVENING_ONLY',
]

export const AVAILABILITY_LABELS: Record<AvailabilityWindow, string> = {
  ANY: 'N’importe quand',
  BUSINESS_HOURS: 'Heures ouvrées',
  EVENING_ONLY: 'Soir uniquement',
}

export const DEVICE_TYPES: DeviceType[] = ['NA', 'FEATURE_PHONE', 'SMARTPHONE']

export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  NA: 'Non précisé',
  FEATURE_PHONE: 'Feature phone',
  SMARTPHONE: 'Smartphone',
}

export function lifecycleSegmentLabel(v: LifecycleSegment): string {
  return LIFECYCLE_SEGMENT_LABELS[v] ?? v
}

export function balanceTierLabel(v: BalanceTier): string {
  return BALANCE_TIER_LABELS[v] ?? v
}

export function recencyLabel(v: Recency): string {
  return RECENCY_LABELS[v] ?? v
}

export function engagementLabel(v: Engagement): string {
  return ENGAGEMENT_LABELS[v] ?? v
}

export function sexLabel(v: Sex): string {
  return SEX_LABELS[v] ?? v
}

export function ageBucketLabel(v: AgeBucket): string {
  return AGE_BUCKET_LABELS[v] ?? v
}

/** Rend [CIVILITE] selon le sexe (H → « Cher client », F → « Chère cliente »). */
export function civilityFor(sex: Sex | undefined | null): string {
  return SEX_CIVILITY[(sex ?? 'NA') as Sex] ?? SEX_CIVILITY.NA
}

export function sectorLabel(sector: Sector): string {
  return SECTOR_LABELS[sector] ?? sector
}

export function channelLabel(channel: Channel | string): string {
  return CHANNEL_LABELS[channel as Channel] ?? channel
}

export function eventLabel(eventType: string | null | undefined): string {
  if (!eventType) return '—'
  if (eventType.includes('+')) {
    return eventType
      .split('+')
      .map(part => EVENT_LABELS[part] ?? part)
      .join(' · ')
  }
  return EVENT_LABELS[eventType] ?? eventType
}

export function deliveryStatusLabel(status: string): string {
  return DELIVERY_STATUS_LABELS[status] ?? status
}

export function deliveryStatusClass(status: string): string {
  switch (status) {
    case 'SENT':
      return 'delivery-status--sent'
    case 'SKIPPED':
      return 'delivery-status--skipped'
    case 'FAILED':
      return 'delivery-status--failed'
    case 'QUEUED':
      return 'delivery-status--queued'
    default:
      return 'delivery-status--muted'
  }
}

// ── Aires culturelles (PFE Ref) & Départements ───────────────────────────────

export const CULTURAL_AREAS = [
  { code: 'CM', label: 'Transversal National (CM)' },
  { code: 'BASSIN_CONGO', label: 'Bassin du Congo / Forêt (Centre, Sud, Est)' },
  { code: 'COTE_ATLANTE', label: 'Côte Atlantique / Sawa (Littoral, Sud-Ouest)' },
  { code: 'GT_SUD_OUEST', label: 'Grassfields / Hauts-Plateaux (Ouest, Nord-Ouest)' },
  { code: 'SAHEL', label: 'Soudano-Sahélien / Nord (Adamaoua, Nord, Extrême-Nord)' },
] as const

export const DEPARTMENTS = [
  { code: 'ALL', label: 'Tous les départements' },
  { code: 'MFOUNDI', label: 'Mfoundi (Yaoundé)' },
  { code: 'WOURI', label: 'Wouri (Douala)' },
  { code: 'MIFI', label: 'Mifi (Bafoussam)' },
  { code: 'BENOUÉ', label: 'Bénoué (Garoua)' },
  { code: 'OCEAN', label: 'Océan (Kribi)' },
  { code: 'FAKO', label: 'Fako (Limbe / Buea)' },
  { code: 'MEZAM', label: 'Mezam (Bamenda)' },
  { code: 'DIAMARÉ', label: 'Diamaré (Maroua)' },
  { code: 'SANAGA_MARITIME', label: 'Sanaga-Maritime (Edéa)' },
  { code: 'NYONG_ET_SO_O', label: 'Nyong-et-So’o (Mbalmayo)' },
  { code: 'HAUT_NKAM', label: 'Haut-Nkam (Bafang)' },
  { code: 'LEKIE', label: 'Lekié (Monatélé)' },
] as const

