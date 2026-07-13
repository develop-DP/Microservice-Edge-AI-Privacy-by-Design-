interface Props {
  score: number // [0, 1]
}

export default function ScoreGauge({ score }: Props) {
  const pct = Math.round(score * 100)
  const color =
    pct >= 70 ? 'var(--score-high)' :
    pct >= 40 ? 'var(--score-mid)'  :
                'var(--score-low)'

  return (
    <div className="score-gauge" aria-label={`Score d'incitation : ${pct}%`}>
      <div className="score-label">Score SI(t)</div>
      <div className="score-bar-track">
        <div
          className="score-bar-fill"
          style={{ width: `${pct}%`, backgroundColor: color }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      <div className="score-value" style={{ color }}>{pct}%</div>
    </div>
  )
}
