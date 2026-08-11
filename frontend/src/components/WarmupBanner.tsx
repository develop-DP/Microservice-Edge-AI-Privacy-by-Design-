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

  const unavailable = ai.status === 'unavailable' || ai.generation_ready === false
  const loading = ai.model_loading === true

  return (
    <div
      className={`status-banner ${unavailable && !loading ? 'status-banner--error' : 'status-banner--warn'} edge-warmup-banner`}
      role="status"
    >
      <strong>{unavailable && !loading ? 'GGUF indisponible' : 'Warm-up GGUF'}</strong>
      <span>
        {unavailable && !loading
          ? (ai.load_error
              ? `Génération bloquée : ${ai.load_error}`
              : 'POST /generate renvoie 503 — vérifiez MODEL_PATH et DOWNLOAD-GGUF.cmd, puis relancez scripts\\dev-host-ai.cmd.')
          : 'Modèle en cours de chargement — première inférence CPU peut prendre jusqu’à 30–45 min (mesuré ~26 min sur CPU).'}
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
