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
  loginWithPassword,
} from '@/auth/auth'

type AuthContextValue = {
  authEnabled: boolean
  authenticated: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const cfg = getAuthConfig()
  const [authenticated, setAuthenticated] = useState(() => isAuthenticated())

  const login = useCallback(async (username: string, password: string) => {
    await loginWithPassword(username, password)
    setAuthenticated(true)
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setAuthenticated(false)
  }, [])

  const value = useMemo(
    () => ({
      authEnabled: cfg.enabled,
      authenticated,
      login,
      logout,
    }),
    [cfg.enabled, authenticated, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth hors AuthProvider')
  return ctx
}
