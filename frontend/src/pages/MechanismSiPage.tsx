/**
 * Page Score & contrôles — formule SI(t) + guardrails + PbD (fusionnés).
 * Route : /mechanism  (?tab=formule|guardrails|privacy)
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  fetchScoringConfig,
  probeAiHealth,
  updateBlendAlpha,
} from '@/api/client'
import GuardrailsPanel from '@/components/GuardrailsPanel'
import KpiCard from '@/components/KpiCard'
import { IconChart, IconShield, IconSpark, IconZap } from '@/components/icons'
import { useToast } from '@/components/Toast'
import type { AiHealthResponse, ScoringConfigResponse } from '@/types/api'

type TabId = 'formule' | 'guardrails' | 'privacy'

const ETHNO_COPY: Record<string, string> = {
  PAYDAY: 'Jour de paie — liquidité haute, ton festif / urgent',
  BACK_TO_SCHOOL: 'Rentrée scolaire — panier fournitures / éducation',
  HARVEST: 'Récolte — valorisation revenus agricoles',
  RAMADAN: 'Ramadan — rythme adapté, pas de pression',
  DIASPORA_RETURN: 'Retour diaspora — retrouvailles familiales',
  MARKET_DAY: 'Jour de marché — activation panier immédiat',
  TONTINE: 'Cycle tontine / njangi — timing cotisation',
  FESTIVAL: 'Fête locale — ton festif',
  FUNERAL: 'Deuil — empathie, zéro pression commerciale (calendaire ou imprévu)',
  DEFAULT: 'Hors événement — baseline neutre',
}

const PILLARS = [
  {
    title: 'Minimisation',
    body: 'Buckets / étiquettes uniquement — pas de nom, téléphone, email ni montant FCFA brut.',
  },
  {
    title: 'Placeholders',
    body: '[CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] restent littéraux jusqu’à l’envoi opérateur.',
  },
  {
    title: 'Consentement',
    body: 'abstractMetadata optionnel (langue, aire, liquidité 1–5) — jamais imposé.',
  },
  {
    title: 'Edge + audit',
    body: 'GGUF local, RAG hash-ngram, audit_hash SHA-256 par impression pour retrain offline.',
  },
]

function parseTab(raw: string | null): TabId {
  if (raw === 'guardrails' || raw === 'privacy') return raw
  return 'formule'
}

export default function MechanismSiPage() {
  const [params, setParams] = useSearchParams()
  const tab = parseTab(params.get('tab'))
  const [cfg, setCfg] = useState<ScoringConfigResponse | null>(null)
  const [ai, setAi] = useState<AiHealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [alphaDraft, setAlphaDraft] = useState(0.3)
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  function setTab(next: TabId) {
    setParams(next === 'formule' ? {} : { tab: next }, { replace: true })
  }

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
          <p className="page-eyebrow">Contrôles produit</p>
          <h1>Score &amp; contrôles</h1>
          <p className="page-subtitle">
            Formule SI(t), guardrails Zero-PII et Privacy-by-Design — un seul endroit pour le
            jury et l’opérateur.
          </p>
        </div>
      </header>

      <div className="page-tabs" role="tablist" aria-label="Score et contrôles">
        {(
          [
            { id: 'formule', label: 'Formule SI' },
            { id: 'guardrails', label: 'Guardrails' },
            { id: 'privacy', label: 'Privacy-by-Design' },
          ] as const
        ).map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`page-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && tab === 'formule' && (
        <div className="status-banner status-banner--warn" role="alert">
          {error}
        </div>
      )}

      {tab === 'formule' && (
        <>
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
            <h2 className="panel-title">Pipeline</h2>
            <ol className="mechanism-steps">
              <li>
                <strong>Contexte</strong> — calendrier ethno + deuil imprévu (
                <code>situationalEvent</code>) + secteur.
              </li>
              <li>
                <strong>ScoreEngine</strong> → <code>ruleScore</code> ; ML → <code>mlScore</code>.
              </li>
              <li>
                <strong>Blend</strong> — <code>SI = (1−α)·rule + α·ml</code> (α ={' '}
                <strong>{alpha.toFixed(2)}</strong>).
              </li>
              <li>
                <strong>Texte</strong> — few-shot ou GGUF + guardrails ; feedback{' '}
                <Link to="/outcomes">outcomes</Link>.
              </li>
            </ol>
            {cfg?.formula && (
              <p className="muted" style={{ marginTop: 12 }}>
                Formule runtime : <code>{cfg.formula}</code>
              </p>
            )}
          </section>

          <section className="panel" style={{ marginTop: 16 }}>
            <h2 className="panel-title">Réglage α</h2>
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
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void saveAlpha()}
              >
                {saving ? '…' : 'Enregistrer α'}
              </button>
            </div>
          </section>

          <section className="panel" style={{ marginTop: 16 }}>
            <h2 className="panel-title">Facteurs ethno</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Événement</th>
                    <th>Calendrier</th>
                    <th>Liquidité</th>
                    <th>Lecture</th>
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
              <Link to="/events">Contexte culturel</Link>
              {' · '}
              <Link to="/incentives">Incitations</Link>
            </p>
          </section>
        </>
      )}

      {tab === 'guardrails' && <GuardrailsPanel />}

      {tab === 'privacy' && (
        <section className="panel" style={{ marginTop: 8 }}>
          <h2 className="panel-title">Privacy-by-Design (Loi 2024/017)</h2>
          <p className="page-subtitle" style={{ marginBottom: 16 }}>
            Chaîne fidélité camerounaise où la minimisation structure le score, le texte et le
            feedback — pas un LLM cloud générique.
          </p>
          <div className="kpi-grid kpi-grid--dash">
            {PILLARS.map(p => (
              <article key={p.title} className="panel" style={{ margin: 0, padding: '1rem' }}>
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.95rem' }}>{p.title}</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                  {p.body}
                </p>
              </article>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 16 }}>
            Tester :{' '}
            <button type="button" className="chat-link" onClick={() => setTab('guardrails')}>
              sandbox guardrails
            </button>
            {' · '}
            <Link to="/incentives">générer une incitation</Link>
            {' · '}
            <Link to="/nacam">catalogue NACAM</Link>
          </p>
        </section>
      )}
    </div>
  )
}
