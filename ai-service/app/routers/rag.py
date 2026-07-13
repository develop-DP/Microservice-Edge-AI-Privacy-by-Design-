from fastapi import APIRouter

from app.models.schemas import RagQueryRequest, RagQueryResponse
from app.services import rag

router = APIRouter(prefix="/rag", tags=["rag"])


@router.post("/query", response_model=RagQueryResponse)
def query(request: RagQueryRequest) -> RagQueryResponse:
    """Contrat consommé par le backend Java (RagContextService → POST /rag/query)."""
    chunks = rag.query(
        text=request.query,
        sector=request.sector,
        language_code=request.language_code,
        top_k=request.top_k,
    )
    return RagQueryResponse(context_chunks=chunks, retrieved_count=len(chunks))
