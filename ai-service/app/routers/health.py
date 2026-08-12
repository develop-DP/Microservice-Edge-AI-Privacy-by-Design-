from fastapi import APIRouter

from app.config import settings
from app.models.schemas import HealthResponse
from app.services import inference, rag

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    # Tentative lazy-load (no-op si fichier absent / cooldown après échec)
    inference.get_llm()
    stub = inference.is_stub_mode()
    model_ok = inference.is_model_loaded()
    loading = inference.is_model_loading()
    rag_ok = rag.is_connected()
    gen_ready = inference.is_generation_ready()
    load_err = inference.load_error()

    # SLM intégré obligatoire : stub sans fallback autorisé → unavailable
    # (HTTP reste 200 pour les probes FE ; POST /generate renvoie 503)
    gguf_required = not settings.stub_mode_force and not settings.allow_stub_fallback
    if loading:
        status = "starting"
    elif gguf_required and not model_ok:
        status = "unavailable"
    elif stub and gguf_required:
        status = "degraded"
    else:
        status = "ok" if (model_ok or stub) and rag_ok else "degraded"

    return HealthResponse(
        status=status,
        model_loaded=model_ok,
        model_path=settings.model_path,
        stub_mode=stub,
        qdrant_connected=rag.qdrant_wanted() and rag_ok,
        rag_backend=rag.backend_name(),
        n_threads=inference.effective_n_threads(),
        warmup_inference_ms=inference.warmup_inference_ms(),
        generation_ready=gen_ready,
        load_error=load_err,
        model_loading=loading,
        inference_busy=inference.is_inference_busy(),
        busy_ms=inference.inference_busy_ms(),
        embedding_backend=rag.embedding_backend(),
        embedding_dim=rag.embedding_dim(),
    )
