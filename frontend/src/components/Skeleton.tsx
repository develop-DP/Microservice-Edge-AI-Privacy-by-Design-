interface SkeletonProps {
  /** Hauteur CSS (ex. '1rem', 48) */
  height?: number | string
  width?: number | string
  radius?: number | string
  className?: string
}

/** Bloc de chargement animé (shimmer). */
export function Skeleton({ height = '1rem', width = '100%', radius = 8, className }: SkeletonProps) {
  return (
    <span
      className={`skeleton${className ? ` ${className}` : ''}`}
      style={{ height, width, borderRadius: radius }}
      aria-hidden
    />
  )
}

/** Squelette d'une carte KPI. */
export function KpiSkeleton() {
  return (
    <div className="kpi-card" aria-hidden>
      <div className="kpi-card-top">
        <Skeleton width="55%" height="0.7rem" />
        <Skeleton width={38} height={38} radius={12} />
      </div>
      <Skeleton width="40%" height="1.6rem" />
      <Skeleton width="60%" height="0.7rem" />
    </div>
  )
}

/** Squelette d'un panneau avec quelques lignes. */
export function PanelSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="dash-panel" aria-hidden>
      <Skeleton width="45%" height="0.95rem" />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={`${90 - i * 12}%`} height="0.75rem" />
      ))}
    </div>
  )
}
