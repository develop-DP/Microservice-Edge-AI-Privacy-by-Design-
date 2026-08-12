import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { IconCheck, IconClose, IconZap } from './icons'

type ToastTone = 'success' | 'error' | 'info'

type ToastItem = {
  id: number
  text: string
  tone: ToastTone
}

type PushToast = (text: string, tone?: ToastTone) => void

const ToastContext = createContext<PushToast | null>(null)

const TONE_ICON: Record<ToastTone, ReactNode> = {
  success: <IconCheck size={15} />,
  error: <IconClose size={15} />,
  info: <IconZap size={15} />,
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const push = useCallback<PushToast>((text, tone = 'success') => {
    const id = ++nextId.current
    setToasts(list => [...list, { id, text, tone }])
    window.setTimeout(() => {
      setToasts(list => list.filter(t => t.id !== id))
    }, 3600)
  }, [])

  const dismiss = useCallback((id: number) => {
    setToasts(list => list.filter(t => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-stack" aria-live="polite" role="status">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast--${t.tone}`}>
            <span className="toast-icon" aria-hidden>
              {TONE_ICON[t.tone]}
            </span>
            <span className="toast-text">{t.text}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(t.id)}
              aria-label="Fermer la notification"
            >
              <IconClose size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/** Affiche un toast de confirmation (no-op si hors provider, pour les tests). */
export function useToast(): PushToast {
  const ctx = useContext(ToastContext)
  return ctx ?? (() => {})
}
