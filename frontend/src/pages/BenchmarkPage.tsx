import { useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { runBenchmark } from '@/api/client'
import { getLastBenchmarkKey } from '@/auth/auth'
import { appendAudit } from '@/utils/auditLog'
import KpiCard from '@/components/KpiCard'
import { useToast } from '@/components/Toast'
import {
  IconChart,
  IconClock,
  IconServer,
  IconShield,
  IconSliders,
  IconZap,
} from '@/components/icons'
import type { BenchmarkReport } from '@/types/api'

const LATENCY_TARGET_MS = 200

interface LastRunMeta {
  n: number
  concurrency: number
  report: BenchmarkReport
}

function loadLastRun(): LastRunMeta | null {
  try {
    const raw = sessionStorage.getItem(getLastBenchmarkKey())
    if (!raw) return null
    const parsed = JSON.parse(raw) as LastRunMeta & { at?: string }
    if (!parsed?.report) return null
    return { n: parsed.n, concurrency: parsed.concurrency, report: parsed.report }
  } catch {
    return null
  }
}

export default function BenchmarkPage() {
  const [n,           setN]           = useState(100)
  const [concurrency, setConcurrency] = useState(10)
  const [lastRun,     setLastRun]     = useState<LastRunMeta | null>(() => loadLastRun())
  const [loading,     setLoading]     = useState(false)
  const [error,       setError]       = useState<string | null>(null)
  const toast = useToast()

  async function handleRun() {
    setLoading(true)
    setError(null)
    try {
      const data = await runBenchmark(n, concurrency)
      const meta = { n, concurrency, report: data }
      setLastRun(meta)
      sessionStorage.setItem(
        getLastBenchmarkKey(),
        JSON.stringify({ ...meta, at: new Date().toISOString() }),
      )
      appendAudit('benchmark', `Benchmark n=${n} · PII=${data.piiLeakCount}`, {
        n,
        concurrency,
        avgLatencyMs: data.avgLatencyMs,
        piiLeakCount: data.piiLeakCount,
      })
      toast(
        `Benchmark terminé — avg ${data.avgLatencyMs.toFixed(0)} ms · PII ${data.piiLeakCount}`,
        data.piiLeakCount === 0 ? 'success' : 'error',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  const report = lastRun?.report ?? null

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
    <div className="page benchmark-page page-enter page-console">
      <div className="page-hero page-hero--compact">
        <p className="page-eyebrow">Preuve &amp; système</p>
        <h1>Benchmark</h1>
        <p className="page-subtitle">
          Latence · débit · RAM · audit Zero-PII — cible Pilier A &lt; 200 ms (GGUF CPU peut dépasser).
        </p>
      </div>

      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Configuration</h2>
          <span className="dash-panel-meta">n={n} · c={concurrency}</span>
        </div>
        <div className="bench-config-grid">
          <div className="field">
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

          <div className="field">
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
          <strong>Benchmark indisponible</strong>
          <span className="alert-hint">
            {error.toLowerCase().includes('502') ||
            error.toLowerCase().includes('fetch') ||
            error.toLowerCase().includes('network')
              ? 'L’API backend ne répond pas. Réessayez une fois le service disponible.'
              : error}
          </span>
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

      {lastRun && report && !loading && (
        <p className="last-run-banner" role="status">
          Dernier run — {lastRun.n.toLocaleString()} requêtes · concurrence {lastRun.concurrency}
        </p>
      )}

      {!report && !loading && (
        <div className="result-reveal">
          <div className="kpi-grid kpi-grid--bench">
            <KpiCard label="Latence avg" value="— ms" icon={<IconClock size={18} />} iconTone="blue" />
            <KpiCard label="P95" value="— ms" icon={<IconChart size={18} />} iconTone="violet" />
            <KpiCard label="P99" value="— ms" icon={<IconChart size={18} />} iconTone="violet" />
            <KpiCard label="Débit" value="— req/s" icon={<IconZap size={18} />} iconTone="amber" />
            <KpiCard label="Fuites PII" value="—" icon={<IconShield size={18} />} iconTone="green" />
            <KpiCard label="Guardrails" value="—" icon={<IconShield size={18} />} iconTone="green" />
            <KpiCard label="Fallbacks SLM" value="—" icon={<IconSliders size={18} />} iconTone="blue" />
            <KpiCard label="Heap Used" value="— Mo" icon={<IconServer size={18} />} iconTone="amber" />
          </div>

          <section className="panel dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Profil de latences</h2>
              <span className="dash-panel-meta">Cible 200 ms</span>
            </div>
            <p className="panel-subtitle">Ligne rouge = cible 200 ms (Pilier A)</p>
            <div className="empty-state" style={{ padding: '3rem 1rem' }}>
              <p style={{ fontWeight: 600, fontSize: '1rem' }}>Aucun benchmark lancé</p>
              <p className="empty-hint">Cliquez sur « Lancer » pour mesurer la latence, le débit et la conformité Zero-PII.</p>
            </div>
          </section>
        </div>
      )}

      {report && !loading && (
        <div className="result-reveal">
          <div className="kpi-grid kpi-grid--bench">
            <KpiCard label="Latence avg" value={`${report.avgLatencyMs.toFixed(1)} ms`} ok={report.avgLatencyMs < LATENCY_TARGET_MS} okLabel="Pilier A" warnLabel="> 200 ms" icon={<IconClock size={18} />} iconTone="blue" />
            <KpiCard label="P95" value={`${report.p95LatencyMs.toFixed(1)} ms`} ok={report.p95LatencyMs < LATENCY_TARGET_MS} okLabel="< cible" warnLabel="> cible" icon={<IconChart size={18} />} iconTone="violet" />
            <KpiCard label="P99" value={`${report.p99LatencyMs.toFixed(1)} ms`} ok={report.p99LatencyMs < LATENCY_TARGET_MS} okLabel="< cible" warnLabel="> cible" icon={<IconChart size={18} />} iconTone="violet" />
            <KpiCard label="Débit" value={`${report.throughputRps.toFixed(1)} req/s`} icon={<IconZap size={18} />} iconTone="amber" />
            <KpiCard label="Fuites PII" value={String(report.piiLeakCount)} ok={piiOk} okLabel="Pilier B" warnLabel="VIOLATION" highlight={!piiOk} icon={<IconShield size={18} />} iconTone={piiOk ? 'green' : 'red'} />
            <KpiCard label="Guardrails" value={String(report.guardrailTriggers)} icon={<IconShield size={18} />} iconTone="green" />
            <KpiCard label="Fallbacks SLM" value={String(report.slmFallbackCount)} icon={<IconSliders size={18} />} iconTone="blue" />
            <KpiCard label="Heap Used" value={`${report.heapUsedMb} / ${report.heapMaxMb} Mo`} ok={report.heapUsedMb < report.heapMaxMb * 0.8} okLabel="< 80 %" warnLabel="> 80 %" icon={<IconServer size={18} />} iconTone="amber" />
          </div>

          <section className="panel dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Profil de latences</h2>
              <span className="dash-panel-meta">Cible 200 ms</span>
            </div>
            <p className="panel-subtitle">Ligne rouge = cible 200 ms (Pilier A)</p>
            <div className="benchmark-chart">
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
            </div>
          </section>

          <section className="panel dash-panel">
            <div className="dash-panel-head">
              <h2 className="dash-panel-title">Résumé</h2>
              <span className={`dash-svc-badge ${piiOk ? 'is-ok' : 'is-warn'}`}>
                {piiOk ? 'Zero-PII OK' : 'Fuite PII'}
              </span>
            </div>
            <ul className="summary-list">
              <li>
                <strong>{report.totalRequests.toLocaleString()}</strong> requêtes avec
                concurrence <strong>{lastRun?.concurrency}</strong>
              </li>
              <li>
                Latence moyenne : <strong>{report.avgLatencyMs.toFixed(1)} ms</strong>
                {report.avgLatencyMs < 200
                  ? ' — conforme au Pilier A (< 200 ms en Mode Rapide / Mock)'
                  : ' — au-dessus de 200 ms (attendu pour inférence GGUF 7B sur CPU)'}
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
        <div className="empty-state empty-state--panel">
          <span className="empty-icon" aria-hidden>
            <IconChart size={18} />
          </span>
          <p>Aucun run pour cette session</p>
          <p className="empty-hint">
            Configurez n et la concurrence, puis lancez. Exemple smoke : n=50 · concurrence=5.
          </p>
        </div>
      )}
    </div>
  )
}
