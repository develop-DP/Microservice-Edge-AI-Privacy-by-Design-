from fastapi import APIRouter
from app.models.schemas import HealthResponse
from app.services import inference, rag

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    model_loaded = inference._llm is not None
    qdrant_ok = rag.is_connected()
    return HealthResponse(
        status="ok" if (model_loaded and qdrant_ok) else "degraded",
        model_loaded=model_loaded,
        qdrant_connected=qdrant_ok,
    )
