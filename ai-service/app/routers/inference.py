from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.schemas import GenerateRequest, GenerateResponse
from app.services import guardrails, inference

router = APIRouter(prefix="/generate", tags=["inference"])


@router.post("", response_model=GenerateResponse)
def generate(request: GenerateRequest) -> GenerateResponse:
    """Contrat consommé par le backend Java (SlmInferenceService → POST /generate).

    Température / top_p transmis tels quels (plus de remap silencieux 0.15→0.1
    qui annulait toute diversité côté incitations).
    """
    # 48 = défaut schéma historique ; mappe vers le default SMS si le client n'a
    # pas demandé autre chose explicitement via une valeur différente.
    max_tokens = request.max_tokens if request.max_tokens != 48 else settings.model_max_tokens_sms
    try:
        result = inference.generate(
            prompt=request.prompt,
            max_tokens=max_tokens,
            temperature=request.temperature,
            top_p=request.top_p,
            polish=True,
            stop_newline=True,
            response_mode="sms",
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
    text, _blocked = guardrails.validate(result["text"], response_mode="sms")
    return GenerateResponse(
        text=text,
        tokens_used=result["tokens_used"],
        inference_ms=result["inference_ms"],
    )
