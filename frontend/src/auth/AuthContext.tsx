import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clearTokens,
  getAuthConfig,
  isAuthenticated,
  isDemoSession,
  loginWithPassword,
} from '@/auth/auth'

type AuthContextValue = {
  authEnabled: boolean
  authenticated: boolean
  demoMode: boolean
  usernameHint: string
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const cfg = getAuthConfig()
  const [authenticated, setAuthenticated] = useState(() => isAuthenticated())
  const [demoMode, setDemoMode] = useState(() => isDemoSession())
  const [usernameHint, setUsernameHint] = useState(() =>
    isDemoSession() ? 'demo' : isAuthenticated() ? 'opérateur' : '',
  )

  const login = useCallback(async (username: string, password: string) => {
    const result = await loginWithPassword(username, password)
    setAuthenticated(true)
    setDemoMode(result.mode === 'demo')
    setUsernameHint(username.trim() || 'opérateur')
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setAuthenticated(false)
    setDemoMode(false)
    setUsernameHint('')
  }, [])

  const value = useMemo(
    () => ({
      authEnabled: cfg.enabled,
      authenticated,
      demoMode,
      usernameHint,
      login,
      logout,
    }),
    [cfg.enabled, authenticated, demoMode, usernameHint, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth hors AuthProvider')
  return ctx
}
