from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.schemas import GenerateRequest, GenerateResponse
from app.services import guardrails, inference

router = APIRouter(prefix="/generate", tags=["inference"])


@router.post("", response_model=GenerateResponse)
def generate(request: GenerateRequest) -> GenerateResponse:
    """Contrat consommé par le backend Java (SlmInferenceService → POST /generate).

    Utilise les defaults SMS (max_tokens via MODEL_MAX_TOKENS_SMS) sauf si le
    client en fournit d'autres explicitement — réduit la latence CPU GGUF.
    """
    # 48 = valeur historique du schéma ; mappe vers le default SMS (souvent 28–32).
    max_tokens = request.max_tokens if request.max_tokens != 48 else settings.model_max_tokens_sms
    temperature = request.temperature if request.temperature != 0.15 else settings.model_temperature_sms
    try:
        result = inference.generate(
            prompt=request.prompt,
            max_tokens=max_tokens,
            temperature=temperature,
        )
    except RuntimeError as exc:
        # 503 + détail explicite (load_error / busy / loading) pour le backend et les logs
        raise HTTPException(
            status_code=503,
            detail={
                "message": str(exc),
                "generation_ready": inference.is_generation_ready(),
                "model_loaded": inference.is_model_loaded(),
                "model_loading": inference.is_model_loading(),
                "stub_mode": inference.is_stub_mode(),
                "load_error": inference.load_error(),
                "model_path": settings.model_path,
            },
        ) from exc
    text, _blocked = guardrails.validate(result["text"])
    return GenerateResponse(
        text=text,
        tokens_used=result["tokens_used"],
        inference_ms=result["inference_ms"],
    )
