const KEY = 'ls_audit_log'
const LEGACY_SESSION_KEY = 'ls_audit_log'
const MAX = 80
/** Retain entries for 30 days in localStorage (beyond browser session). */
export const AUDIT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export type AuditKind =
  | 'incentive'
  | 'benchmark'
  | 'guardrail'
  | 'chat'
  | 'rag'
  | 'system'
  | 'outcome'

export type AuditEntry = {
  id: string
  at: string
  kind: AuditKind
  summary: string
  detail?: Record<string, unknown>
}

function prune(entries: AuditEntry[]): AuditEntry[] {
  const cutoff = Date.now() - AUDIT_RETENTION_MS
  return entries
    .filter(e => {
      const t = Date.parse(e.at)
      return Number.isFinite(t) ? t >= cutoff : true
    })
    .slice(0, MAX)
}

function migrateFromSession(): AuditEntry[] {
  try {
    const raw = sessionStorage.getItem(LEGACY_SESSION_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AuditEntry[]
    if (!Array.isArray(parsed) || parsed.length === 0) return []
    sessionStorage.removeItem(LEGACY_SESSION_KEY)
    return parsed
  } catch {
    return []
  }
}

function readAll(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    let entries: AuditEntry[] = []
    if (raw) {
      const parsed = JSON.parse(raw) as AuditEntry[]
      if (Array.isArray(parsed)) entries = parsed
    }
    const legacy = migrateFromSession()
    if (legacy.length > 0) {
      const known = new Set(entries.map(e => e.id))
      const merged = [
        ...legacy.filter(e => e?.id && !known.has(e.id)),
        ...entries,
      ].sort((a, b) => b.at.localeCompare(a.at))
      entries = prune(merged)
      writeAll(entries)
      return entries
    }
    const pruned = prune(entries)
    if (pruned.length !== entries.length) writeAll(pruned)
    return pruned
  } catch {
    return []
  }
}

function writeAll(entries: AuditEntry[]): void {
  localStorage.setItem(KEY, JSON.stringify(prune(entries)))
}

export function listAuditEntries(): AuditEntry[] {
  return readAll()
}

export function appendAudit(
  kind: AuditKind,
  summary: string,
  detail?: Record<string, unknown>,
): void {
  const entry: AuditEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    kind,
    summary,
    detail,
  }
  writeAll([entry, ...readAll()])
}

export function clearAuditLog(): void {
  localStorage.removeItem(KEY)
  try {
    sessionStorage.removeItem(LEGACY_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

export function exportAuditJson(): string {
  return JSON.stringify(readAll(), null, 2)
}

/**
 * Importe un journal exporté (JSON) et le fusionne avec le journal local.
 * Retourne le nombre d'entrées ajoutées. Lance une erreur si le JSON est invalide.
 */
export function importAuditJson(json: string): number {
  const parsed = JSON.parse(json) as unknown
  if (!Array.isArray(parsed)) {
    throw new Error('Format invalide — un tableau d’entrées est attendu')
  }
  const existing = readAll()
  const known = new Set(existing.map(e => e.id))
  const incoming = parsed.filter(
    (e): e is AuditEntry =>
      typeof e === 'object' &&
      e !== null &&
      typeof (e as AuditEntry).id === 'string' &&
      typeof (e as AuditEntry).at === 'string' &&
      typeof (e as AuditEntry).kind === 'string' &&
      typeof (e as AuditEntry).summary === 'string' &&
      !known.has((e as AuditEntry).id),
  )
  if (incoming.length > 0) {
    const merged = [...incoming, ...existing].sort((a, b) => b.at.localeCompare(a.at))
    writeAll(merged)
  }
  return incoming.length
}
