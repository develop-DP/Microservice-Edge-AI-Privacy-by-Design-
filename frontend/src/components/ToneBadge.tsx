import type { DetectedTone } from '@/types/api'

const TONE_META: Record<string, { label: string; color: string }> = {
  EMPATHETIC: { label: 'Empathique', color: 'var(--tone-empathetic)' },
  FESTIVE: { label: 'Festif', color: 'var(--tone-festive)' },
  NEUTRAL: { label: 'Neutre', color: 'var(--tone-neutral)' },
  URGENT: { label: 'Urgent', color: 'var(--tone-urgent)' },
  // Tons composites RagContextService.resolveTone
  BALANCED_PAYDAY_TONTINE: {
    label: 'Équilibré (paie+tontine)',
    color: 'var(--tone-neutral)',
  },
  FESTIVE_URGENT: { label: 'Festif urgent', color: 'var(--tone-festive)' },
  FESTIVE_MARKET: { label: 'Festif marché', color: 'var(--tone-festive)' },
}

interface Props {
  tone: DetectedTone | string
}

export default function ToneBadge({ tone }: Props) {
  const meta = TONE_META[tone] ?? {
    label: tone || 'Neutre',
    color: 'var(--tone-neutral)',
  }
  return (
    <span
      className="tone-badge"
      style={{ '--badge-color': meta.color } as React.CSSProperties}
      title={meta.label}
      aria-label={`Ton détecté : ${meta.label}`}
    >
      {meta.label}
    </span>
  )
}
