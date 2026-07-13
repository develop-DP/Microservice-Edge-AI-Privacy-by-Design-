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
    status = "ok" if (model_ok or stub) and rag_ok else "degraded"
    return HealthResponse(
        status=status,
        model_loaded=model_ok,
        model_path=settings.model_path,
        stub_mode=stub,
        qdrant_connected=settings.qdrant_enabled and rag_ok,
        rag_backend=rag.backend_name(),
    )
