import { describe, expect, it } from 'vitest'
import {
  getAuthConfig,
  authHeaders,
  clearTokens,
  isAuthenticated,
  loginWithPassword,
} from '@/auth/auth'

describe('smoke — auth helpers', () => {
  it('expose une config Keycloak par défaut', () => {
    const cfg = getAuthConfig()
    expect(cfg.realm).toBe('loyaltyswitch')
    expect(cfg.clientId).toBe('loyalty-frontend')
    expect(typeof cfg.enabled).toBe('boolean')
  })

  it('authHeaders vide sans token', () => {
    clearTokens()
    expect(authHeaders()).toEqual({})
  })

  it('session démo locale quand auth désactivée', async () => {
    clearTokens()
    if (getAuthConfig().enabled) return
    await loginWithPassword('demo', 'demo')
    expect(isAuthenticated()).toBe(true)
    clearTokens()
    expect(isAuthenticated()).toBe(false)
  })
})
