import Modal from '@/components/Modal'
import { IconSpark, IconUpload, IconFile } from '@/components/icons'

export type GenerationMode = 'auto' | 'manual' | 'import'

type Props = {
  open: boolean
  onClose: () => void
  onSelect: (mode: GenerationMode) => void
}

const MODES: {
  id: GenerationMode
  title: string
  hint: string
  icon: typeof IconSpark
}[] = [
  {
    id: 'auto',
    title: 'Automatique',
    hint: '1-clic avec les presets opérateur (Règles) — mode rapide recommandé.',
    icon: IconSpark,
  },
  {
    id: 'manual',
    title: 'Manuelle',
    hint: 'Wizard Profil → Contexte & Langues → Résultats & aperçu SMS.',
    icon: IconFile,
  },
  {
    id: 'import',
    title: 'Import fichier',
    hint: 'Lot CSV ou saisie manuelle multi-lignes (Zero-PII).',
    icon: IconUpload,
  },
]

/** Entrée claire du parcours Génération : automatique / manuelle / import CSV. */
export default function IncentiveWizardModal({ open, onClose, onSelect }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nouvelle génération"
      width={520}
      footer={
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Annuler
        </button>
      }
    >
      <p className="panel-subtitle" style={{ marginTop: 0 }}>
        Choisissez le mode de génération Zero-PII.
      </p>
      <div className="gen-mode-grid" role="list">
        {MODES.map(m => {
          const Icon = m.icon
          return (
            <button
              key={m.id}
              type="button"
              role="listitem"
              className="gen-mode-card"
              onClick={() => {
                onSelect(m.id)
                onClose()
              }}
            >
              <span className="gen-mode-icon" aria-hidden>
                <Icon size={20} />
              </span>
              <span className="gen-mode-title">{m.title}</span>
              <span className="gen-mode-hint">{m.hint}</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
