/**
 * Page Mécanisme SI(t) — storytelling scoring hybride règles ethno + ML.
 * Route : /mechanism
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchScoringConfig,
  probeAiHealth,
  updateBlendAlpha,
} from '@/api/client'
import KpiCard from '@/components/KpiCard'
import { IconChart, IconShield, IconSpark, IconZap } from '@/components/icons'
import { useToast } from '@/components/Toast'
import type { AiHealthResponse, ScoringConfigResponse } from '@/types/api'

const ETHNO_COPY: Record<string, string> = {
  PAYDAY: 'Jour de paie — liquidité haute, ton festif / urgent',
  BACK_TO_SCHOOL: 'Rentrée scolaire — panier fournitures / éducation',
  HARVEST: 'Récolte — valorisation revenus agricoles',
  RAMADAN: 'Ramadan — rythme adapté, pas de pression',
  DIASPORA_RETURN: 'Retour diaspora — retrouvailles familiales',
  MARKET_DAY: 'Jour de marché — activation panier immédiat',
  TONTINE: 'Cycle tontine / njangi — timing cotisation',
  FESTIVAL: 'Fête locale — ton festif',
  FUNERAL: 'Deuil — empathie, zéro pression commerciale',
  DEFAULT: 'Hors événement — baseline neutre',
}

export default function MechanismSiPage() {
  const [cfg, setCfg] = useState<ScoringConfigResponse | null>(null)
  const [ai, setAi] = useState<AiHealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [alphaDraft, setAlphaDraft] = useState(0.3)
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const refresh = useCallback(async () => {
    setError(null)
    try {
      const [c, a] = await Promise.all([fetchScoringConfig(), probeAiHealth()])
      setCfg(c)
      setAi(a)
      if (c.blendAlpha != null) setAlphaDraft(c.blendAlpha)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Config inaccessible')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const calendarRows = useMemo(() => {
    if (!cfg) return []
    return Object.entries(cfg.calendarFactors || {})
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({
        key: k,
        cal: v,
        liq: cfg.liquidityFactors?.[k] ?? null,
        note: ETHNO_COPY[k] || '',
      }))
  }, [cfg])

  const alpha = cfg?.blendAlpha ?? alphaDraft
  const ruleWeight = 1 - alpha
  const demoRule = 0.82
  const demoMl = 0.61
  const demoFinal = ruleWeight * demoRule + alpha * demoMl

  async function saveAlpha() {
    setSaving(true)
    try {
      const next = await updateBlendAlpha(Number(alphaDraft.toFixed(2)))
      setCfg(next)
      toast(`blendAlpha = ${next.blendAlpha?.toFixed(2)}`, 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Échec sauvegarde α', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Science · Score SI(t)</p>
          <h1>Mécanisme d&apos;incitation</h1>
          <p className="page-subtitle">
            Formule hybride Privacy-by-Design : règles ethno camerounaises + modèle de
            propension Zero-PII, puis génération SMS (few-shot ou GGUF) sous guardrails.
          </p>
        </div>
      </header>

      {error && (
        <div className="status-banner status-banner--warn" role="alert">
          {error}
        </div>
      )}

      <section className="kpi-grid kpi-grid--dash" aria-label="Poids du blend">
        <KpiCard
          label="Poids règles (1−α)"
          value={`${(ruleWeight * 100).toFixed(0)} %`}
          icon={<IconSpark size={18} />}
          iconTone="violet"
          trend="ScoreEngine ethno"
          trendPositive
        />
        <KpiCard
          label="Poids ML (α)"
          value={`${(alpha * 100).toFixed(0)} %`}
          icon={<IconChart size={18} />}
          iconTone="blue"
          trend="logreg / XGB"
          trendPositive
        />
        <KpiCard
          label="Exemple SI final"
          value={demoFinal.toFixed(3)}
          icon={<IconZap size={18} />}
          iconTone="amber"
          hint={`(1−α)·${demoRule} + α·${demoMl}`}
        />
        <KpiCard
          label="RAG / embeddings"
          value={ai?.rag_backend ?? '—'}
          icon={<IconShield size={18} />}
          iconTone="green"
          ok={ai?.qdrant_connected === true}
          okLabel={ai?.embedding_backend ?? 'lexique'}
          warnLabel="Hors ligne"
          trend={
            ai?.embedding_dim != null
              ? `dim ${ai.embedding_dim}`
              : ai?.stub_mode
                ? 'stub'
                : '—'
          }
        />
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <h2 className="panel-title">Pipeline bout-en-bout</h2>
        <ol className="mechanism-steps">
          <li>
            <strong>Contexte ethno</strong> — calendrier culturel (rentrée, ramadan, récolte,
            diaspora…) + secteur CDC / NACAM.
          </li>
          <li>
            <strong>ScoreEngine</strong> — points × calendrier × liquidité (et modificateurs âge/sexe
            Zero-PII) → <code>ruleScore</code>.
          </li>
          <li>
            <strong>Propension ML</strong> — vecteur buckets (~59 dims) → <code>mlScore</code>{' '}
            (<code>propensityModel</code>).
          </li>
          <li>
            <strong>Blend</strong> —{' '}
            <code>SI = (1−α)·rule + α·ml</code> avec α = <strong>{alpha.toFixed(2)}</strong>.
          </li>
          <li>
            <strong>Texte</strong> — few-shot (mode rapide) ou SLM GGUF (qualité) + RAG Qdrant +
            guardrails placeholders.
          </li>
          <li>
            <strong>Feedback</strong> — impression outcome + labels{' '}
            <Link to="/outcomes">OPENED / REDEEMED / …</Link> pour retrain offline.
          </li>
        </ol>
        {cfg?.formula && (
          <p className="muted" style={{ marginTop: 12 }}>
            Formule runtime : <code>{cfg.formula}</code>
          </p>
        )}
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2 className="panel-title">Réglage α (blend)</h2>
        <p className="page-subtitle" style={{ marginBottom: 12 }}>
          α bas = confiance règles ethno ; α haut = confiance ML. Jury : garder ~0.3 sauf démo
          explicite.
        </p>
        <div className="form-row" style={{ alignItems: 'center', gap: 16 }}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alphaDraft}
            onChange={e => setAlphaDraft(Number(e.target.value))}
            aria-label="blendAlpha"
            style={{ flex: 1 }}
          />
          <strong style={{ minWidth: 48 }}>{alphaDraft.toFixed(2)}</strong>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={saveAlpha}>
            {saving ? '…' : 'Enregistrer α'}
          </button>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2 className="panel-title">Facteurs ethno (calendrier × liquidité)</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Événement</th>
                <th>Calendrier</th>
                <th>Liquidité</th>
                <th>Lecture PFE</th>
              </tr>
            </thead>
            <tbody>
              {calendarRows.map(r => (
                <tr key={r.key}>
                  <td className="data-table-primary">{r.key}</td>
                  <td className="data-table-mono">{r.cal}</td>
                  <td className="data-table-mono">{r.liq ?? '—'}</td>
                  <td>{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Poids SI internes : points {(cfg?.weightPoints ?? 0.2) * 100}% · calendrier{' '}
          {(cfg?.weightCalendar ?? 0.4) * 100}% · liquidité {(cfg?.weightLiquidity ?? 0.4) * 100}%
          {' · '}
          <Link to="/events">Contexte culturel</Link>
          {' · '}
          <Link to="/incentives">Générer une incitation</Link>
          {' · '}
          <Link to="/privacy">Privacy-by-Design</Link>
        </p>
      </section>
    </div>
  )
}
