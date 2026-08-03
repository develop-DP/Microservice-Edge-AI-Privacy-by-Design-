import { useState } from 'react'
import Modal from '@/components/Modal'
import { LANGUAGES, SECTORS, sectorLabel } from '@/constants/options'
import type { LanguageCode, Sector } from '@/types/api'

const CULTURAL_AREAS = [
  { code: 'CM', label: 'Afrique centrale francophone (CM)' },
  { code: 'SN', label: 'Afrique de l’ouest francophone (SN, CI…)' },
  { code: 'NG', label: 'Afrique anglophone (NG, GH…)' },
  { code: 'GQ', label: 'Afrique équatoriale (CM-EN, GQ…)' },
]

export type WizardFormData = {
  sourceSector: Sector
  targetSector: Sector
  languageCode: LanguageCode
  region: string
}

type Props = {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: WizardFormData) => void
}

export default function IncentiveWizardModal({ isOpen, onClose, onSubmit }: Props) {
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [formData, setFormData] = useState<WizardFormData>({
    sourceSector: 'RETAIL',
    targetSector: 'HEALTH',
    languageCode: 'fr',
    region: 'CM',
  })

  function handleFinish() {
    onSubmit(formData)
    onClose()
  }

  return (
    <Modal open={isOpen} onClose={onClose} title="Nouvelle Génération d'Incentive — Wizard">
      <div className="wizard-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="parcours-steps" role="navigation" aria-label="Étapes du wizard">
          <div className={`parcours-step${step === 0 ? ' is-active' : step > 0 ? ' is-done' : ''}`}>
            <span className="step-num">1</span>
            <span className="step-label">Profil & Secteurs</span>
          </div>
          <div className={`parcours-step${step === 1 ? ' is-active' : step > 1 ? ' is-done' : ''}`}>
            <span className="step-num">2</span>
            <span className="step-label">Contexte & Langues</span>
          </div>
          <div className={`parcours-step${step === 2 ? ' is-active' : ''}`}>
            <span className="step-num">3</span>
            <span className="step-label">Validation</span>
          </div>
        </div>

        {step === 0 && (
          <div className="incentive-fields" style={{ display: 'grid', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="w-src">Secteur source</label>
              <select
                id="w-src"
                className="input"
                value={formData.sourceSector}
                onChange={e => setFormData(f => ({ ...f, sourceSector: e.target.value as Sector }))}
              >
                {SECTORS.map(s => (
                  <option key={s} value={s}>{sectorLabel(s)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="w-tgt">Secteur cible</label>
              <select
                id="w-tgt"
                className="input"
                value={formData.targetSector}
                onChange={e => setFormData(f => ({ ...f, targetSector: e.target.value as Sector }))}
              >
                {SECTORS.map(s => (
                  <option key={s} value={s}>{sectorLabel(s)}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="incentive-fields" style={{ display: 'grid', gap: '1rem' }}>
            <div className="field">
              <span className="field-label-text">Langue</span>
              <div className="lang-chip-row" role="group">
                {LANGUAGES.map(l => (
                  <button
                    key={l.code}
                    type="button"
                    className={`lang-chip${formData.languageCode === l.code ? ' is-active' : ''}`}
                    onClick={() => setFormData(f => ({ ...f, languageCode: l.code }))}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="w-area">Aire culturelle</label>
              <select
                id="w-area"
                className="input"
                value={formData.region}
                onChange={e => setFormData(f => ({ ...f, region: e.target.value }))}
              >
                {CULTURAL_AREAS.map(a => (
                  <option key={a.code} value={a.code}>{a.label}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="wizard-summary" style={{ background: 'var(--surface-2)', padding: '1rem', borderRadius: '8px' }}>
            <h4>Récapitulatif des paramètres</h4>
            <ul style={{ listStyle: 'disc', paddingLeft: '1.2rem', marginTop: '0.5rem' }}>
              <li>Secteur source : <strong>{sectorLabel(formData.sourceSector)}</strong></li>
              <li>Secteur cible : <strong>{sectorLabel(formData.targetSector)}</strong></li>
              <li>Langue : <strong>{LANGUAGES.find(l => l.code === formData.languageCode)?.label}</strong></li>
              <li>Aire culturelle : <strong>{CULTURAL_AREAS.find(a => a.code === formData.region)?.label}</strong></li>
            </ul>
          </div>
        )}

        <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => setStep(s => (s - 1) as 0 | 1)}>
              Précédent
            </button>
          )}
          {step < 2 ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep(s => (s + 1) as 1 | 2)}>
              Suivant →
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={handleFinish}>
              Lancer la génération
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
