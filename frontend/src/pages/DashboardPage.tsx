import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAiHealth, fetchBackendHealth } from '@/api/client'
import { getLastBenchmarkKey } from '@/auth/auth'
import KpiCard from '@/components/KpiCard'
import Modal from '@/components/Modal'
import { KpiSkeleton, PanelSkeleton } from '@/components/Skeleton'
import {
  IconCalendar,
  IconClock,
  IconShield,
  IconSpark,
  IconZap,
} from '@/components/icons'
import { listAuditEntries, type AuditEntry } from '@/utils/auditLog'
import { useCulturalEventsStore } from '@/store/culturalEventsStore'
import type {
  AiHealthResponse,
  BackendHealthResponse,
  BenchmarkReport,
} from '@/types/api'
import { CHANNELS, channelLabel, eventLabel } from '@/constants/options'

const LazyCharts = lazy(() => import('@/components/DashboardCharts'))

type StoredBenchmark = {
  n: number
  concurrency: number
  report: BenchmarkReport
  at: string
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.max(0, Math.round(diff / 60_000))
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  return `il y a ${h} h`
}

function countByKind(entries: AuditEntry[]) {
  const map: Record<string, number> = {}
  for (const e of entries) {
    map[e.kind] = (map[e.kind] ?? 0) + 1
  }
  return map
}

function channelShare(entries: AuditEntry[]) {
  const counts: Record<string, number> = Object.fromEntries(CHANNELS.map(c => [c, 0]))
  let total = 0
  for (const e of entries) {
    if (e.kind !== 'incentive') continue
    const chs = e.detail?.channels
    if (Array.isArray(chs)) {
      for (const c of chs) {
        const key = String(c)
        if (key in counts) {
          counts[key] += 1
          total += 1
        }
      }
    } else {
      counts.PUSH += 1
      total += 1
    }
  }
  if (total === 0) {
    return {
      total: 0,
      rows: [
        { channel: 'SMS', pct: 35 },
        { channel: 'WHATSAPP', pct: 28 },
        { channel: 'PUSH', pct: 22 },
        { channel: 'EMAIL', pct: 15 },
      ],
      demo: true,
    }
  }
  return {
    total,
    rows: CHANNELS.map(c => ({
      channel: c,
      pct: Math.round((counts[c] / total) * 1000) / 10,
    })).filter(r => r.pct > 0),
    demo: false,
  }
}

export default function DashboardPage() {
  const [ai, setAi] = useState<AiHealthResponse | null>(null)
  const [backend, setBackend] = useState<BackendHealthResponse | null>(null)
  const allEvents = useCulturalEventsStore(s => s.events)
  const refreshActive = useCulturalEventsStore(s => s.refreshActive)
  const events = useMemo(
    () => allEvents.filter(e => e.activeToday && e.region === 'CM'),
    [allEvents],
  )
  const [bench, setBench] = useState<StoredBenchmark | null>(null)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [aiLoading, setAiLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [detailEntry, setDetailEntry] = useState<AuditEntry | null>(null)

  const refresh = useCallback(async () => {
    const localAudit = listAuditEntries()
    setAudit(localAudit)
    try {
      const raw = sessionStorage.getItem(getLastBenchmarkKey())
      setBench(raw ? (JSON.parse(raw) as StoredBenchmark) : null)
    } catch {
      setBench(null)
    }

    setAiLoading(true)
    fetchAiHealth()
      .then(v => setAi(v))
      .catch(() => {
        setAi(null)
      })
      .finally(() => setAiLoading(false))

    Promise.allSettled([fetchBackendHealth(), refreshActive('CM')]).then(([beR]) => {
      const be = beR.status === 'fulfilled' ? beR.value : null
      setBackend(be)
      setUpdatedAt(new Date())
    })
  }, [refreshActive])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Recharger le dernier benchmark après navigation / focus (évite KPI « — » stale)
  useEffect(() => {
    const reloadBench = () => {
      try {
        const raw = sessionStorage.getItem(getLastBenchmarkKey())
        setBench(raw ? (JSON.parse(raw) as StoredBenchmark) : null)
      } catch {
        setBench(null)
      }
    }
    const onVis = () => {
      if (document.visibilityState === 'visible') reloadBench()
    }
    window.addEventListener('focus', reloadBench)
    document.addEventListener('visibilitychange', onVis)
    const id = window.setInterval(reloadBench, 4000)
    return () => {
      window.removeEventListener('focus', reloadBench)
      document.removeEventListener('visibilitychange', onVis)
      window.clearInterval(id)
    }
  }, [])

  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const ragBackend = (ai?.rag_backend || '').toLowerCase()
  const qdrantOk = ai?.qdrant_connected === true && ragBackend === 'qdrant'
  const backendUp = backend?.status?.toLowerCase() === 'up'
  const piiOk = bench?.report.piiLeakCount === 0

  const kindCounts = useMemo(() => countByKind(audit), [audit])
  const channels = useMemo(() => channelShare(audit), [audit])
  const incentiveCount = kindCounts.incentive ?? 0
  const sessionActions = audit.length

  const donutData = channels.rows.map(r => ({
    name: channelLabel(r.channel as (typeof CHANNELS)[number]),
    value: r.pct,
  }))

  const latencyLine = useMemo(() => {
    if (!bench) {
      return [42, 55, 48, 62, 51, 58, 47].map((v, i) => ({
        name: `J-${6 - i}`,
        latence: v,
        cible: 200,
      }))
    }
    const r = bench.report
    return [
      { name: 'Min', latence: Math.round(r.minLatencyMs), cible: 200 },
      { name: 'Avg', latence: Math.round(r.avgLatencyMs), cible: 200 },
      { name: 'P95', latence: Math.round(r.p95LatencyMs), cible: 200 },
      { name: 'P99', latence: Math.round(r.p99LatencyMs), cible: 200 },
      { name: 'Max', latence: Math.round(r.maxLatencyMs), cible: 200 },
    ]
  }, [bench])

  const topModules = [
    { label: 'Incitations', count: incentiveCount, to: '/incentives' },
    { label: 'Chat AI', count: kindCounts.chat ?? 0, to: '/chat' },
    { label: 'Guardrails', count: kindCounts.guardrail ?? 0, to: '/settings' },
    { label: 'RAG', count: kindCounts.rag ?? 0, to: '/rag' },
    { label: 'Benchmark', count: kindCounts.benchmark ?? 0, to: '/benchmark' },
  ]
  const topMax = Math.max(...topModules.map(m => m.count), 1)
  /** Alertes actionnables non-critiques (API offline / PII leak) — service AI migré vers notifications push. */
  const alerts: Array<{ tone: 'amber' | 'blue'; title: string; detail: string }> = []
  if (!ggufOk && ai != null && !ai.stub_mode) {
    alerts.push({
      tone: 'amber',
      title: 'Warm-up GGUF en cours',
      detail:
        'Modèle non chargé — première inférence CPU longue. Réessayez après le chargement (voir bandeau warm-up).',
    })
  } else if (!ggufOk && ai != null && ai.stub_mode) {
    alerts.push({
      tone: 'blue',
      title: 'Mode stub actif',
      detail: 'Réponses simulées — idéal pour la démo sans GGUF chargé.',
    })
  }
  if (bench != null && !piiOk) {
    alerts.push({
      tone: 'amber',
      title: 'Fuite PII détectée',
      detail: `Dernier benchmark : ${bench.report.piiLeakCount} fuite(s). Vérifiez les guardrails.`,
    })
  }
  if (!qdrantOk && ggufOk) {
    alerts.push({
      tone: 'blue',
      title: 'RAG lexique local',
      detail: `Mode ${ai?.rag_backend || 'lexicon-local'} — pas de Qdrant. Pour le vectoriel : DEMO-REAL.cmd.`,
    })
  }


  const compliance = [
    {
      id: 'api',
      label: 'API',
      detail: backendUp ? 'Opérationnelle' : 'Hors ligne',
      state: backendUp ? 'is-ok' : 'is-warn',
    },
    {
      id: 'slm',
      label: 'SLM',
      detail: ggufOk ? 'GGUF chargé' : ai?.stub_mode ? 'Stub' : 'Hors ligne',
      state: ggufOk ? 'is-ok' : ai?.stub_mode ? 'is-warn' : 'is-warn',
    },
    {
      id: 'rag',
      label: 'RAG',
      detail: qdrantOk
        ? 'Qdrant (vectoriel)'
        : ai
          ? `Lexique local (${ai.rag_backend || 'lexicon-local'})`
          : 'Hors ligne',
      state: qdrantOk ? 'is-ok' : ai ? 'is-muted' : 'is-warn',
    },
    {
      id: 'pii',
      label: 'Zero-PII',
      detail: bench == null ? 'Politique active' : piiOk ? 'Aucune fuite' : 'Fuite détectée',
      state: bench != null && !piiOk ? 'is-warn' : 'is-ok',
    },
    {
      id: 'ctx',
      label: 'Contexte',
      detail: events.length > 0 ? `${events.length} événement(s)` : 'Aucun actif',
      state: events.length > 0 ? 'is-ok' : 'is-muted',
    },
  ] as const

  const funnel = [
    { label: 'Incitations', value: incentiveCount, to: '/incentives' },
    { label: 'Chat', value: kindCounts.chat ?? 0, to: '/chat' },
    { label: 'RAG', value: kindCounts.rag ?? 0, to: '/rag' },
    { label: 'Benchmark', value: kindCounts.benchmark ?? 0, to: '/benchmark' },
  ]

  const activityTone = (kind: AuditEntry['kind']): 'green' | 'violet' | 'amber' | 'blue' => {
    switch (kind) {
      case 'guardrail':
        return 'amber'
      case 'benchmark':
        return 'violet'
      case 'system':
        return 'blue'
      default:
        return 'green'
    }
  }

  const showSkeleton = aiLoading && updatedAt == null

  return (
    <div className="page page-enter dash-home dash-home--console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Opérations</p>
          <h1>Tableau de bord</h1>
          <p className="page-subtitle">
            Vue session, latence et conformité Zero-PII — explorez aussi le{' '}
            <Link to="/mechanism">mécanisme SI</Link>, les{' '}
            <Link to="/outcomes">outcomes</Link> et le{' '}
            <Link to="/privacy">Privacy-by-Design</Link>.
          </p>
        </div>
        <div className="dash-home-tools">
          <span className="dash-updated">
            {updatedAt ? `Mis à jour ${relativeTime(updatedAt.toISOString())}` : '—'}
          </span>
          <button
            type="button"
            className="btn btn-primary dash-refresh"
            onClick={() => void refresh()}
            disabled={aiLoading}
          >
            {aiLoading ? (
              <>
                <span className="spinner" aria-hidden />
                …
              </>
            ) : (
              'Actualiser'
            )}
          </button>
        </div>
      </header>

      <section className="pfe-story-strip" aria-label="Parcours PFE">
        <Link className="pfe-story-card" to="/mechanism">
          <strong>Mécanisme SI(t)</strong>
          <span>Règles ethno + propension ML + blend α — la formule du score.</span>
        </Link>
        <Link className="pfe-story-card" to="/privacy">
          <strong>Privacy-by-Design</strong>
          <span>Buckets, placeholders, edge offline, audit_hash — le cœur PbD.</span>
        </Link>
        <Link className="pfe-story-card" to="/outcomes">
          <strong>Outcomes / feedback</strong>
          <span>Labelliser OPENED/REDEEMED et exporter le NDJSON de retrain.</span>
        </Link>
      </section>

      {!showSkeleton && (
        <section className="ops-compliance" aria-label="Conformité services">
          {compliance.map(c => (
            <div key={c.id} className={`ops-compliance-item ${c.state}`}>
              <span className="ops-compliance-dot" aria-hidden />
              <div>
                <strong>{c.label}</strong>
                <em>{c.detail}</em>
              </div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="Indicateurs clés" className="kpi-grid kpi-grid--dash">
        {showSkeleton ? (
          <>
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </>
        ) : (
          <>
            <KpiCard
              label="Actions journal"
              value={String(sessionActions)}
              icon={<IconSpark size={20} />}
              iconTone="violet"
              trend={sessionActions > 0 ? `+${incentiveCount} incitation(s)` : 'Aucune action encore'}
              trendPositive
              hint="Journal audit local (localStorage)"
            />
            <KpiCard
              label="Latence avg"
              value={bench ? `${bench.report.avgLatencyMs.toFixed(0)} ms` : '—'}
              icon={<IconClock size={20} />}
              iconTone="blue"
              ok={bench ? bench.report.avgLatencyMs < 200 : undefined}
              okLabel="Pilier A < 200 ms (Mock / Mode Rapide)"
              warnLabel="Inférence GGUF 7B (CPU 1–6 min)"
              trend={bench ? `P95 ${bench.report.p95LatencyMs.toFixed(0)} ms` : 'Lancer un benchmark'}
              trendPositive={bench ? bench.report.avgLatencyMs < 200 : undefined}
            />
            <KpiCard
              label="Zero-PII"
              value={bench ? String(bench.report.piiLeakCount) : '—'}
              icon={<IconShield size={20} />}
              iconTone="green"
              ok={piiOk}
              okLabel="Aucune fuite"
              warnLabel="Fuite détectée"
              highlight={bench != null && !piiOk}
              trend={bench ? `n=${bench.n}` : 'Pas encore de run'}
              trendPositive={piiOk !== false}
            />
            <KpiCard
              label="Modèle"
              value={ggufOk ? 'GGUF' : ai?.stub_mode ? 'Stub' : '—'}
              icon={<IconZap size={20} />}
              iconTone="amber"
              ok={ggufOk}
              okLabel="Inférence réelle"
              warnLabel="Pas de GGUF"
              trend={
                ai?.warmup_inference_ms != null
                  ? `Warm-up ${ai.warmup_inference_ms} ms`
                  : qdrantOk
                    ? 'Qdrant ON'
                    : 'Lexique local'
              }
              trendPositive={ggufOk}
            />
          </>
        )}
      </section>

      <section className="dash-mid dash-mid--charts" aria-label="Analyse">
        {showSkeleton ? (
          <>
            <PanelSkeleton lines={5} />
            <PanelSkeleton lines={5} />
          </>
        ) : (
          <Suspense
            fallback={
              <>
                <PanelSkeleton lines={5} />
                <PanelSkeleton lines={5} />
              </>
            }
          >
            <LazyCharts
              latencyLine={latencyLine}
              donutData={donutData}
              latencyMeta={bench ? 'Dernier benchmark' : 'Aperçu (démo)'}
              channelMeta={channels.demo ? 'Exemple' : `${channels.total} envois`}
            />
          </Suspense>
        )}
      </section>

      {alerts.length > 0 && (
        <section className="dash-alerts" aria-label="Points d'attention">
          <ul className="pastel-list pastel-list--inline">
            {alerts.map((a, i) => (
              <li key={`${a.title}-${i}`} className={`pastel-item pastel-item--${a.tone}`}>
                <span className="pastel-item-icon" aria-hidden>
                  <IconZap size={14} />
                </span>
                <div>
                  <strong>{a.title}</strong>
                  <p>{a.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!showSkeleton && (
        <section className="dash-panel" aria-label="Parcours session">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Parcours session</h2>
            <span className="dash-panel-meta">Actions locales</span>
          </div>
          <div className="ops-funnel ops-funnel--centered">
            {funnel.map((step, i) => (
              <div key={step.label} className="ops-funnel-step">
                <Link to={step.to} className="ops-funnel-card">
                  <span>{step.label}</span>
                  <strong>{step.value}</strong>
                </Link>
                {i < funnel.length - 1 && (
                  <span className="ops-funnel-arrow" aria-hidden>
                    →
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="dash-bottom" aria-label="Détail">
        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Modules</h2>
            <span className="dash-panel-meta">Session</span>
          </div>
          <ul className="dash-intent-list">
            {topModules.map(m => (
              <li key={m.label}>
                <Link to={m.to} className="dash-intent-row">
                  <div className="dash-intent-meta">
                    <span>{m.label}</span>
                    <strong>{m.count}</strong>
                  </div>
                  <div className="dash-intent-bar">
                    <div
                      className="dash-intent-fill"
                      style={{ width: `${(m.count / topMax) * 100}%` }}
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </article>

        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Événements culturels</h2>
            <Link to="/events" className="dash-panel-link">
              Voir le calendrier
            </Link>
          </div>
          {events.length === 0 ? (
            <div className="empty-state" style={{ padding: '1.25rem 0.5rem' }}>
              <p>Aucun événement actif</p>
              <p className="empty-hint">Ajoutez un contexte culturel pour influencer le ton SI(t).</p>
              <Link to="/events" className="empty-example">
                Ouvrir le calendrier
              </Link>
            </div>
          ) : (
            <ul className="dash-event-mini">
              {events.slice(0, 4).map(ev => (
                <li key={ev.id}>
                  <span className="dash-event-dot" />
                  <div>
                    <strong>{ev.eventName}</strong>
                    <span>
                      {eventLabel(ev.eventType)} · {ev.toneVector}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Activité récente</h2>
            <Link to="/audit" className="dash-panel-link">
              Voir plus
            </Link>
          </div>
          {audit.length === 0 ? (
            <div className="empty-state" style={{ padding: '1.25rem 0.5rem' }}>
              <span className="empty-icon" aria-hidden>
                <IconCalendar size={18} />
              </span>
              <p>Session encore vide</p>
              <p className="empty-hint">
                Générez une incitation ou lancez un benchmark pour alimenter le journal.
              </p>
              <Link to="/incentives" className="empty-example">
                Aller aux Incitations
              </Link>
            </div>
          ) : (
            <ul className="pastel-list">
              {audit.slice(0, 5).map(e => (
                <li key={e.id} className={`pastel-item pastel-item--${activityTone(e.kind)}`}>
                  <span className="pastel-item-icon" aria-hidden>
                    <IconSpark size={14} />
                  </span>
                  <div style={{ flex: 1 }}>
                    <strong>{e.summary}</strong>
                    <time>{relativeTime(e.at)}</time>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    title="Consulter les détails"
                    onClick={() => setDetailEntry(e)}
                    style={{ flexShrink: 0 }}
                  >
                    Détail
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      {/* Modal d'inspection détaillée de l'activité sélectionnée */}
      <Modal
        open={detailEntry != null}
        onClose={() => setDetailEntry(null)}
        title="Détail de l'activité"
        width={620}
        footer={
          <button type="button" className="btn btn-ghost" onClick={() => setDetailEntry(null)}>
            Fermer
          </button>
        }
      >
        {detailEntry && (
          <div className="audit-detail-body">
            <div className="audit-detail-meta">
              <div>
                <strong>Module / Type :</strong> <code>{detailEntry.kind}</code>
              </div>
              <div>
                <strong>Horodatage :</strong> {new Date(detailEntry.at).toLocaleString('fr-FR')}
              </div>
              <div>
                <strong>ID unique :</strong> <code className="data-table-mono">{detailEntry.id}</code>
              </div>
            </div>

            <div className="field" style={{ marginTop: '1rem' }}>
              <label>Résumé de l&apos;action</label>
              <div className="input" style={{ background: 'var(--surface-2)', fontWeight: 500 }}>
                {detailEntry.summary}
              </div>
            </div>

            {detailEntry.detail && (
              <div className="field" style={{ marginTop: '1rem' }}>
                <label>Payload Zero-PII &amp; Métadonnées</label>
                <pre
                  className="data-table-mono"
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '0.8rem',
                    fontSize: '0.8rem',
                    maxHeight: '260px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {JSON.stringify(detailEntry.detail, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
