/**
 * Storytelling Privacy-by-Design — route /privacy
 */
import { Link } from 'react-router-dom'
import { IconBook, IconShield, IconSpark, IconServer } from '@/components/icons'
import KpiCard from '@/components/KpiCard'

const PILLARS = [
  {
    title: 'Minimisation',
    body: 'Pas de nom, téléphone, email, montant FCFA brut ni panier détaillé. Uniquement des buckets / étiquettes (persona, liquidité 1–5, segment, canal…).',
  },
  {
    title: 'Placeholders littéraux',
    body: '[CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] restent dans le SMS jusqu’à l’envoi côté opérateur — le SLM ne doit jamais les résoudre.',
  },
  {
    title: 'Consentement progressif',
    body: 'Les champs abstractMetadata (langue, aire culturelle, liquidité ressentie…) sont optionnels et collectés via value exchange — jamais imposés.',
  },
  {
    title: 'Audit rejouable',
    body: 'Chaque impression porte un audit_hash SHA-256(userUuid|score|features|ts). Les outcomes labellisés servent au retrain offline, pas à un tracking individuel.',
  },
  {
    title: 'Edge offline',
    body: 'Inférence GGUF locale + RAG Qdrant hash-ngram-384 : pas d’exfiltration cloud des prompts métier. BGE-M3 reste optionnel hors chemin critique.',
  },
  {
    title: 'Guardrails',
    body: 'Détection PII, termes médicaux interdits, variables obligatoires. Échec → template de repli Zero-PII.',
  },
]

const FLOW = [
  { step: '1', label: 'Profil buckets', to: '/incentives' },
  { step: '2', label: 'Score SI ethno+ML', to: '/mechanism' },
  { step: '3', label: 'RAG culturel', to: '/rag' },
  { step: '4', label: 'SMS + guardrails', to: '/incentives' },
  { step: '5', label: 'Outcome feedback', to: '/outcomes' },
  { step: '6', label: 'NACAM / secteurs', to: '/nacam' },
]

export default function PrivacyPage() {
  return (
    <div className="page page-enter page-console">
      <header className="dash-home-head">
        <div className="page-hero page-hero--compact">
          <p className="page-eyebrow">LoyaltySwitch · Loi 2024/017 · PbD</p>
          <h1>Privacy-by-Design</h1>
          <p className="page-subtitle">
            Le produit n’est pas un LLM cloud générique : c’est une chaîne d’incitations
            fidélité camerounaises où la protection des données structure le score, le texte et
            le feedback.
          </p>
        </div>
      </header>

      <section className="kpi-grid kpi-grid--dash" aria-label="Promesses PbD">
        <KpiCard
          label="Données"
          value="Buckets"
          icon={<IconShield size={18} />}
          iconTone="green"
          ok
          okLabel="Zero-PII"
          trend="Pas de PII brute"
          trendPositive
        />
        <KpiCard
          label="Texte"
          value="Templates"
          icon={<IconSpark size={18} />}
          iconTone="violet"
          trend="Placeholders figés"
          trendPositive
        />
        <KpiCard
          label="Inférence"
          value="Edge"
          icon={<IconServer size={18} />}
          iconTone="blue"
          trend="GGUF + Qdrant local"
          trendPositive
        />
        <KpiCard
          label="Preuve"
          value="Hash"
          icon={<IconBook size={18} />}
          iconTone="amber"
          trend="audit_hash SHA-256"
          trendPositive
        />
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <h2 className="panel-title">Ce que le jury doit retenir</h2>
        <div className="privacy-grid">
          {PILLARS.map(p => (
            <article key={p.title} className="privacy-card">
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2 className="panel-title">Parcours démonstratif</h2>
        <ol className="mechanism-steps">
          {FLOW.map(f => (
            <li key={f.step}>
              <strong>
                <Link to={f.to}>{f.label}</Link>
              </strong>
            </li>
          ))}
        </ol>
        <p className="muted" style={{ marginTop: 12 }}>
          Références : model card EdgeIA, threat model Zero-PII, mapping variables PbD dans{' '}
          <code>docs/research/</code>. LoRA = bonus qualité SMS — ne pas le revendiquer sans
          artefact <code>loyalty-lora-*.gguf</code>.
        </p>
      </section>
    </div>
  )
}
