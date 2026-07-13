from fastapi import APIRouter

from app.models.schemas import GenerateRequest, GenerateResponse
from app.services import guardrails, inference

router = APIRouter(prefix="/generate", tags=["inference"])


@router.post("", response_model=GenerateResponse)
def generate(request: GenerateRequest) -> GenerateResponse:
    """Contrat consommé par le backend Java (SlmInferenceService → POST /generate)."""
    result = inference.generate(
        prompt=request.prompt,
        max_tokens=request.max_tokens,
        temperature=request.temperature,
    )
    text, _blocked = guardrails.validate(result["text"])
    return GenerateResponse(
        text=text,
        tokens_used=result["tokens_used"],
        inference_ms=result["inference_ms"],
    )
