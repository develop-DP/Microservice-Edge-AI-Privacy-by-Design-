/**
 * Toast animé "signal pill" — s'affiche 4 s puis disparaît.
 * Se connecte au NotificationStore et affiche la dernière notification non lue.
 */
import { useEffect, useState } from 'react'
import { useNotifications, type Notification } from '@/components/NotificationStore'

const TONE_CLASSES: Record<string, string> = {
  error:   'notif-push--error',
  warn:    'notif-push--warn',
  success: 'notif-push--success',
  info:    'notif-push--info',
}

export default function NotificationPush() {
  const { notifications } = useNotifications()
  const [visible, setVisible] = useState<Notification | null>(null)
  const [hiding,  setHiding]  = useState(false)

  useEffect(() => {
    const latest = notifications.find(n => !n.read)
    if (!latest || latest.id === visible?.id) return
    setHiding(false)
    setVisible(latest)
    const hideTimer = window.setTimeout(() => setHiding(true), 3_600)
    const clearTimer = window.setTimeout(() => setVisible(null), 4_000)
    return () => {
      window.clearTimeout(hideTimer)
      window.clearTimeout(clearTimer)
    }
  }, [notifications, visible?.id])

  if (!visible) return null

  return (
    <div
      className={`notif-push ${TONE_CLASSES[visible.tone] ?? 'notif-push--info'}${hiding ? ' notif-push--hiding' : ''}`}
      role="alert"
      aria-live="assertive"
    >
      <span className="notif-push-dot" aria-hidden />
      <div className="notif-push-body">
        <strong>{visible.title}</strong>
        {visible.detail && <span>{visible.detail}</span>}
      </div>
      <button
        type="button"
        className="notif-push-close"
        onClick={() => { setHiding(true); window.setTimeout(() => setVisible(null), 300) }}
        aria-label="Fermer"
      >
        ×
      </button>
    </div>
  )
}
