import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="not-found page-enter">
      <p className="page-eyebrow">LoyaltySwitch</p>
      <div className="not-found-code" aria-hidden>404</div>
      <h1>Page introuvable</h1>
      <p className="page-subtitle">
        L&apos;URL demandée n&apos;existe pas dans cette application.
      </p>
      <Link to="/" className="btn btn-primary">
        Retour à l&apos;accueil
      </Link>
    </div>
  )
}
