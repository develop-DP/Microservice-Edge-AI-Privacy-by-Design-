/**
 * DemoSeedPage — /demo-seed
 *
 * Page utilitaire disponible uniquement en mode démo (VITE_AUTH_ENABLED=false).
 * Permet d'injecter / réinitialiser les données de pré-remplissage (audit +
 * benchmark) en un clic, sans redémarrer l'app.
 *
 * Accès : http://127.0.0.1:5173/demo-seed
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { seedDemoData, clearDemoSeed, SEED_MARKER } from '@/utils/demoSeed'
import { useToast } from '@/components/Toast'
import { IconShield, IconSpark, IconZap } from '@/components/icons'

type SeedResult = {
  auditAdded: number
  benchmarkSet: boolean
  alreadySeeded: boolean
}

function isSeedPresent(): boolean {
  return localStorage.getItem(SEED_MARKER) === '1'
}

export default function DemoSeedPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [result, setResult] = useState<SeedResult | null>(null)
  const [seeded, setSeeded] = useState(isSeedPresent)

  function handleSeed(force = false) {
    const r = seedDemoData({ force })
    setResult(r)
    setSeeded(isSeedPresent())
    if (r.alreadySeeded && !force) {
      toast('Données déjà présentes — utilisez "Forcer" pour remplacer', 'info')
    } else {
      toast(
        `Seed injecté — ${r.auditAdded} entrées audit · benchmark prêt`,
        'success',
      )
    }
  }

  function handleClear() {
    clearDemoSeed()
    setResult(null)
    setSeeded(false)
    toast('Données de seed effacées', 'info')
  }

  return (
    <div className="page page-enter page-console" style={{ maxWidth: 720 }}>
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">Utilitaire démo</p>
          <h1>Pré-remplissage démo</h1>
          <p className="page-subtitle">
            Injecte des données réalistes dans le stockage local (audit journal +
            résultat benchmark) pour que le Dashboard et la page Audit soient peuplés
            dès le premier chargement — sans toucher aux APIs.
          </p>
        </div>
      </header>

      {/* Statut actuel */}
      <section className="panel dash-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">État actuel</h2>
          <span className={`dash-svc-badge ${seeded ? 'is-ok' : 'is-warn'}`}>
            {seeded ? 'Seed présent' : 'Pas de seed'}
          </span>
        </div>

        <ul className="summary-list">
          <li>
            <strong>localStorage <code>ls_audit_log</code></strong> —{' '}
            {seeded
              ? '14 entrées réalistes (incentives, chat, RAG, guardrails, benchmark, système)'
              : 'vide ou données utilisateur uniquement'}
          </li>
          <li>
            <strong>sessionStorage <code>ls_last_benchmark</code></strong> —{' '}
            {seeded
              ? 'Run n=100 · avg 87 ms · P95 149 ms · PII=0 injecté'
              : 'vide (dashboard affiche "—" pour la latence)'}
          </li>
        </ul>
      </section>

      {/* Actions */}
      <section className="panel dash-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Actions</h2>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleSeed(false)}
          >
            <IconSpark size={15} />
            {seeded ? 'Seed déjà présent' : 'Injecter le seed'}
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => handleSeed(true)}
          >
            <IconZap size={15} />
            Forcer (remplacer)
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleClear}
            disabled={!seeded}
          >
            Effacer le seed
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/dashboard')}
          >
            → Dashboard
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/audit')}
          >
            → Audit
          </button>
        </div>
      </section>

      {/* Résultat dernière opération */}
      {result && (
        <section className="panel dash-panel" style={{ marginBottom: '1.25rem' }}>
          <div className="dash-panel-head">
            <h2 className="dash-panel-title">Résultat</h2>
          </div>
          {result.alreadySeeded && !result.benchmarkSet ? (
            <div className="alert" role="status" style={{ background: 'var(--surface-2)', borderRadius: 8, padding: '0.75rem 1rem' }}>
              Seed déjà présent — aucune modification. Utilisez "Forcer" pour remplacer.
            </div>
          ) : (
            <ul className="summary-list">
              <li>
                <strong>Entrées audit ajoutées :</strong> {result.auditAdded}
              </li>
              <li>
                <strong>Benchmark injecté :</strong>{' '}
                {result.benchmarkSet ? '✓ n=100 · avg 87 ms · PII=0' : '—'}
              </li>
            </ul>
          )}
        </section>
      )}

      {/* Contenu injecté */}
      <section className="panel dash-panel">
        <div className="dash-panel-head">
          <h2 className="dash-panel-title">Contenu injecté</h2>
          <span className="dash-panel-meta">14 entrées · 5 types</span>
        </div>

        <div className="filter-chips" style={{ marginBottom: '1rem' }}>
          {[
            { label: 'Incitations', count: 5, tone: 'green' },
            { label: 'Chat', count: 3, tone: 'blue' },
            { label: 'RAG', count: 2, tone: 'blue' },
            { label: 'Guardrails', count: 2, tone: 'amber' },
            { label: 'Benchmark', count: 1, tone: 'violet' },
            { label: 'Système', count: 1, tone: 'muted' },
          ].map(b => (
            <span
              key={b.label}
              className={`status-badge status-badge--${b.tone}`}
              style={{ marginRight: '0.35rem' }}
            >
              {b.label} ({b.count})
            </span>
          ))}
        </div>

        <ul className="summary-list">
          <li>Benchmark : n=100 · c=10 · avg <strong>87 ms</strong> · P95 149 ms · P99 172 ms · PII=0</li>
          <li>Canaux couverts : SMS, WHATSAPP, PUSH (distribution réaliste pour le donut chart)</li>
          <li>Scores SI(t) : 0.58 → 0.93 (spread pour tester les KPI cards)</li>
          <li>1 guardrail BLOQUÉ + 1 PASS (pour illustrer les deux états)</li>
          <li>Événements : de -60 min à -2 min (tous dans la fenêtre de rétention 30 j)</li>
        </ul>

        <div className="pastel-list pastel-list--inline" style={{ marginTop: '1rem' }}>
          <div className="pastel-item pastel-item--blue">
            <span className="pastel-item-icon" aria-hidden><IconShield size={14} /></span>
            <div>
              <strong>Zero-PII garanti</strong>
              <p>Aucun nom, numéro ou identifiant réel — uniquement UUID tronqués, scores et latences.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
