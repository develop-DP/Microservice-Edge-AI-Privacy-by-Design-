import type { ReactNode } from 'react'

interface KpiCardProps {
  label: string
  value: string
  ok?: boolean
  okLabel?: string
  warnLabel?: string
  highlight?: boolean
  hint?: string
  /** Sous-ligne style maquette (ex. « +18.6 % ce mois ») */
  trend?: string
  trendPositive?: boolean
  /** Icône affichée dans une pastille pastel (style maquette) */
  icon?: ReactNode
  /** Teinte de la pastille : violet | green | blue | amber | red */
  iconTone?: 'violet' | 'green' | 'blue' | 'amber' | 'red'
}

export default function KpiCard({
  label,
  value,
  ok,
  okLabel,
  warnLabel,
  highlight,
  hint,
  trend,
  trendPositive,
  icon,
  iconTone = 'blue',
}: KpiCardProps) {
  const tone =
    highlight === true
      ? 'kpi-card--danger'
      : ok === true
        ? 'kpi-card--ok'
        : ok === false
          ? 'kpi-card--warn'
          : ''

  return (
    <div className={`kpi-card ${tone}`.trim()}>
      <div className="kpi-card-top">
        <div className="kpi-label">{label}</div>
        {icon ? (
          <span className={`kpi-icon kpi-icon--${iconTone}`} aria-hidden>
            {icon}
          </span>
        ) : (
          ok !== undefined && (
            <span className={`kpi-dot ${ok ? 'kpi-dot--ok' : 'kpi-dot--warn'}`} aria-hidden />
          )
        )}
      </div>
      <div className="kpi-value">{value}</div>
      {trend && (
        <div
          className={`kpi-trend ${trendPositive === false ? 'kpi-trend--down' : 'kpi-trend--up'}`}
        >
          {trend}
        </div>
      )}
      {ok !== undefined && (
        <div className={`kpi-status ${ok ? 'kpi-status--ok' : 'kpi-status--warn'}`}>
          {ok ? okLabel : warnLabel}
        </div>
      )}
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  )
}
