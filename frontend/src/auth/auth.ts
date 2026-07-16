/** Auth JWT minimale — Keycloak Direct Access Grant, ou session démo locale. */

const TOKEN_KEY = 'ls_access_token'
const EXP_KEY = 'ls_token_exp'
const DEMO_SESSION_KEY = 'ls_demo_session'
const LAST_BENCHMARK_KEY = 'ls_last_benchmark'

export type AuthConfig = {
  enabled: boolean
  url: string
  realm: string
  clientId: string
}

export function getAuthConfig(): AuthConfig {
  const enabled =
    String(import.meta.env.VITE_AUTH_ENABLED ?? 'false').toLowerCase() === 'true'
  return {
    enabled,
    url: import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8180',
    realm: import.meta.env.VITE_KEYCLOAK_REALM ?? 'loyaltyswitch',
    clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID ?? 'loyalty-frontend',
  }
}

export function getAccessToken(): string | null {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const exp = Number(sessionStorage.getItem(EXP_KEY) || 0)
  if (!token) return null
  if (exp && Date.now() >= exp) {
    clearTokens()
    return null
  }
  return token
}

export function clearTokens(): void {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(EXP_KEY)
  sessionStorage.removeItem(DEMO_SESSION_KEY)
}

export function isDemoSession(): boolean {
  return sessionStorage.getItem(DEMO_SESSION_KEY) === '1'
}

export function isAuthenticated(): boolean {
  if (getAccessToken()) return true
  if (!getAuthConfig().enabled && isDemoSession()) return true
  return false
}

/** Connexion Keycloak (prod) ou gate démo locale (dev sans Keycloak). */
export async function loginWithPassword(
  username: string,
  password: string,
): Promise<{ mode: 'keycloak' | 'demo' }> {
  const cfg = getAuthConfig()

  if (!cfg.enabled) {
    if (username.trim() === 'demo' && password === 'demo') {
      sessionStorage.setItem(DEMO_SESSION_KEY, '1')
      return { mode: 'demo' }
    }
    throw new Error('Identifiants démo : demo / demo')
  }

  const tokenUrl = `${cfg.url}/realms/${cfg.realm}/protocol/openid-connect/token`
  const body = new URLSearchParams({
    grant_type: 'password',
    client_id: cfg.clientId,
    username,
    password,
  })
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`Auth ${res.status} — ${text}`)
  }
  const data = (await res.json()) as {
    access_token: string
    expires_in?: number
  }
  const expiresInMs = (data.expires_in ?? 300) * 1000
  sessionStorage.setItem(TOKEN_KEY, data.access_token)
  sessionStorage.setItem(EXP_KEY, String(Date.now() + expiresInMs - 5000))
  sessionStorage.removeItem(DEMO_SESSION_KEY)
  return { mode: 'keycloak' }
}

export function authHeaders(): Record<string, string> {
  const token = getAccessToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export function getLastBenchmarkKey(): string {
  return LAST_BENCHMARK_KEY
}
