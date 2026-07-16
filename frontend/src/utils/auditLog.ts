const KEY = 'ls_audit_log'
const MAX = 80

export type AuditKind =
  | 'incentive'
  | 'benchmark'
  | 'guardrail'
  | 'chat'
  | 'rag'
  | 'system'

export type AuditEntry = {
  id: string
  at: string
  kind: AuditKind
  summary: string
  detail?: Record<string, unknown>
}

function readAll(): AuditEntry[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AuditEntry[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAll(entries: AuditEntry[]): void {
  sessionStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX)))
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
  sessionStorage.removeItem(KEY)
}

export function exportAuditJson(): string {
  return JSON.stringify(readAll(), null, 2)
}

/**
 * Importe un journal exporté (JSON) et le fusionne avec la session courante.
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
