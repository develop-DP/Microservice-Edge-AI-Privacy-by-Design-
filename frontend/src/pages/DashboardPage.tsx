import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ServiceHealthPanel from '@/components/ServiceHealthPanel'
import { fetchAiHealth, fetchBackendHealth, listCulturalEvents } from '@/api/client'
import { getLastBenchmarkKey } from '@/auth/auth'
import KpiCard from '@/components/KpiCard'
import { KpiSkeleton, PanelSkeleton } from '@/components/Skeleton'
import {
  IconCalendar,
  IconClock,
  IconShield,
  IconSpark,
  IconZap,
} from '@/components/icons'
import { listAuditEntries, type AuditEntry } from '@/utils/auditLog'
import type {
  AiHealthResponse,
  BackendHealthResponse,
  BenchmarkReport,
  CulturalContextResponse,
} from '@/types/api'
import { CHANNELS, channelLabel, eventLabel } from '@/constants/options'

// Recharts lazy — ne bloque pas le rendu initial du dashboard
const LazyCharts = lazy(() => import('@/components/DashboardCharts'))

type StoredBenchmark = {
  n: number
  concurrency: number
  report: BenchmarkReport
  at: string
}

const DONUT_COLORS = ['#3b4a8f', '#7c6ce8', '#0d7377', '#94a3b8']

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
    // Répartition illustrative Zero-PII (maquette) tant qu'aucune incitation n'a été lancée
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
  const [events, setEvents] = useState<CulturalContextResponse[]>([])
  const [bench, setBench] = useState<StoredBenchmark | null>(null)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  // loading ne bloque plus le rendu — chaque source se met à jour indépendamment
  const [aiLoading, setAiLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const refresh = useCallback(async () => {
    // 1. Données locales immédiates — pas de réseau, pas d'attente
    const localAudit = listAuditEntries()
    setAudit(localAudit)
    try {
      const raw = sessionStorage.getItem(getLastBenchmarkKey())
      setBench(raw ? (JSON.parse(raw) as StoredBenchmark) : null)
    } catch { setBench(null) }

    // 2. AI health — prioritaire et rapide (stub répond en <50ms)
    setAiLoading(true)
    fetchAiHealth()
      .then(v => setAi(v))
      .catch(() => setAi(null))
      .finally(() => setAiLoading(false))

    // 3. Backend + events en parallèle — sans bloquer le rendu
    //    Si le backend est lent, les autres sections sont déjà visibles
    Promise.allSettled([
      fetchBackendHealth(),
      listCulturalEvents({ activeOnly: true, region: 'CM' }),
    ]).then(([beR, evR]) => {
      setBackend(beR.status === 'fulfilled' ? beR.value : null)
      setEvents(evR.status === 'fulfilled' ? evR.value : [])
      setUpdatedAt(new Date())
    })
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const ggufOk = ai != null && !ai.stub_mode && ai.model_loaded
  const qdrantOk = ai?.qdrant_connected === true
  const backendUp = backend?.status?.toLowerCase() === 'up'
  const piiOk = bench?.report.piiLeakCount === 0

  const kindCounts = useMemo(() => countByKind(audit), [audit])
  const channels = useMemo(() => channelShare(audit), [audit])
  const incentiveCount = kindCounts.incentive ?? 0
  const chatCount = kindCounts.chat ?? 0
  const guardCount = kindCounts.guardrail ?? 0
  const ragCount = kindCounts.rag ?? 0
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
    { label: 'Chat AI', count: chatCount, to: '/chat' },
    { label: 'Guardrails', count: guardCount, to: '/settings' },
    { label: 'RAG', count: ragCount, to: '/rag' },
    { label: 'Benchmark', count: kindCounts.benchmark ?? 0, to: '/benchmark' },
  ]
  const topMax = Math.max(...topModules.map(m => m.count), 1)

  const alerts: Array<{ tone: 'blue' | 'green' | 'amber'; title: string; detail: string; when: string }> = []
  if (!backendUp) {
    alerts.push({
      tone: 'amber',
      title: 'Backend Spring indisponible',
      detail: 'Vérifiez le service :8080 (actuator/health).',
      when: 'maintenant',
    })
  } else {
    alerts.push({
      tone: 'green',
      title: 'Backend Spring opérationnel',
      detail: 'API incitation, scoring et guardrails disponibles.',
      when: 'live',
    })
  }
  if (ggufOk) {
    alerts.push({
      tone: 'green',
      title: `Modèle GGUF chargé (${ai?.n_threads ?? '?'} threads)`,
      detail: 'Inférence réelle active sur le service AI.',
      when: 'live',
    })
  } else {
    alerts.push({
      tone: 'amber',
      title: 'Mode stub — GGUF non chargé',
      detail: 'Les réponses sont simulées (stub_mode).',
      when: 'live',
    })
  }
  alerts.push(
    qdrantOk
      ? {
          tone: 'blue',
          title: 'RAG Qdrant connecté',
          detail: 'Recherche vectorielle disponible pour le lexique culturel.',
          when: 'live',
        }
      : {
          tone: 'blue',
          title: 'RAG lexique local (Qdrant off)',
          detail: 'Le contexte culturel est servi depuis le lexique embarqué.',
          when: 'live',
        },
  )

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

  const showSkeleton = loading && updatedAt == null

  return (
    <div className="page page-enter dash-home dash-home--console">
      <header className="dash-home-head">
        <div>
          <h1>Tableau de bord</h1>
          <p className="page-subtitle">
            Vue d&apos;ensemble de la plateforme LoyaltySwitch Edge-AI — fidélisation Zero-PII.
          </p>
        </div>
        <div className="dash-home-tools">
          <span className="dash-updated">
            {updatedAt
              ? `Mis à jour ${relativeTime(updatedAt.toISOString())}`
              : '—'}
          </span>
          <button
            type="button"
            className="btn btn-primary dash-refresh"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? (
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
              label="Actions session"
              value={String(sessionActions)}
              icon={<IconSpark size={20} />}
              iconTone="violet"
              trend={sessionActions > 0 ? `+${incentiveCount} incitation(s)` : 'Aucune action encore'}
              trendPositive
              hint="Journal audit local"
            />
            <KpiCard
              label="Latence avg"
              value={bench ? `${bench.report.avgLatencyMs.toFixed(0)} ms` : '—'}
              icon={<IconClock size={20} />}
              iconTone="blue"
              ok={bench ? bench.report.avgLatencyMs < 200 : undefined}
              okLabel="Pilier A < 200 ms"
              warnLabel="Au-dessus (CPU)"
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

      <section className="dash-mid" aria-label="Analyse et services">
        {showSkeleton ? (
          <>
            <PanelSkeleton lines={5} />
            <PanelSkeleton lines={5} />
            <PanelSkeleton lines={5} />
          </>
        ) : (
          <>
            <article className="dash-panel">
              <div className="dash-panel-head">
                <h2 className="dash-panel-title">Évolution latence</h2>
                <span className="dash-panel-meta">
                  {bench ? 'Dernier benchmark' : 'Aperçu (démo)'}
                </span>
              </div>
              <ResponsiveContainer width="100%" height={190}>
                <LineChart data={latencyLine} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v: number) => [`${v} ms`]}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      fontSize: '0.82rem',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="latence"
                    stroke="#f97362"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#f97362', strokeWidth: 0 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cible"
                    stroke="#7c6ce8"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
              <Link to="/benchmark" className="dash-panel-link">
                Ouvrir le benchmark →
              </Link>
            </article>

            <article className="dash-panel">
              <div className="dash-panel-head">
                <h2 className="dash-panel-title">Répartition par canal</h2>
                <span className="dash-panel-meta">
                  {channels.demo ? 'Exemple' : `${channels.total} envois`}
                </span>
              </div>
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={46}
                    outerRadius={72}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {donutData.map((entry, i) => (
                      <Cell key={entry.name} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: number) => [`${v} %`]}
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      fontSize: '0.82rem',
                    }}
                  />
                  <Legend
                    verticalAlign="middle"
                    align="right"
                    layout="vertical"
                    iconType="circle"
                    iconSize={9}
                    formatter={(value: string) => (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </article>

            <article className="dash-panel">
              <ServiceHealthPanel detailed />
            </article>
          </>
        )}
      </section>

      <section className="dash-bottom" aria-label="Détail">
        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Alertes &amp; suivi</h2>
            <Link to="/settings" className="dash-panel-link">
              Paramètres
            </Link>
          </div>
          <ul className="pastel-list">
            {alerts.map((a, i) => (
              <li key={`${a.title}-${i}`} className={`pastel-item pastel-item--${a.tone}`}>
                <span className="pastel-item-icon" aria-hidden>
                  <IconZap size={14} />
                </span>
                <div>
                  <strong>{a.title}</strong>
                  <p>{a.detail}</p>
                  <time>{a.when}</time>
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Top modules</h2>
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
          <div className="dash-panel-head" style={{ marginTop: '0.5rem' }}>
            <h2 className="dash-panel-title">Événements culturels</h2>
            <Link to="/events" className="dash-panel-link">
              Gérer
            </Link>
          </div>
          {events.length === 0 ? (
            <p className="dash-empty">Aucun événement actif (région CM).</p>
          ) : (
            <ul className="dash-event-mini">
              {events.slice(0, 3).map(ev => (
                <li key={ev.id}>
                  <span className="dash-event-dot" />
                  <div>
                    <strong>{ev.eventName}</strong>
                    <span>
                      {eventLabel(ev.eventType)} · {ev.toneVector}
                    </span>
                  </div>
                  <em className="dash-event-active">Actif</em>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="dash-panel">
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Activités récentes</h2>
            <Link to="/audit" className="dash-panel-link">
              Voir plus
            </Link>
          </div>
          {audit.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden>
                <IconCalendar size={22} />
              </span>
              <p>Aucune activité encore</p>
              <p className="empty-hint">
                Générez une incitation ou lancez un benchmark pour alimenter ce fil.
              </p>
            </div>
          ) : (
            <ul className="pastel-list">
              {audit.slice(0, 5).map(e => (
                <li key={e.id} className={`pastel-item pastel-item--${activityTone(e.kind)}`}>
                  <span className="pastel-item-icon" aria-hidden>
                    <IconSpark size={14} />
                  </span>
                  <div>
                    <strong>{e.summary}</strong>
                    <time>{relativeTime(e.at)}</time>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <footer className="dash-console-foot">
        <span>© {new Date().getFullYear()} LoyaltySwitch Edge-AI — Zero-PII</span>
        <span>Console opérateur</span>
      </footer>
    </div>
  )
}
