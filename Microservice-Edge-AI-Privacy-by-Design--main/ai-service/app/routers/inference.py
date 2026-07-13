from fastapi import APIRouter
from app.models.schemas import GenerateRequest, GenerateResponse
from app.services import inference

router = APIRouter(prefix="/generate", tags=["inference"])


@router.post("", response_model=GenerateResponse)
def generate(request: GenerateRequest) -> GenerateResponse:
    result = inference.generate(
        prompt=request.prompt,
        max_tokens=request.max_tokens,
        temperature=request.temperature,
    )
    return GenerateResponse(**result)
