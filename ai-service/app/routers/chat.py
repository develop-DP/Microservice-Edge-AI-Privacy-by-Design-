"""Endpoints OpenAI-compatibles /v1/chat/completions (GGUF + RAG + guardrails)."""

from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.schemas import (
    ChatChoice,
    ChatChoiceMessage,
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatModelsResponse,
    ChatUsage,
)
from app.services import guardrails, inference, rag

router = APIRouter(prefix="/v1", tags=["chat"])


@router.get("/chat/completions", response_model=ChatModelsResponse)
def list_chat_capabilities() -> ChatModelsResponse:
    """GET — décrit le modèle local disponible (GGUF ou stub)."""
    inference.get_llm()
    return ChatModelsResponse(
        data=[
            {
                "id": settings.model_name,
                "object": "model",
                "owned_by": "loyaltyswitch-edge",
                "stub_mode": inference.is_stub_mode(),
                "model_loaded": inference.is_model_loaded(),
                "model_path": settings.model_path,
                "rag_backend": rag.backend_name(),
                "endpoints": {
                    "completions": "POST /v1/chat/completions",
                    "generate": "POST /generate",
                    "rag": "POST /rag/query",
                },
            }
        ]
    )


@router.get("/models", response_model=ChatModelsResponse)
def list_models() -> ChatModelsResponse:
    return list_chat_capabilities()


@router.post("/chat/completions", response_model=ChatCompletionResponse)
def create_chat_completion(request: ChatCompletionRequest) -> ChatCompletionResponse:
    if request.stream:
        raise HTTPException(status_code=400, detail="stream=true non supporté")

    if not request.messages:
        raise HTTPException(status_code=400, detail="messages requis")

    rag_chunks: list[str] = []
    if request.use_rag:
        last_user = next(
            (m.content for m in reversed(request.messages) if m.role == "user"),
            "",
        )
        sector = request.sector or "RETAIL"
        lang = request.language_code or "fr"
        rag_chunks = rag.query(last_user, sector, lang, top_k=3)

    rag_context = "\n".join(f"- {c}" for c in rag_chunks)
    prompt = inference.build_chat_prompt(
        [m.model_dump() for m in request.messages],
        rag_context=rag_context,
    )

    result = inference.generate(
        prompt=prompt,
        max_tokens=request.max_tokens,
        temperature=request.temperature,
    )

    text = result["text"]
    blocked = False
    if request.apply_guardrails:
        text, blocked = guardrails.validate(text)

    model_id = request.model or settings.model_name
    prompt_tokens = max(1, len(prompt.split()))
    completion_tokens = int(result["tokens_used"])

    return ChatCompletionResponse(
        id=f"chatcmpl-{uuid.uuid4().hex[:12]}",
        created=int(time.time()),
        model=model_id,
        choices=[
            ChatChoice(
                message=ChatChoiceMessage(content=text),
                finish_reason="content_filter" if blocked else "stop",
            )
        ],
        usage=ChatUsage(
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
        ),
        guardrail_blocked=blocked,
        rag_chunks_used=len(rag_chunks),
        inference_ms=int(result["inference_ms"]),
        stub_mode=inference.is_stub_mode(),
    )
