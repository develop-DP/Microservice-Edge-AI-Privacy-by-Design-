import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PanelSkeleton } from '@/components/Skeleton'
import { listAuditEntries, type AuditEntry } from '@/utils/auditLog'
import {
  IconBell,
  IconBook,
  IconCalendar,
  IconChart,
  IconChat,
  IconClose,
  IconHome,
  IconLogout,
  IconLogs,
  IconMenu,
  IconSearch,
  IconSettings,
  IconSpark,
} from '@/components/icons'

type NavItem = {
  to: string
  label: string
  icon: React.ReactNode
  keywords: string
  end?: boolean
}

/** Navigation cible — 8 entrées principales. */
const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    end: true,
    label: 'Tableau de bord',
    icon: <IconHome />,
    keywords: 'dashboard vue ensemble accueil kpi santé services',
  },
  {
    to: '/chat',
    label: 'Chat AI local',
    icon: <IconChat />,
    keywords: 'chat assistant slm gguf conversation streaming sse',
  },
  {
    to: '/incentives',
    label: 'Incitations',
    icon: <IconSpark />,
    keywords: 'incentive incitations règles scoring génération sms simulateur',
  },
  {
    to: '/rag',
    label: 'RAG Explorer',
    icon: <IconBook />,
    keywords: 'rag lexique chunks contexte recherche qdrant explorer',
  },
  {
    to: '/events',
    label: 'Contexte culturel',
    icon: <IconCalendar />,
    keywords: 'événements culturels calendrier payday tontine ton',
  },
  {
    to: '/benchmark',
    label: 'Benchmark',
    icon: <IconChart />,
    keywords: 'benchmark latence débit performance pii mesures',
  },
  {
    to: '/audit',
    label: 'Journaux',
    icon: <IconLogs />,
    keywords: 'audit journaux logs historique session',
  },
  {
    to: '/settings',
    label: 'Paramètres',
    icon: <IconSettings />,
    keywords: 'paramètres settings guardrails zero-pii sécurité configuration',
  },
]

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.max(0, Math.round(diff / 60_000))
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  return `il y a ${h} h`
}

const NOTIF_SEEN_KEY = 'ls_notif_seen_at'

export default function DashboardLayout() {
  const { logout, usernameHint, authEnabled } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notifications, setNotifications] = useState<AuditEntry[]>([])
  const searchRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const currentPage = NAV_ITEMS.find(item =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  )

  useEffect(() => {
    setNotifications(listAuditEntries().slice(0, 8))
    setSearchOpen(false)
    setNotifOpen(false)
    setSidebarOpen(false)
    setQuery('')
  }, [location.pathname])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return NAV_ITEMS.filter(
      item =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q),
    ).slice(0, 6)
  }, [query])

  const unseenCount = useMemo(() => {
    const seenAt = sessionStorage.getItem(NOTIF_SEEN_KEY)
    if (!seenAt) return notifications.length
    return notifications.filter(n => n.at > seenAt).length
  }, [notifications])

  function openNotifications() {
    const next = !notifOpen
    setNotifOpen(next)
    setSearchOpen(false)
    if (next) {
      setNotifications(listAuditEntries().slice(0, 8))
      sessionStorage.setItem(NOTIF_SEEN_KEY, new Date().toISOString())
    }
  }

  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && results.length > 0) {
      navigate(results[0].to)
    } else if (e.key === 'Escape') {
      setSearchOpen(false)
      setQuery('')
    }
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="dash">
      {sidebarOpen && (
        <button
          type="button"
          className="dash-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        id="dash-sidebar"
        className={`dash-sidebar${sidebarOpen ? ' is-open' : ''}`}
        aria-label="Navigation console"
      >
        <div className="dash-brand">
          <span className="brand-mark" aria-hidden>LS</span>
          <div className="brand-text">
            <span className="brand-name">LoyaltySwitch</span>
            <span className="brand-tag">Edge-AI</span>
          </div>
          <button
            type="button"
            className="dash-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fermer le menu"
          >
            <IconClose size={16} />
          </button>
        </div>

        <nav className="dash-nav">
          <div className="dash-nav-group">
            <div className="dash-nav-label">Console</div>
            {NAV_ITEMS.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  isActive ? 'dash-nav-link active' : 'dash-nav-link'
                }
              >
                <span className="dash-nav-icon" aria-hidden>{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <button type="button" className="dash-logout-btn" onClick={handleLogout}>
          <IconLogout size={17} />
          Déconnexion
        </button>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <button
            type="button"
            className="dash-hamburger"
            onClick={() => setSidebarOpen(v => !v)}
            aria-label="Ouvrir le menu"
            aria-controls="dash-sidebar"
            aria-expanded={sidebarOpen}
          >
            <IconMenu size={20} />
          </button>
          <div className="dash-topbar-title">
            <strong>{currentPage?.label ?? 'Console'}</strong>
            <span>LoyaltySwitch Edge-AI</span>
          </div>

          <div className="dash-search" ref={searchRef}>
            <span className="dash-search-icon" aria-hidden>
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              className="dash-search-input"
              placeholder="Rechercher une page, un module…"
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setSearchOpen(true)
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={handleSearchKey}
              aria-label="Recherche globale"
            />
            {searchOpen && query.trim() && (
              <div className="dash-search-results" role="listbox">
                {results.length === 0 ? (
                  <p className="dash-search-empty">Aucun résultat pour « {query} »</p>
                ) : (
                  results.map(r => (
                    <button
                      key={r.to}
                      type="button"
                      className="dash-search-result"
                      onClick={() => navigate(r.to)}
                    >
                      <span className="dash-search-result-icon" aria-hidden>{r.icon}</span>
                      <span>{r.label}</span>
                      <span className="dash-search-result-path">{r.to}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="dash-topbar-right">
            <div className="dash-notif" ref={notifRef}>
              <button
                type="button"
                className="dash-notif-btn"
                onClick={openNotifications}
                aria-label={`Notifications${unseenCount > 0 ? ` (${unseenCount} nouvelles)` : ''}`}
                aria-expanded={notifOpen}
              >
                <IconBell size={19} />
                {unseenCount > 0 && <span className="dash-notif-dot" aria-hidden />}
              </button>
              {notifOpen && (
                <div className="dash-notif-panel">
                  <div className="dash-notif-head">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="dash-panel-link"
                      onClick={() => navigate('/audit')}
                    >
                      Voir tout
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="dash-notif-empty">
                      Aucune activité pour le moment — générez une incitation ou lancez un
                      benchmark.
                    </p>
                  ) : (
                    <ul className="dash-notif-list">
                      {notifications.map(n => (
                        <li key={n.id} className={`dash-notif-item dash-notif-item--${n.kind}`}>
                          <strong>{n.summary}</strong>
                          <span>{relativeTime(n.at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="dash-topbar-user">
              <div className="dash-user-meta">
                <span className="dash-user-name">{usernameHint || 'opérateur'}</span>
                <span className="dash-user-mode">
                  {authEnabled ? 'Keycloak' : 'Démo locale'}
                </span>
              </div>
              <div className="dash-user-avatar" aria-hidden>
                {(usernameHint || 'O').slice(0, 1).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="dash-content">
          <Suspense fallback={<PanelSkeleton lines={6} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
