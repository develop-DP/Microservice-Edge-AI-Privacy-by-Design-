/**
 * demoSeed.ts — Pré-remplissage démo
 *
 * Injecte dans localStorage/sessionStorage des données réalistes pour
 * que le Dashboard et la page Audit soient peuplés dès le premier chargement.
 *
 * Usage :
 *   import { seedDemoData, clearDemoSeed } from '@/utils/demoSeed'
 *   seedDemoData()   // injecte si absent
 *   clearDemoSeed()  // remet à zéro
 */

import type { AuditEntry, AuditKind } from '@/utils/auditLog'
import type { BenchmarkReport } from '@/types/api'

const AUDIT_KEY = 'ls_audit_log'
const BENCHMARK_KEY = 'ls_last_benchmark'
const SEED_MARKER = 'ls_demo_seed_v1'

// ── Helpers ────────────────────────────────────────────────────────────────

function isoAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

// ── Données audit réalistes ────────────────────────────────────────────────

const SEED_AUDIT_ENTRIES: AuditEntry[] = [
  // --- Incitations ---
  {
    id: uid('seed-inc'),
    at: isoAgo(2),
    kind: 'incentive' as AuditKind,
    summary: 'Incitation générée — RETAIL→BANKING · VIP · 850 pts · SMS',
    detail: {
      score: 0.87,
      tone: 'FESTIVE',
      channels: ['SMS'],
      processingTimeMs: 142,
      segment: 'VIP',
    },
  },
  {
    id: uid('seed-inc'),
    at: isoAgo(5),
    kind: 'incentive' as AuditKind,
    summary: 'Incitation générée — TELCO→RETAIL · REGULAR · 320 pts · WHATSAPP',
    detail: {
      score: 0.71,
      tone: 'NEUTRAL',
      channels: ['WHATSAPP'],
      processingTimeMs: 118,
      segment: 'REGULAR',
    },
  },
  {
    id: uid('seed-inc'),
    at: isoAgo(11),
    kind: 'incentive' as AuditKind,
    summary: 'Incitation générée — BANKING→HEALTH · AT_RISK · 150 pts · PUSH',
    detail: {
      score: 0.58,
      tone: 'EMPATHETIC',
      channels: ['PUSH'],
      processingTimeMs: 165,
      segment: 'AT_RISK',
    },
  },
  {
    id: uid('seed-inc'),
    at: isoAgo(18),
    kind: 'incentive' as AuditKind,
    summary: 'Incitation générée — RETAIL→TRANSPORT · NEW · 500 pts · SMS+PUSH',
    detail: {
      score: 0.76,
      tone: 'FESTIVE',
      channels: ['SMS', 'PUSH'],
      processingTimeMs: 134,
      segment: 'NEW',
    },
  },
  {
    id: uid('seed-inc'),
    at: isoAgo(27),
    kind: 'incentive' as AuditKind,
    summary: 'Incitation générée — HEALTH→RETAIL · VIP · 1200 pts · WHATSAPP',
    detail: {
      score: 0.93,
      tone: 'FESTIVE',
      channels: ['WHATSAPP'],
      processingTimeMs: 109,
      segment: 'VIP',
    },
  },

  // --- Chat ---
  {
    id: uid('seed-chat'),
    at: isoAgo(8),
    kind: 'chat' as AuditKind,
    summary: 'Chat — "Explique le scoring SI(t)" · 312 tokens · 1 840 ms',
    detail: { tokens: 312, inference_ms: 1840, rag_chunks: 3, guardrail_blocked: false },
  },
  {
    id: uid('seed-chat'),
    at: isoAgo(22),
    kind: 'chat' as AuditKind,
    summary: 'Chat — "Exemple de message Camfranglais tontine" · 287 tokens · 2 210 ms',
    detail: { tokens: 287, inference_ms: 2210, rag_chunks: 4, guardrail_blocked: false },
  },
  {
    id: uid('seed-chat'),
    at: isoAgo(35),
    kind: 'chat' as AuditKind,
    summary: 'Chat — "Guardrails : que faire si PII détecté ?" · 198 tokens · 1 650 ms',
    detail: { tokens: 198, inference_ms: 1650, rag_chunks: 2, guardrail_blocked: false },
  },

  // --- RAG ---
  {
    id: uid('seed-rag'),
    at: isoAgo(14),
    kind: 'rag' as AuditKind,
    summary: 'RAG — "tontine hebdomadaire Douala" · 5 chunks · score 0.84',
    detail: { query: 'tontine hebdomadaire Douala', chunks: 5, topScore: 0.84 },
  },
  {
    id: uid('seed-rag'),
    at: isoAgo(32),
    kind: 'rag' as AuditKind,
    summary: 'RAG — "fête nationale Cameroun" · 4 chunks · score 0.79',
    detail: { query: 'fête nationale Cameroun', chunks: 4, topScore: 0.79 },
  },

  // --- Guardrails ---
  {
    id: uid('seed-guard'),
    at: isoAgo(16),
    kind: 'guardrail' as AuditKind,
    summary: 'Guardrail check — PASS · aucun PII · template valide',
    detail: { blocked: false, reason: null, piiFound: false },
  },
  {
    id: uid('seed-guard'),
    at: isoAgo(40),
    kind: 'guardrail' as AuditKind,
    summary: 'Guardrail check — BLOQUÉ · terme médical détecté',
    detail: { blocked: true, reason: 'forbidden_medical_term', piiFound: false },
  },

  // --- Benchmark ---
  {
    id: uid('seed-bench'),
    at: isoAgo(45),
    kind: 'benchmark' as AuditKind,
    summary: 'Benchmark n=100 · avg 87 ms · PII=0',
    detail: {
      n: 100,
      concurrency: 10,
      avgLatencyMs: 87.3,
      piiLeakCount: 0,
    },
  },

  // --- Système ---
  {
    id: uid('seed-sys'),
    at: isoAgo(60),
    kind: 'system' as AuditKind,
    summary: 'Session démo initialisée — GGUF Qwen2.5-7B chargé · warm-up 11 240 ms',
    detail: { warmup_ms: 11240, model: 'Qwen2.5-7B-Instruct-Q4_K_M', stub_mode: false },
  },
]

// ── Données benchmark réalistes ────────────────────────────────────────────

const SEED_BENCHMARK: {
  n: number
  concurrency: number
  report: BenchmarkReport
  at: string
} = {
  n: 100,
  concurrency: 10,
  at: isoAgo(45),
  report: {
    totalRequests: 100,
    avgLatencyMs: 87.3,
    p95LatencyMs: 148.6,
    p99LatencyMs: 172.4,
    maxLatencyMs: 193.1,
    minLatencyMs: 34.2,
    throughputRps: 112.4,
    heapUsedMb: 312,
    heapMaxMb: 512,
    piiLeakCount: 0,
    guardrailTriggers: 2,
    slmFallbackCount: 0,
  },
}

// ── API publique ───────────────────────────────────────────────────────────

/**
 * Injecte les données de seed uniquement si elles n'ont jamais été injectées
 * (marqueur `ls_demo_seed_v1`). Passe silencieusement si déjà fait.
 */
export function seedDemoData(opts: { force?: boolean } = {}): {
  auditAdded: number
  benchmarkSet: boolean
  alreadySeeded: boolean
} {
  const alreadySeeded = localStorage.getItem(SEED_MARKER) === '1'

  if (alreadySeeded && !opts.force) {
    return { auditAdded: 0, benchmarkSet: false, alreadySeeded: true }
  }

  // ── Audit ──
  let existing: AuditEntry[] = []
  try {
    const raw = localStorage.getItem(AUDIT_KEY)
    if (raw) existing = JSON.parse(raw) as AuditEntry[]
    if (!Array.isArray(existing)) existing = []
  } catch {
    existing = []
  }

  const knownIds = new Set(existing.map(e => e.id))
  const toAdd = SEED_AUDIT_ENTRIES.filter(e => !knownIds.has(e.id))
  const merged = [...toAdd, ...existing].sort((a, b) => b.at.localeCompare(a.at))
  localStorage.setItem(AUDIT_KEY, JSON.stringify(merged))

  // ── Benchmark ──
  sessionStorage.setItem(BENCHMARK_KEY, JSON.stringify(SEED_BENCHMARK))

  // ── Marqueur ──
  localStorage.setItem(SEED_MARKER, '1')

  return { auditAdded: toAdd.length, benchmarkSet: true, alreadySeeded: false }
}

/**
 * Efface les données de seed ET le marqueur, pour permettre un re-seed propre.
 */
export function clearDemoSeed(): void {
  localStorage.removeItem(AUDIT_KEY)
  localStorage.removeItem(SEED_MARKER)
  sessionStorage.removeItem(BENCHMARK_KEY)
}

export { SEED_MARKER }
