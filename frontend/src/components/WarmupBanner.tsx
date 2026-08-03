import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { probeAiHealth } from '@/api/client'
import type { AiHealthResponse } from '@/types/api'

/**
 * Bandeau warm-up GGUF — visible quand le health AI répond mais le modèle
 * n’est pas encore chargé (chargement / warm-up CPU long).
 * `warmup_inference_ms` est exposé après warm-up réussi (méta, pas un flag « en cours »).
 */
export default function WarmupBanner() {
  const [ai, setAi] = useState<AiHealthResponse | null>(null)

  const refresh = useCallback(() => {
    void probeAiHealth().then(setAi)
  }, [])

  useEffect(() => {
    refresh()
    const id = window.setInterval(refresh, 15_000)
    return () => window.clearInterval(id)
  }, [refresh])

  if (!ai) return null
  if (ai.stub_mode || ai.model_loaded) return null

  return (
    <div className="status-banner status-banner--warn edge-warmup-banner" role="status">
      <strong>Warm-up GGUF</strong>
      <span>
        Modèle en cours de chargement — première inférence CPU peut prendre 10–15 min.
        {ai.warmup_inference_ms != null
          ? ` Dernier warm-up : ${ai.warmup_inference_ms} ms.`
          : ''}{' '}
        <Link to="/dashboard" className="chat-link">
          Voir le statut
        </Link>
      </span>
    </div>
  )
}
