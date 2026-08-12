/**
 * Page Outcomes — feedback labels + tone-stats + export NDJSON.
 * Route : /outcomes
 */
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  downloadOutcomesExport,
  fetchToneStats,
  generateIncentive,
  labelOutcome,
} from '@/api/client'
import KpiCard from '@/components/KpiCard'
import { IconDownload, IconLogs, IconSpark, IconCheck } from '@/components/icons'
import { useToast } from '@/components/Toast'
import { appendAudit } from '@/utils/auditLog'
import type { IncentiveResponse, OutcomeLabel, ToneStatsRow } from '@/types/api'

const LABELS: { id: OutcomeLabel; title: string; hint: string }[] = [
  { id: 'OPENED', title: 'Ouvert', hint: 'SMS / push consulté' },
  { id: 'REDEEMED', title: 'Converti', hint: 'Points utilisés / offre prise' },
  { id: 'IGNORED', title: 'Ignoré', hint: 'Pas d’engagement' },
  { id: 'OPTED_OUT', title: 'Opt-out', hint: 'Désinscription canal' },
]

const DEMO_UUID = '550e8400-e29b-41d4-a716-446655440070'

export default function OutcomesPage() {
  const [stats, setStats] = useState<ToneStatsRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastIncentive, setLastIncentive] = useState<IncentiveResponse | null>(null)
  const [userUuid, setUserUuid] = useState(DEMO_UUID)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setStats(await fetchToneStats())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'tone-stats inaccessible')
      setStats([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const impressions = stats.reduce((s, r) => s + (r.impressions || 0), 0)
  const labeled = stats.reduce((s, r) => s + (r.labeled || 0), 0)
  const positive = stats.reduce((s, r) => s + (r.positive || 0), 0)
  const rate = labeled > 0 ? positive / labeled : null

  async function createImpression() {
    setBusy(true)
    try {
      const res = await generateIncentive({
        userUuid,
        sourceSector: 'RETAIL',
        targetSector: 'RETAIL',
        availablePoints: 420,
        languageCode: 'fr',
        region: 'CM',
        channels: ['SMS'],
        fastMode: true,
        skipRag: true,
      })
      setLastIncentive(res)
      appendAudit('incentive', `Impression outcome #${res.outcomeId ?? '—'}`, {
        outcomeId: res.outcomeId,
        score: res.incentiveScore,
        tone: res.detectedTone,
      })
      toast(
        res.outcomeId
          ? `Impression #${res.outcomeId} enregistrée`
          : 'Incitation OK — outcomeId absent (persistance?)',
        res.outcomeId ? 'success' : 'error',
      )
      await refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Échec génération', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function applyLabel(label: OutcomeLabel) {
    setBusy(true)
    try {
      const res = await labelOutcome({
        userUuid,
        outcomeId: lastIncentive?.outcomeId ?? null,
        label,
      })
      appendAudit('outcome', `Label ${label} → #${res.id}`, {
        auditHash: res.auditHash,
        label,
      })
      toast(`Label ${label} · audit ${res.auditHash.slice(0, 10)}…`, 'success')
      await refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Échec label', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function exportNdjson() {
    try {
      const blob = await downloadOutcomesExport()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'outcomes.jsonl'
      a.click()
      URL.revokeObjectURL(url)
      toast('Export NDJSON téléchargé', 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export échoué', 'error')
    }
  }

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Feedback · Retrain offline</p>
          <h1>Outcomes</h1>
          <p className="page-subtitle">
            Chaque incitation laisse une impression Zero-PII (<code>audit_hash</code>). Les labels
            OPENED / REDEEMED / IGNORED / OPTED_OUT alimentent le retrain propension — jamais de
            PII en clair.
          </p>
        </div>
      </header>

      {error && (
        <div className="status-banner status-banner--warn" role="alert">
          {error}
        </div>
      )}

      <section className="kpi-grid kpi-grid--dash" aria-label="Stats outcomes">
        <KpiCard
          label="Impressions"
          value={loading ? '…' : String(impressions)}
          icon={<IconSpark size={18} />}
          iconTone="violet"
        />
        <KpiCard
          label="Labellisées"
          value={loading ? '…' : String(labeled)}
          icon={<IconLogs size={18} />}
          iconTone="blue"
        />
        <KpiCard
          label="Positives"
          value={loading ? '…' : String(positive)}
          icon={<IconCheck size={18} />}
          iconTone="green"
          trend="OPENED + REDEEMED"
          trendPositive
        />
        <KpiCard
          label="Taux positif"
          value={rate == null ? '—' : `${(rate * 100).toFixed(0)} %`}
          icon={<IconDownload size={18} />}
          iconTone="amber"
          ok={rate == null ? undefined : rate >= 0.2}
        />
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <h2 className="panel-title">Labelliser une impression</h2>
        <div className="form-grid" style={{ marginBottom: 12 }}>
          <label>
            userUuid (Zero-PII)
            <input
              value={userUuid}
              onChange={e => setUserUuid(e.target.value)}
              className="input"
              spellCheck={false}
            />
          </label>
        </div>
        <div className="btn-row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={createImpression}>
            {busy ? '…' : '1. Créer impression (fast)'}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={exportNdjson}>
            Export NDJSON
          </button>
          <Link className="btn" to="/mechanism">
            Voir formule SI
          </Link>
        </div>
        {lastIncentive && (
          <div className="ops-compliance" style={{ marginBottom: 12 }}>
            <div className="ops-compliance-item is-ok">
              <span className="ops-compliance-dot" aria-hidden />
              <div>
                <strong>
                  outcome #{lastIncentive.outcomeId ?? '—'} · SI{' '}
                  {lastIncentive.incentiveScore.toFixed(3)}
                </strong>
                <em>
                  rule {lastIncentive.ruleScore?.toFixed(3) ?? '—'} · ml{' '}
                  {lastIncentive.mlScore?.toFixed(3) ?? '—'} · {lastIncentive.propensityModel} ·{' '}
                  {lastIncentive.detectedTone}
                  {lastIncentive.activeEventType ? ` · ${lastIncentive.activeEventType}` : ''}
                </em>
                <p className="data-table-code" style={{ marginTop: 6 }}>
                  {lastIncentive.messageTemplate}
                </p>
              </div>
            </div>
          </div>
        )}
        <div className="btn-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {LABELS.map(l => (
            <button
              key={l.id}
              type="button"
              className="btn"
              disabled={busy}
              title={l.hint}
              onClick={() => applyLabel(l.id)}
            >
              {l.title}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Sans <code>outcomeId</code>, le backend crée une ligne labellisée minimale (features
          vides) — préférer créer une impression d&apos;abord.
        </p>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2 className="panel-title">Tone stats (agrégats)</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ton</th>
                <th>Événement</th>
                <th>Impr.</th>
                <th>Labeled</th>
                <th>Positif</th>
                <th>Taux</th>
              </tr>
            </thead>
            <tbody>
              {stats.length === 0 && (
                <tr>
                  <td colSpan={6}>{loading ? 'Chargement…' : 'Aucune donnée — générez une incitation.'}</td>
                </tr>
              )}
              {stats.map((r, i) => (
                <tr key={`${r.detected_tone}-${r.active_event_type}-${i}`}>
                  <td className="data-table-primary">{r.detected_tone ?? '—'}</td>
                  <td>{r.active_event_type ?? '—'}</td>
                  <td className="data-table-mono">{r.impressions}</td>
                  <td className="data-table-mono">{r.labeled}</td>
                  <td className="data-table-mono">{r.positive}</td>
                  <td className="data-table-mono">
                    {r.positive_rate == null ? '—' : `${(r.positive_rate * 100).toFixed(0)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
