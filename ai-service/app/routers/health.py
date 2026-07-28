from fastapi import APIRouter

from app.config import settings
from app.models.schemas import HealthResponse
from app.services import inference, rag

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    # Tentative lazy-load (no-op si fichier absent)
    inference.get_llm()
    stub = inference.is_stub_mode()
    model_ok = inference.is_model_loaded()
    rag_ok = rag.is_connected()
    # SLM intégré obligatoire : stub sans fallback autorisé → degraded
    if stub and not settings.stub_mode_force and not settings.allow_stub_fallback:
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
    )
