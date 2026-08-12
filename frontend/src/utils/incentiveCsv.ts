/**
 * CSV import for batch incentive generation (Zero-PII).
 * Accepts UUID + behavioural buckets only — never phone/email/name columns.
 */

import { AGE_BUCKETS, CHANNELS, LANGUAGES, SECTORS, SEXES } from '@/constants/options'
import type {
  AgeBucket,
  Channel,
  IncentiveRequest,
  LanguageCode,
  Sector,
  Sex,
} from '@/types/api'
import type { IncentiveDefaults } from '@/utils/incentiveDefaults'
import { generateUUID } from '@/utils/uuid'

/**
 * Hard cap — SLM inference is slow; keep ops batches small.
 * Override via Vite env `VITE_BATCH_MAX_ROWS` (mirrored as BATCH_MAX_ROWS in UI).
 */
const envMax = Number(import.meta.env.VITE_BATCH_MAX_ROWS)
export const BATCH_MAX_ROWS =
  Number.isFinite(envMax) && envMax >= 1 && envMax <= 500 ? Math.floor(envMax) : 50

/** Parallel POST /api/v1/incentive calls. Override: VITE_BATCH_CONCURRENCY */
const envConc = Number(import.meta.env.VITE_BATCH_CONCURRENCY)
export const BATCH_CONCURRENCY =
  Number.isFinite(envConc) && envConc >= 1 && envConc <= 20 ? Math.floor(envConc) : 2

export const INCENTIVE_CSV_HEADERS = [
  'userUuid',
  'sourceSector',
  'targetSector',
  'availablePoints',
  'languageCode',
  'region',
  'channels',
  'sex',
  'ageBucket',
] as const

export type IncentiveCsvHeader = (typeof INCENTIVE_CSV_HEADERS)[number]

/** Column names that must never appear (Zero-PII). */
const FORBIDDEN_PII_HEADERS = new Set([
  'phone',
  'telephone',
  'tel',
  'mobile',
  'msisdn',
  'email',
  'e-mail',
  'mail',
  'adresse',
  'address',
  'nom',
  'name',
  'prenom',
  'prénom',
  'firstname',
  'lastname',
  'fullname',
  'iban',
  'compte',
  'account',
  'cin',
  'cni',
  'passport',
  'ssn',
])

export type ParsedIncentiveRow = {
  rowIndex: number
  request: IncentiveRequest
  warnings: string[]
}

export type ParseIncentiveCsvResult = {
  rows: ParsedIncentiveRow[]
  errors: string[]
}

const SECTOR_SET = new Set<string>(SECTORS)
const CHANNEL_SET = new Set<string>(CHANNELS)
const LANG_SET = new Set<string>(LANGUAGES.map(l => l.code))
const SEX_SET = new Set<string>(SEXES)
const AGE_SET = new Set<string>(AGE_BUCKETS)

function normalizeHeader(h: string): string {
  return h.trim().replace(/^\uFEFF/, '').toLowerCase()
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      result.push(unquote(current.trim()))
      current = ''
    } else {
      current += char
    }
  }
  result.push(unquote(current.trim()))
  return result
}

function unquote(value: string): string {
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return value.slice(1, -1).replace(/""/g, '"')
  }
  return value
}

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/** Map known aliases → canonical IncentiveRequest keys. */
function resolveHeader(raw: string): IncentiveCsvHeader | null {
  const h = normalizeHeader(raw)
  const aliases: Record<string, IncentiveCsvHeader> = {
    useruuid: 'userUuid',
    uuid: 'userUuid',
    user_uuid: 'userUuid',
    sourcesector: 'sourceSector',
    source_sector: 'sourceSector',
    source: 'sourceSector',
    targetsector: 'targetSector',
    target_sector: 'targetSector',
    target: 'targetSector',
    availablepoints: 'availablePoints',
    available_points: 'availablePoints',
    points: 'availablePoints',
    languagecode: 'languageCode',
    language_code: 'languageCode',
    language: 'languageCode',
    lang: 'languageCode',
    region: 'region',
    channels: 'channels',
    channel: 'channels',
    sex: 'sex',
    genre: 'sex',
    agebucket: 'ageBucket',
    age_bucket: 'ageBucket',
    age: 'ageBucket',
  }
  return aliases[h] ?? null
}

function parseChannels(raw: string, fallback: Channel[]): Channel[] {
  const trimmed = raw.trim()
  if (!trimmed) return [...fallback]
  const parts = trimmed
    .split(/[|;/\s]+/)
    .map(p => p.trim().toUpperCase())
    .filter(Boolean)
  const valid = parts.filter((p): p is Channel => CHANNEL_SET.has(p))
  return valid.length > 0 ? valid : [...fallback]
}

function parseSector(raw: string, fallback: Sector): Sector | null {
  const v = raw.trim().toUpperCase()
  if (!v) return fallback
  return SECTOR_SET.has(v) ? (v as Sector) : null
}

function parseLanguage(raw: string, fallback: LanguageCode): LanguageCode | null {
  const v = raw.trim().toLowerCase()
  if (!v) return fallback
  return LANG_SET.has(v) ? (v as LanguageCode) : null
}

function parseSex(raw: string, fallback: Sex): Sex | null {
  const v = raw.trim().toUpperCase()
  if (!v) return fallback
  return SEX_SET.has(v) ? (v as Sex) : null
}

function parseAge(raw: string, fallback: AgeBucket): AgeBucket | null {
  const v = raw.trim().toUpperCase()
  if (!v) return fallback
  return AGE_SET.has(v) ? (v as AgeBucket) : null
}

function parsePoints(raw: string, fallback: number): number | null {
  const t = raw.trim()
  if (!t) return fallback
  const n = Number(t.replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n)
}

export type BuildRowOptions = {
  defaults: IncentiveDefaults
  /** Force fastMode for every row (batch default: true). */
  fastMode: boolean
  useDefaultsForMissing: boolean
}

/**
 * Build one IncentiveRequest from a sparse row object + operator presets.
 */
export function buildIncentiveFromRow(
  cells: Partial<Record<IncentiveCsvHeader, string>>,
  opts: BuildRowOptions,
  rowIndex: number,
): { request?: IncentiveRequest; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const d = opts.defaults
  const useDef = opts.useDefaultsForMissing

  const uuidRaw = (cells.userUuid ?? '').trim()
  const userUuid = uuidRaw || generateUUID()
  if (!uuidRaw) warnings.push(`Ligne ${rowIndex} : userUuid généré automatiquement`)

  const source = parseSector(cells.sourceSector ?? '', useDef ? d.sourceSector : ('' as Sector))
  if (!source) errors.push(`Ligne ${rowIndex} : sourceSector invalide « ${cells.sourceSector} »`)

  const target = parseSector(cells.targetSector ?? '', useDef ? d.targetSector : ('' as Sector))
  if (!target) errors.push(`Ligne ${rowIndex} : targetSector invalide « ${cells.targetSector} »`)

  const points = parsePoints(
    cells.availablePoints ?? '',
    useDef ? d.availablePoints : NaN,
  )
  if (points == null || !Number.isFinite(points)) {
    errors.push(`Ligne ${rowIndex} : availablePoints invalide « ${cells.availablePoints} »`)
  }

  const lang = parseLanguage(
    cells.languageCode ?? '',
    useDef ? d.languageCode : ('' as LanguageCode),
  )
  if (!lang) errors.push(`Ligne ${rowIndex} : languageCode invalide « ${cells.languageCode} »`)

  const regionRaw = (cells.region ?? '').trim()
  const region = regionRaw || (useDef ? d.region : undefined)

  const channels = parseChannels(cells.channels ?? '', useDef ? d.channels : [])
  if (channels.length === 0) {
    errors.push(`Ligne ${rowIndex} : channels manquant ou invalide`)
  }

  const sex = parseSex(cells.sex ?? '', useDef ? d.sex : 'NA')
  if (!sex) errors.push(`Ligne ${rowIndex} : sex invalide « ${cells.sex} »`)

  const ageBucket = parseAge(cells.ageBucket ?? '', useDef ? d.ageBucket : 'NA')
  if (!ageBucket) errors.push(`Ligne ${rowIndex} : ageBucket invalide « ${cells.ageBucket} »`)

  if (errors.length > 0 || !source || !target || points == null || !lang || !sex || !ageBucket) {
    return { errors, warnings }
  }

  const fastMode = opts.fastMode
  return {
    request: {
      userUuid,
      sourceSector: source,
      targetSector: target,
      availablePoints: points,
      languageCode: lang,
      region: region || undefined,
      channels,
      sex,
      ageBucket,
      fastMode,
      skipRag: fastMode ? true : !!d.skipRag,
    },
    errors,
    warnings,
  }
}

/**
 * Reject CSV if any header looks like PII. Returns list of forbidden headers found.
 */
export function findForbiddenPiiHeaders(headers: string[]): string[] {
  return headers.filter(h => FORBIDDEN_PII_HEADERS.has(normalizeHeader(h)))
}

/**
 * Parse CSV text into validated IncentiveRequest rows.
 */
export function parseIncentiveCsv(
  content: string,
  opts: BuildRowOptions,
): ParseIncentiveCsvResult {
  const errors: string[] = []
  const text = content.replace(/^\uFEFF/, '').trim()
  if (!text) {
    return { rows: [], errors: ['Fichier CSV vide.'] }
  }

  const lines = text.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim().length > 0)
  if (lines.length < 2) {
    return { rows: [], errors: ['Le CSV doit contenir une ligne d’en-tête et au moins une donnée.'] }
  }

  const rawHeaders = parseCsvLine(lines[0])
  const forbidden = findForbiddenPiiHeaders(rawHeaders)
  if (forbidden.length > 0) {
    return {
      rows: [],
      errors: [
        `Colonnes interdites (Zero-PII) : ${forbidden.join(', ')}. ` +
          'Utilisez uniquement un UUID et des buckets comportementaux — jamais téléphone, e-mail ou nom.',
      ],
    }
  }

  const mapped = rawHeaders.map(resolveHeader)
  if (!mapped.some(Boolean)) {
    return {
      rows: [],
      errors: [
        `En-têtes non reconnus. Attendu : ${INCENTIVE_CSV_HEADERS.join(', ')}`,
      ],
    }
  }

  const dataLines = lines.slice(1)
  if (dataLines.length > BATCH_MAX_ROWS) {
    return {
      rows: [],
      errors: [`Trop de lignes (${dataLines.length}). Maximum : ${BATCH_MAX_ROWS}.`],
    }
  }

  const rows: ParsedIncentiveRow[] = []
  dataLines.forEach((line, i) => {
    const rowIndex = i + 2 // 1-based + header
    const parts = parseCsvLine(line)
    if (parts.every(p => !p.trim())) return

    const cells: Partial<Record<IncentiveCsvHeader, string>> = {}
    mapped.forEach((key, idx) => {
      if (key) cells[key] = parts[idx] ?? ''
    })

    const built = buildIncentiveFromRow(cells, opts, rowIndex)
    if (built.errors.length) {
      errors.push(...built.errors)
      return
    }
    if (built.request) {
      rows.push({ rowIndex, request: built.request, warnings: built.warnings })
    }
  })

  if (rows.length === 0 && errors.length === 0) {
    errors.push('Aucune ligne valide à traiter.')
  }

  return { rows, errors }
}

/** Downloadable CSV template (3 sample rows). */
export function buildIncentiveCsvTemplate(defaults: IncentiveDefaults): string {
  const header = INCENTIVE_CSV_HEADERS.join(',')
  const samples = [
    [
      '',
      defaults.sourceSector,
      defaults.targetSector,
      String(defaults.availablePoints),
      defaults.languageCode,
      defaults.region,
      defaults.channels.join('|'),
      defaults.sex,
      defaults.ageBucket,
    ],
    ['', 'BANKING', 'TELCO', '850', 'fr', 'CM', 'SMS', 'H', 'AGE_26_35'],
    ['', 'TELCO', 'RETAIL', '320', 'camfranglais', 'CM', 'SMS|PUSH', 'F', 'AGE_18_25'],
  ]
  const body = samples.map(cols => cols.map(c => escapeCsvField(c)).join(',')).join('\n')
  return `${header}\n${body}\n`
}

export function downloadIncentiveCsvTemplate(defaults: IncentiveDefaults): void {
  const csv = buildIncentiveCsvTemplate(defaults)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'edgeia-incentive-batch-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

/** Empty editable row for manual entry. */
export function emptyManualRow(defaults: IncentiveDefaults): Partial<Record<IncentiveCsvHeader, string>> {
  return {
    userUuid: '',
    sourceSector: defaults.sourceSector,
    targetSector: defaults.targetSector,
    availablePoints: String(defaults.availablePoints),
    languageCode: defaults.languageCode,
    region: defaults.region,
    channels: defaults.channels.join('|'),
    sex: defaults.sex,
    ageBucket: defaults.ageBucket,
  }
}

/** Résultat d'une ligne de lot (export CSV Zero-PII — pas de téléphone/e-mail). */
export type BatchResultExportRow = {
  uuid: string
  sourceSector: string
  targetSector: string
  status: 'OK' | 'ECHEC'
  latencyMs?: number
  score?: number
  messageSnippet?: string
  error?: string
}

export function buildBatchResultsCsv(rows: BatchResultExportRow[]): string {
  const header = [
    'userUuid',
    'sourceSector',
    'targetSector',
    'status',
    'latencyMs',
    'score',
    'messageSnippet',
    'error',
  ].join(',')
  const body = rows
    .map(r =>
      [
        escapeCsvField(r.uuid),
        escapeCsvField(r.sourceSector),
        escapeCsvField(r.targetSector),
        escapeCsvField(r.status),
        escapeCsvField(r.latencyMs != null ? String(r.latencyMs) : ''),
        escapeCsvField(r.score != null ? String(r.score) : ''),
        escapeCsvField(r.messageSnippet ?? ''),
        escapeCsvField(r.error ?? ''),
      ].join(','),
    )
    .join('\n')
  return `${header}\n${body}\n`
}

export function downloadBatchResultsCsv(rows: BatchResultExportRow[]): void {
  const csv = buildBatchResultsCsv(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `edgeia-incentive-batch-results-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Tronque le template pour export (Zero-PII : placeholders seulement). */
export function snippetMessage(text: string | undefined | null, max = 120): string {
  if (!text) return ''
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length <= max ? one : `${one.slice(0, max - 1)}…`
}

export function rowsFromManualTable(
  table: Array<Partial<Record<IncentiveCsvHeader, string>>>,
  opts: BuildRowOptions,
): ParseIncentiveCsvResult {
  const errors: string[] = []
  const rows: ParsedIncentiveRow[] = []

  if (table.length > BATCH_MAX_ROWS) {
    return { rows: [], errors: [`Trop de lignes (${table.length}). Maximum : ${BATCH_MAX_ROWS}.`] }
  }

  table.forEach((cells, i) => {
    const rowIndex = i + 1
    const isBlank = INCENTIVE_CSV_HEADERS.every(h => !(cells[h] ?? '').trim())
    if (isBlank) return
    const built = buildIncentiveFromRow(cells, opts, rowIndex)
    if (built.errors.length) {
      errors.push(...built.errors)
      return
    }
    if (built.request) {
      rows.push({ rowIndex, request: built.request, warnings: built.warnings })
    }
  })

  if (rows.length === 0 && errors.length === 0) {
    errors.push('Ajoutez au moins une ligne à traiter.')
  }

  return { rows, errors }
}
