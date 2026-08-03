import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'

export default function LoginPage() {
  const { authenticated, authEnabled, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from || '/dashboard'

  const [username, setUsername] = useState('demo')
  const [password, setPassword] = useState('demo')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPass, setShowPass] = useState(false)

  if (authenticated) {
    return <Navigate to={from} replace />
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec connexion')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-ambient" aria-hidden />

      <main className="login-main">
        <header className="login-brand">
          <span className="brand-mark brand-mark--lg" aria-hidden>
            LS
          </span>
          <div className="login-brand-text">
            <p className="login-brand-name">LoyaltySwitch</p>
            <p className="login-brand-tag">
              Edge-AI pour des décisions fidélité en temps réel
            </p>
          </div>
        </header>

        <div className="login-card">
          <h1 className="login-card-title">Connexion</h1>
          <p className="login-subtitle">
            {authEnabled
              ? 'Identifiants Keycloak (JWT) pour le profil soutenance.'
              : 'Saisissez vos identifiants pour accéder à la console.'}
          </p>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="login-user">Nom d&apos;utilisateur</label>
              <div className="input-with-icon">
                <span className="input-icon" aria-hidden>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <circle cx="12" cy="8" r="3" />
                    <path d="M5 19c1.6-2.8 3.6-4.2 7-4.2s5.4 1.4 7 4.2" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="login-user"
                  className="input"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="Entrez votre nom d'utilisateur"
                  autoComplete="username"
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="login-pass">Mot de passe</label>
              <div className="input-with-icon">
                <span className="input-icon" aria-hidden>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V8a4 4 0 0 1 8 0v3" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="login-pass"
                  className="input"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Entrez votre mot de passe"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setShowPass(v => !v)}
                  aria-label={showPass ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPass ? 'Masquer' : 'Voir'}
                </button>
              </div>
            </div>

            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary w-full login-submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" aria-hidden />
                  Connexion…
                </>
              ) : (
                'Connexion'
              )}
            </button>
          </form>

          <p className="login-hint">
            {authEnabled
              ? 'Realm Keycloak loyaltyswitch'
              : 'Accès local — identifiants fournis pour la soutenance'}
          </p>
        </div>

        <p className="login-footer-secure">
          <span className="login-footer-check" aria-hidden>
            ✓
          </span>
          Aucune donnée personnelle dans la console (Zero-PII)
        </p>
      </main>
    </div>
  )
}
