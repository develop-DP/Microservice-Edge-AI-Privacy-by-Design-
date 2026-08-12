import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PanelSkeleton } from '@/components/Skeleton'
import OpsStatusRail from '@/components/OpsStatusRail'
import OfflineBanner from '@/components/OfflineBanner'
import WarmupBanner from '@/components/WarmupBanner'
import { useTheme } from '@/theme/ThemeProvider'
import { platform } from '@/styles/platformStyles'
import { useNotifications } from '@/components/NotificationStore'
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
  IconMoon,
  IconSearch,
  IconServer,
  IconSettings,
  IconShield,
  IconSpark,
  IconSun,
  IconZap,
} from '@/components/icons'

type NavItem = {
  to: string
  label: string
  icon: React.ReactNode
  keywords: string
  end?: boolean
}

type NavGroup = { label: string; items: NavItem[] }

/** Navigation console — groupes façon cockpit RegTech. */
const NAV_GROUPS_BASE: NavGroup[] = [
  {
    label: 'Opérations',
    items: [
      {
        to: '/dashboard',
        end: true,
        label: 'Tableau de bord',
        icon: <IconHome />,
        keywords: 'dashboard vue ensemble accueil kpi santé services',
      },
      {
        to: '/incentives',
        label: 'Incitations',
        icon: <IconSpark />,
        keywords: 'incentive incitations règles scoring génération sms simulateur',
      },
      {
        to: '/events',
        label: 'Contexte culturel',
        icon: <IconCalendar />,
        keywords: 'événements culturels calendrier payday tontine ton',
      },
      {
        to: '/outcomes',
        label: 'Outcomes',
        icon: <IconLogs />,
        keywords: 'outcomes feedback labels opened redeemed audit hash retrain',
      },
    ],
  },
  {
    label: 'Science PFE',
    items: [
      {
        to: '/mechanism',
        label: 'Mécanisme SI',
        icon: <IconChart />,
        keywords: 'score si blend alpha propension ethno rule ml formule',
      },
      {
        to: '/privacy',
        label: 'Privacy-by-Design',
        icon: <IconShield />,
        keywords: 'privacy pbd zero-pii loi minimisation placeholders consentement',
      },
      {
        to: '/nacam',
        label: 'NACAM',
        icon: <IconSearch />,
        keywords: 'nacam ins secteurs professions cameroun agriculture commerce',
      },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      {
        to: '/chat',
        label: 'Chat AI',
        icon: <IconChat />,
        keywords: 'chat assistant slm gguf conversation streaming sse local',
      },
      {
        to: '/rag',
        label: 'Explorateur RAG',
        icon: <IconBook />,
        keywords: 'rag lexique chunks contexte recherche qdrant explorer',
      },
      {
        to: '/benchmark',
        label: 'Benchmark',
        icon: <IconChart />,
        keywords: 'benchmark latence débit performance pii mesures',
      },
    ],
  },
  {
    label: 'Gouvernance',
    items: [
      {
        to: '/audit',
        label: 'Journaux',
        icon: <IconLogs />,
        keywords: 'audit journaux logs historique localStorage',
      },
      {
        to: '/settings',
        label: 'Paramètres',
        icon: <IconSettings />,
        keywords: 'paramètres settings guardrails zero-pii sécurité configuration',
      },
      {
        to: '/system',
        label: 'Système',
        icon: <IconServer />,
        keywords: 'système erreurs windows asyncio services diagnostics',
      },
    ],
  },
]

/**
 * Hors nav principale (recherche).
 */
const NAV_SECONDARY: NavItem[] = []

/** Groupe démo — visible uniquement quand VITE_AUTH_ENABLED=false. */
const DEMO_MODE =
  String(import.meta.env.VITE_AUTH_ENABLED ?? 'false').toLowerCase() !== 'true'

const NAV_GROUPS: NavGroup[] = DEMO_MODE
  ? [
      ...NAV_GROUPS_BASE,
      {
        label: 'Démo',
        items: [
          {
            to: '/demo-seed',
            label: 'Pré-remplissage',
            icon: <IconZap />,
            keywords: 'demo seed données audit benchmark préremplissage démo',
          },
        ],
      },
    ]
  : NAV_GROUPS_BASE

const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap(g => g.items)
const SEARCH_ITEMS: NavItem[] = [...NAV_ITEMS, ...NAV_SECONDARY]

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.max(0, Math.round(diff / 60_000))
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  return `il y a ${h} h`
}

/** Avatar coloré basé sur les initiales du nom. */
function UserAvatar({ name, role }: { name: string; role: string }) {
  const initials = name
    .split(' ')
    .map(p => p[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'OP'

  // Couleur dérivée du nom (stable)
  const hue = [...name].reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360

  return (
    <div className="dash-topbar-user">
      <div className="dash-user-meta">
        <span className="dash-user-name">{name || 'Opérateur'}</span>
        <span className="dash-user-mode">{role}</span>
      </div>
      <div
        className="dash-user-avatar"
        aria-hidden
        style={{ background: `hsl(${hue}, 65%, 52%)` }}
      >
        {initials}
      </div>
    </div>
  )
}

export default function DashboardLayout() {
  const { logout, usernameHint, authEnabled } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const { notifications, unreadCount, markAllRead } = useNotifications()

  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const currentPage = SEARCH_ITEMS.find(item =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  )

  useEffect(() => {
    setSearchOpen(false)
    setNotifOpen(false)
    setSidebarOpen(false)
    setQuery('')
  }, [location.pathname])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSidebarOpen(false)
        setSearchOpen(false)
        setNotifOpen(false)
      }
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
    return SEARCH_ITEMS.filter(
      item =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q),
    ).slice(0, 6)
  }, [query])

  function openNotifications() {
    const next = !notifOpen
    setNotifOpen(next)
    setSearchOpen(false)
    if (next) markAllRead()
  }

  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && results.length > 0) {
      navigate(results[0].to)
      setSearchOpen(false)
    } else if (e.key === 'Escape') {
      setSearchOpen(false)
      setQuery('')
    }
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  // Nom affiché : usernameHint ou "Opérateur"
  const displayName = usernameHint && usernameHint !== 'demo' ? usernameHint : 'Opérateur'
  const displayRole = authEnabled ? 'Administrateur' : 'Opérateur Console'

  // Tone badge pour notification
  const notifToneClass = (tone: string) => {
    if (tone === 'error') return 'dash-notif-item--error'
    if (tone === 'warn') return 'dash-notif-item--warn'
    if (tone === 'success') return 'dash-notif-item--success'
    return 'dash-notif-item--info'
  }

  return (
    <div className={platform.page(isDark ? 'dark' : 'light')}>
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
        className={platform.sidebar(sidebarOpen)}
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
          {NAV_GROUPS.map(group => (
            <div key={group.label} className="dash-nav-group">
              <div className="dash-nav-label">{group.label}</div>
              {group.items.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => platform.navLink(isActive ? 'active' : 'idle')}
                >
                  <span className="dash-nav-icon" aria-hidden>{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="dash-sidebar-foot">
          <div className="dash-sidebar-meta">
            <span className="dash-sidebar-pill" title="Politique Zero-PII active">
              Zero-PII
            </span>
            <span className="dash-sidebar-ver">v1.0 · console</span>
          </div>
          <button type="button" className="dash-logout-btn" onClick={handleLogout}>
            <IconLogout size={17} />
            Déconnexion
          </button>
        </div>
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

          <OpsStatusRail />

          {/* Bouton loupe pour recherche rapide */}
          <div className="dash-search" ref={searchRef}>
            <button
              type="button"
              className={platform.topbarIconButton}
              onClick={() => { setSearchOpen(v => !v); setNotifOpen(false) }}
              aria-label="Recherche rapide"
              title="Recherche (pages & modules)"
            >
              <IconSearch size={17} />
            </button>
            {searchOpen && (
              <div className="dash-search-dropdown" role="dialog" aria-label="Recherche">
                <input
                  type="search"
                  className="dash-search-input dash-search-input--modal"
                  placeholder="Rechercher une page, un module…"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={handleSearchKey}
                  aria-label="Recherche globale"
                  autoFocus
                />
                {query.trim() && (
                  <div className="dash-search-results" role="listbox">
                    {results.length === 0 ? (
                      <p className="dash-search-empty">Aucun résultat pour « {query} »</p>
                    ) : (
                      results.map(r => (
                        <button
                          key={r.to}
                          type="button"
                          className="dash-search-result"
                          onClick={() => { navigate(r.to); setSearchOpen(false); setQuery('') }}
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
            )}
          </div>

          <div className="dash-topbar-right">
            {/* Cloche notifications */}
            <div className="dash-notif" ref={notifRef}>
              <button
                type="button"
                className={`${platform.topbarIconButton}${unreadCount > 0 ? ' dash-notif-btn--active' : ''}`}
                onClick={openNotifications}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} nouvelles)` : ''}`}
                aria-expanded={notifOpen}
              >
                <IconBell size={19} />
                {unreadCount > 0 && (
                  <span className="dash-notif-dot dash-notif-dot--pulse" aria-hidden>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="dash-notif-panel">
                  <div className="dash-notif-head">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="dash-panel-link"
                      onClick={() => { navigate('/audit'); setNotifOpen(false) }}
                    >
                      Voir tout
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="dash-notif-empty">
                      Aucune notification. Les erreurs système et alertes apparaissent ici.
                    </p>
                  ) : (
                    <ul className="dash-notif-list">
                      {notifications.slice(0, 10).map(n => (
                        <li key={n.id} className={`dash-notif-item ${notifToneClass(n.tone)}`}>
                          <div className="dash-notif-item-body">
                            <strong>{n.title}</strong>
                            {n.detail && <p>{n.detail}</p>}
                          </div>
                          <span className="dash-notif-time">{relativeTime(n.at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Toggle thème */}
            <button
              type="button"
              className={`${platform.topbarIconButton} ${platform.themeToggle(isDark)}`}
              onClick={toggleTheme}
              aria-label={isDark ? 'Activer le thème clair' : 'Activer le thème sombre'}
              title={isDark ? 'Passer en clair' : 'Passer en sombre'}
            >
              {isDark ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>

            {/* Avatar utilisateur */}
            <UserAvatar name={displayName} role={displayRole} />
          </div>
        </header>

        <main className="dash-content">
          <OfflineBanner />
          <WarmupBanner />
          <Suspense fallback={<PanelSkeleton lines={6} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
