from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.schemas import GenerateRequest, GenerateResponse
from app.services import guardrails, inference

router = APIRouter(prefix="/generate", tags=["inference"])


@router.post("", response_model=GenerateResponse)
def generate(request: GenerateRequest) -> GenerateResponse:
    """Contrat consommé par le backend Java (SlmInferenceService → POST /generate).

    Utilise les defaults SMS (max_tokens=48, temperature=0.1) sauf si le
    client en fournit d'autres explicitement — réduit la latence CPU GGUF.
    """
    max_tokens = request.max_tokens if request.max_tokens != 48 else settings.model_max_tokens_sms
    temperature = request.temperature if request.temperature != 0.15 else settings.model_temperature_sms
    try:
        result = inference.generate(
            prompt=request.prompt,
            max_tokens=max_tokens,
            temperature=temperature,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    text, _blocked = guardrails.validate(result["text"])
    return GenerateResponse(
        text=text,
        tokens_used=result["tokens_used"],
        inference_ms=result["inference_ms"],
    )
