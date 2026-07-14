import { useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { runBenchmark } from '@/api/client'
import type { BenchmarkReport } from '@/types/api'

const LATENCY_TARGET_MS = 200

export default function BenchmarkPage() {
  const [n,           setN]           = useState(100)
  const [concurrency, setConcurrency] = useState(10)
  const [report,      setReport]      = useState<BenchmarkReport | null>(null)
  const [loading,     setLoading]     = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  async function handleRun() {
    setLoading(true)
    setError(null)
    setReport(null)
    try {
      const data = await runBenchmark(n, concurrency)
      setReport(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  const latencyData = report
    ? [
        { name: 'Avg', value: report.avgLatencyMs },
        { name: 'P95', value: report.p95LatencyMs },
        { name: 'P99', value: report.p99LatencyMs },
        { name: 'Max', value: report.maxLatencyMs },
        { name: 'Min', value: report.minLatencyMs },
      ]
    : []

  const piiOk = report?.piiLeakCount === 0

  return (
    <div className="page benchmark-page page-enter">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <h1>Benchmark</h1>
        <p className="page-subtitle">
          Latence · Débit · RAM · Audit Zero-PII — Pilier A &lt;200 ms
        </p>
      </div>

      <section className="panel">
        <h2>Configuration</h2>
        <div className="field-row gap-md align-end">
          <div className="field flex-1">
            <label htmlFor="bench-n">
              Nombre de requêtes&nbsp;
              <span className="field-value">{n.toLocaleString()}</span>
            </label>
            <input
              id="bench-n"
              type="range"
              min={10}
              max={10000}
              step={10}
              value={n}
              onChange={e => setN(+e.target.value)}
              className="range-input"
              disabled={loading}
            />
            <div className="range-labels"><span>10</span><span>10 000</span></div>
          </div>

          <div className="field flex-1">
            <label htmlFor="bench-c">
              Concurrence&nbsp;
              <span className="field-value">{concurrency}</span>
            </label>
            <input
              id="bench-c"
              type="range"
              min={1}
              max={100}
              step={1}
              value={concurrency}
              onChange={e => setConcurrency(+e.target.value)}
              className="range-input"
              disabled={loading}
            />
            <div className="range-labels"><span>1</span><span>100</span></div>
          </div>

          <button
            className="btn btn-primary bench-run-btn"
            onClick={handleRun}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner" aria-hidden />
                En cours…
              </>
            ) : (
              'Lancer'
            )}
          </button>
        </div>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Erreur</strong> — {error}
        </div>
      )}

      {loading && (
        <div className="loading-state" role="status">
          <span className="spinner spinner--lg" aria-hidden />
          <p>
            Benchmark en cours — {n.toLocaleString()} requêtes · concurrence {concurrency}
          </p>
          <p className="field-hint">Cela peut prendre plusieurs secondes selon la charge.</p>
        </div>
      )}

      {report && (
        <div className="result-reveal">
          <div className="kpi-grid">
            <KpiCard label="Latence avg" value={`${report.avgLatencyMs.toFixed(1)} ms`} ok={report.avgLatencyMs < LATENCY_TARGET_MS} okLabel="Pilier A" warnLabel="> 200 ms" />
            <KpiCard label="P95" value={`${report.p95LatencyMs.toFixed(1)} ms`} ok={report.p95LatencyMs < LATENCY_TARGET_MS} okLabel="< cible" warnLabel="> cible" />
            <KpiCard label="P99" value={`${report.p99LatencyMs.toFixed(1)} ms`} ok={report.p99LatencyMs < LATENCY_TARGET_MS} okLabel="< cible" warnLabel="> cible" />
            <KpiCard label="Débit" value={`${report.throughputRps.toFixed(1)} req/s`} />
            <KpiCard label="Fuites PII" value={String(report.piiLeakCount)} ok={piiOk} okLabel="Pilier B" warnLabel="VIOLATION" highlight={!piiOk} />
            <KpiCard label="Guardrails" value={String(report.guardrailTriggers)} />
            <KpiCard label="Fallbacks SLM" value={String(report.slmFallbackCount)} />
            <KpiCard label="Heap Used" value={`${report.heapUsedMb} / ${report.heapMaxMb} Mo`} ok={report.heapUsedMb < report.heapMaxMb * 0.8} okLabel="< 80 %" warnLabel="> 80 %" />
          </div>

          <section className="panel">
            <h2>Profil de latences</h2>
            <p className="panel-subtitle">Ligne rouge = cible 200 ms (Pilier A)</p>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={latencyData} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fill: 'var(--text-muted)' }} tickFormatter={v => `${v}ms`} />
                <Tooltip
                  formatter={(v: number) => [`${v.toFixed(1)} ms`]}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px' }}
                />
                <ReferenceLine
                  y={LATENCY_TARGET_MS}
                  stroke="var(--danger)"
                  strokeDasharray="6 3"
                  label={{ value: '200 ms', fill: 'var(--danger)', fontSize: 12 }}
                />
                <Bar dataKey="value" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </section>

          <section className="panel">
            <h2>Résumé</h2>
            <ul className="summary-list">
              <li>
                <strong>{report.totalRequests.toLocaleString()}</strong> requêtes avec
                concurrence <strong>{concurrency}</strong>
              </li>
              <li>
                Latence moyenne : <strong>{report.avgLatencyMs.toFixed(1)} ms</strong>
                {report.avgLatencyMs < 200
                  ? ' — conforme au Pilier A'
                  : ' — au-dessus de la cible 200 ms'}
              </li>
              <li>
                Fuites PII : <strong>{report.piiLeakCount}</strong>
                {piiOk ? ' — Pilier B respecté' : ' — violation Zero-PII'}
              </li>
              <li>
                Heap : <strong>{report.heapUsedMb} Mo</strong> / <strong>{report.heapMaxMb} Mo</strong>
              </li>
            </ul>
          </section>
        </div>
      )}

      {!report && !loading && !error && (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden>▦</span>
          <p>Configurez les paramètres et lancez le benchmark</p>
        </div>
      )}
    </div>
  )
}

interface KpiCardProps {
  label: string
  value: string
  ok?: boolean
  okLabel?: string
  warnLabel?: string
  highlight?: boolean
}

function KpiCard({ label, value, ok, okLabel, warnLabel, highlight }: KpiCardProps) {
  return (
    <div className={`kpi-card${highlight === true ? ' kpi-card--danger' : ''}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {ok !== undefined && (
        <div className={`kpi-status ${ok ? 'kpi-status--ok' : 'kpi-status--warn'}`}>
          {ok ? okLabel : warnLabel}
        </div>
      )}
    </div>
  )
}
