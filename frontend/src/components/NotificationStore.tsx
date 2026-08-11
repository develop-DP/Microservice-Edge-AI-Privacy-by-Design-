/**
 * Store centralisé des notifications push — remplace les toasts d'erreur bruts.
 * Alimente la cloche NavBar + badge non-lu + panneau déroulant.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react'
import { onGlobalError } from '@/api/errorBus'

export type NotifTone = 'info' | 'success' | 'warn' | 'error'

export type Notification = {
  id: string
  tone: NotifTone
  title: string
  detail?: string
  at: string
  read: boolean
}

type State = {
  notifications: Notification[]
}

type Action =
  | { type: 'PUSH'; payload: Omit<Notification, 'id' | 'at' | 'read'> }
  | { type: 'MARK_ALL_READ' }
  | { type: 'CLEAR' }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'PUSH': {
      const notif: Notification = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        read: false,
        ...action.payload,
      }
      // Garder les 50 plus récentes, dédupliquer sur title+tone dans la même minute
      const recent = state.notifications.slice(0, 49)
      const isDupe = recent.some(
        n =>
          n.title === notif.title &&
          n.tone === notif.tone &&
          Date.now() - new Date(n.at).getTime() < 60_000,
      )
      if (isDupe) return state
      return { notifications: [notif, ...recent] }
    }
    case 'MARK_ALL_READ':
      return {
        notifications: state.notifications.map(n => ({ ...n, read: true })),
      }
    case 'CLEAR':
      return { notifications: [] }
    default:
      return state
  }
}

type NotifContextValue = {
  notifications: Notification[]
  unreadCount: number
  pushNotif: (tone: NotifTone, title: string, detail?: string) => void
  markAllRead: () => void
  clearAll: () => void
}

const NotifContext = createContext<NotifContextValue | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { notifications: [] })

  const pushNotif = useCallback(
    (tone: NotifTone, title: string, detail?: string) => {
      dispatch({ type: 'PUSH', payload: { tone, title, detail } })
    },
    [],
  )

  // S'abonner au bus d'erreurs global (erreurs 503/réseau du client API)
  useEffect(() => {
    return onGlobalError(event => {
      pushNotif(event.tone as NotifTone, event.title, event.detail)
    })
  }, [pushNotif])

  const markAllRead = useCallback(() => dispatch({ type: 'MARK_ALL_READ' }), [])
  const clearAll = useCallback(() => dispatch({ type: 'CLEAR' }), [])

  const unreadCount = useMemo(
    () => state.notifications.filter(n => !n.read).length,
    [state.notifications],
  )

  const value = useMemo<NotifContextValue>(
    () => ({
      notifications: state.notifications,
      unreadCount,
      pushNotif,
      markAllRead,
      clearAll,
    }),
    [state.notifications, unreadCount, pushNotif, markAllRead, clearAll],
  )

  return <NotifContext.Provider value={value}>{children}</NotifContext.Provider>
}

export function useNotifications(): NotifContextValue {
  const ctx = useContext(NotifContext)
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider')
  return ctx
}
