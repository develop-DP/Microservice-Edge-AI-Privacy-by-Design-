import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'

/** Redirige vers /login si aucune session (JWT Keycloak ou gate démo). */
export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authenticated } = useAuth()
  const location = useLocation()

  if (!authenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <>{children}</>
}
