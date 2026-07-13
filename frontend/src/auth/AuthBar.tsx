import { useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/AuthContext'

/** Bannière login minimale — visible si VITE_AUTH_ENABLED=true */
export default function AuthBar() {
  const { authEnabled, authenticated, login, logout } = useAuth()
  const [username, setUsername] = useState('demo')
  const [password, setPassword] = useState('demo')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!authEnabled) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec connexion')
    } finally {
      setBusy(false)
    }
  }

  if (authenticated) {
    return (
      <div className="auth-bar auth-bar--ok" role="status">
        <span>JWT actif (Keycloak)</span>
        <button type="button" className="btn btn-ghost" onClick={logout}>
          Déconnexion
        </button>
      </div>
    )
  }

  return (
    <form className="auth-bar" onSubmit={handleSubmit}>
      <span className="auth-bar-label">Auth prod</span>
      <input
        className="input auth-input"
        value={username}
        onChange={e => setUsername(e.target.value)}
        placeholder="user"
        aria-label="Utilisateur"
        autoComplete="username"
      />
      <input
        className="input auth-input"
        type="password"
        value={password}
        onChange={e => setPassword(e.target.value)}
        placeholder="mot de passe"
        aria-label="Mot de passe"
        autoComplete="current-password"
      />
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? '…' : 'Connexion'}
      </button>
      {error && (
        <span className="auth-error" role="alert">
          {error}
        </span>
      )}
    </form>
  )
}
