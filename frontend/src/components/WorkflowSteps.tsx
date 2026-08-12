type Step = {
  id: string
  label: string
  hint?: string
}

type Props = {
  steps: Step[]
  /** Index 0-based de l’étape courante (ou dernière atteinte). */
  current: number
  /** Étapes déjà validées (inclusif). Si omis, tout < current est done. */
  completedThrough?: number
  className?: string
  onStepClick?: (index: number) => void
}

/** Pipeline horizontal style console opérateur / RegTech. */
export default function WorkflowSteps({
  steps,
  current,
  completedThrough,
  className = '',
  onStepClick,
}: Props) {
  const doneUntil = completedThrough ?? Math.max(0, current - 1)

  return (
    <ol className={`workflow-steps ${className}`.trim()} aria-label="Parcours">
      {steps.map((step, i) => {
        const done = i <= doneUntil
        const active = i === current
        const clickable = Boolean(onStepClick)
        const body = (
          <>
            <span className="workflow-step-idx" aria-hidden>
              {done && !active ? '✓' : i + 1}
            </span>
            <span className="workflow-step-text">
              <strong>{step.label}</strong>
              {step.hint && <em>{step.hint}</em>}
            </span>
          </>
        )
        return (
          <li
            key={step.id}
            className={[
              'workflow-step',
              done ? 'is-done' : '',
              active ? 'is-active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {clickable ? (
              <button
                type="button"
                className="workflow-step-btn"
                onClick={() => onStepClick?.(i)}
                aria-current={active ? 'step' : undefined}
              >
                {body}
              </button>
            ) : (
              <span className="workflow-step-btn" aria-current={active ? 'step' : undefined}>
                {body}
              </span>
            )}
            {i < steps.length - 1 && <span className="workflow-step-rail" aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}
