import type { IncentiveResponse } from '@/types/api'

const TONE_META: Record<
  IncentiveResponse['detectedTone'],
  { label: string; color: string }
> = {
  EMPATHETIC: { label: 'Empathique', color: 'var(--tone-empathetic)' },
  FESTIVE:    { label: 'Festif',     color: 'var(--tone-festive)'    },
  NEUTRAL:    { label: 'Neutre',     color: 'var(--tone-neutral)'    },
  URGENT:     { label: 'Urgent',     color: 'var(--tone-urgent)'     },
}

interface Props {
  tone: IncentiveResponse['detectedTone']
}

export default function ToneBadge({ tone }: Props) {
  const meta = TONE_META[tone]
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
