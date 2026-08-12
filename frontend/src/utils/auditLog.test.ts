import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  appendAudit,
  AUDIT_RETENTION_MS,
  clearAuditLog,
  importAuditJson,
  listAuditEntries,
} from '@/utils/auditLog'

describe('auditLog', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('persists entries in localStorage across reads', () => {
    appendAudit('incentive', 'Test incitation', { score: 0.9 })
    const entries = listAuditEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0].kind).toBe('incentive')
    expect(entries[0].summary).toBe('Test incitation')
    expect(localStorage.getItem('ls_audit_log')).toContain('Test incitation')
  })

  it('migrates legacy sessionStorage into localStorage', () => {
    const legacy = [
      {
        id: 'legacy-1',
        at: new Date().toISOString(),
        kind: 'chat',
        summary: 'Ancien chat',
      },
    ]
    sessionStorage.setItem('ls_audit_log', JSON.stringify(legacy))
    const entries = listAuditEntries()
    expect(entries.some(e => e.id === 'legacy-1')).toBe(true)
    expect(sessionStorage.getItem('ls_audit_log')).toBeNull()
    expect(localStorage.getItem('ls_audit_log')).toContain('legacy-1')
  })

  it('prunes entries older than retention window', () => {
    const oldAt = new Date(Date.now() - AUDIT_RETENTION_MS - 60_000).toISOString()
    localStorage.setItem(
      'ls_audit_log',
      JSON.stringify([
        {
          id: 'old',
          at: oldAt,
          kind: 'system',
          summary: 'Trop vieux',
        },
        {
          id: 'fresh',
          at: new Date().toISOString(),
          kind: 'rag',
          summary: 'Récent',
        },
      ]),
    )
    const entries = listAuditEntries()
    expect(entries.map(e => e.id)).toEqual(['fresh'])
  })

  it('clears local and legacy session keys', () => {
    appendAudit('benchmark', 'Bench')
    sessionStorage.setItem('ls_audit_log', '[]')
    clearAuditLog()
    expect(listAuditEntries()).toEqual([])
    expect(localStorage.getItem('ls_audit_log')).toBeNull()
  })

  it('imports without duplicating ids', () => {
    appendAudit('guardrail', 'Check')
    const existing = listAuditEntries()[0]
    const added = importAuditJson(
      JSON.stringify([
        existing,
        {
          id: 'import-2',
          at: new Date().toISOString(),
          kind: 'system',
          summary: 'Importé',
        },
      ]),
    )
    expect(added).toBe(1)
    expect(listAuditEntries()).toHaveLength(2)
  })
})
