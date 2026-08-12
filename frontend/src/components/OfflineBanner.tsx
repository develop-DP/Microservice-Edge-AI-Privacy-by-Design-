import { useEffect, useState } from 'react'

/** Bandeau hors-ligne — écoute online/offline du navigateur. */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  )

  useEffect(() => {
    const goOffline = () => setOffline(true)
    const goOnline = () => setOffline(false)
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    setOffline(!navigator.onLine)
    return () => {
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    }
  }, [])

  if (!offline) return null

  return (
    <div className="status-banner status-banner--warn edge-offline-banner" role="status">
      <strong>Hors ligne</strong>
      <span>
        Connexion réseau absente — le shell reste disponible en cache ; les appels API
        échoueront jusqu’au retour du réseau.
      </span>
    </div>
  )
}
