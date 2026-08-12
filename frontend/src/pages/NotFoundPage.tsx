import { Link } from 'react-router-dom'
import { IconHome, IconSearch } from '@/components/icons'

export default function NotFoundPage() {
  return (
    <div className="not-found page-enter">
      <div className="not-found-card">
        <p className="page-eyebrow">LoyaltySwitch Edge-AI</p>
        <div className="not-found-code" aria-hidden>404</div>
        <h1>Page introuvable</h1>
        <p className="page-subtitle">
          L&apos;URL demandée n&apos;existe pas dans cette console. Utilisez la recherche
          globale en haut de page ou revenez au tableau de bord.
        </p>
        <div className="not-found-actions">
          <Link to="/dashboard" className="btn btn-primary">
            <IconHome size={16} />
            Tableau de bord
          </Link>
          <Link to="/audit" className="btn btn-ghost">
            <IconSearch size={16} />
            Journaux
          </Link>
        </div>
      </div>
    </div>
  )
}
