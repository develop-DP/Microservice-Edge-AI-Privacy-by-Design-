import { Link } from 'react-router-dom'
import { useAiHealth } from '@/store/healthStore'

/**
 * Bandeau warm-up GGUF — lit le healthStore partagé (pas de poll dédié).
 */
export default function WarmupBanner() {
  const ai = useAiHealth()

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
          ? ai.load_error
            ? `Génération bloquée : ${ai.load_error}`
            : 'POST /generate renvoie 503 — vérifiez MODEL_PATH et DOWNLOAD-GGUF.cmd, puis relancez scripts\\dev-host-ai.cmd.'
          : 'Modèle en cours de chargement — première inférence CPU peut prendre jusqu’à 30–45 min (mesuré ~26 min sur CPU).'}
        {ai.warmup_inference_ms != null ? ` Dernier warm-up : ${ai.warmup_inference_ms} ms.` : ''}{' '}
        <Link to="/dashboard" className="chat-link">
          Voir le statut
        </Link>
      </span>
    </div>
  )
}
