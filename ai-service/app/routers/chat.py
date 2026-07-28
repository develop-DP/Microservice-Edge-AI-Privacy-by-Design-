"""Endpoints OpenAI-compatibles /v1/chat/completions (GGUF + RAG + guardrails)."""

from __future__ import annotations

import json
import time
import uuid
from collections.abc import Iterator

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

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


def _prepare_completion(request: ChatCompletionRequest) -> tuple[str, list[str], dict]:
    """Construit le prompt + génère le texte (chemin commun stream / non-stream)."""
    if not request.messages:
        raise HTTPException(status_code=400, detail="messages requis")

    lang = request.language_code or "fr"
    rag_chunks: list[str] = []
    if request.use_rag:
        last_user = next(
            (m.content for m in reversed(request.messages) if m.role == "user"),
            "",
        )
        sector = request.sector or "RETAIL"
        rag_chunks = rag.query(last_user, sector, lang, top_k=3)

    rag_context = "\n".join(f"- {c}" for c in rag_chunks)
    sector = request.sector or "RETAIL"
    prompt = inference.build_chat_prompt(
        [m.model_dump() for m in request.messages],
        rag_context=rag_context,
        language_code=lang,
        user_profile=request.user_profile or "",
        sector=sector,
    )

    try:
        result = inference.generate(
            prompt=prompt,
            max_tokens=request.max_tokens,
            temperature=request.temperature,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    text = result["text"]
    blocked = False
    if request.apply_guardrails:
        text, blocked = guardrails.validate(text)

    return text, rag_chunks, {**result, "blocked": blocked, "prompt": prompt}


def _sse_chunks(
    text: str,
    model_id: str,
    completion_id: str,
    blocked: bool,
    *,
    rag_chunks_used: int = 0,
    inference_ms: int = 0,
    tokens_used: int = 0,
    stub_mode: bool = True,
) -> Iterator[str]:
    """SSE OpenAI-like : découpe le texte en deltas (MVP — pas de token-stream GGUF)."""
    created = int(time.time())
    # Premier chunk : rôle assistant
    first = {
        "id": completion_id,
        "object": "chat.completion.chunk",
        "created": created,
        "model": model_id,
        "choices": [
            {
                "index": 0,
                "delta": {"role": "assistant", "content": ""},
                "finish_reason": None,
            }
        ],
    }
    yield f"data: {json.dumps(first, ensure_ascii=False)}\n\n"

    # Découpe par mots pour un stream visible
    parts = text.split(" ") if text else [""]
    for i, part in enumerate(parts):
        piece = part if i == 0 else f" {part}"
        chunk = {
            "id": completion_id,
            "object": "chat.completion.chunk",
            "created": created,
            "model": model_id,
            "choices": [
                {
                    "index": 0,
                    "delta": {"content": piece},
                    "finish_reason": None,
                }
            ],
        }
        yield f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n"

    finish_reason = "content_filter" if blocked else "stop"
    last = {
        "id": completion_id,
        "object": "chat.completion.chunk",
        "created": created,
        "model": model_id,
        "choices": [{"index": 0, "delta": {}, "finish_reason": finish_reason}],
    }
    yield f"data: {json.dumps(last, ensure_ascii=False)}\n\n"
    # Métadonnées EdgeIA (hors contrat OpenAI strict) pour l'UI Chat
    meta_event = {
        "object": "edgeia.meta",
        "id": completion_id,
        "guardrail_blocked": blocked,
        "rag_chunks_used": rag_chunks_used,
        "inference_ms": inference_ms,
        "tokens_used": tokens_used,
        "stub_mode": stub_mode,
    }
    yield f"data: {json.dumps(meta_event, ensure_ascii=False)}\n\n"
    yield "data: [DONE]\n\n"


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
                "stream_supported": True,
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


@router.post("/chat/completions")
def create_chat_completion(request: ChatCompletionRequest):
    text, rag_chunks, meta = _prepare_completion(request)
    model_id = request.model or settings.model_name
    completion_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"
    blocked = bool(meta["blocked"])
    prompt = str(meta["prompt"])

    if request.stream:
        return StreamingResponse(
            _sse_chunks(
                text,
                model_id,
                completion_id,
                blocked,
                rag_chunks_used=len(rag_chunks),
                inference_ms=int(meta["inference_ms"]),
                tokens_used=int(meta["tokens_used"]),
                stub_mode=inference.is_stub_mode(),
            ),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    prompt_tokens = max(1, len(prompt.split()))
    completion_tokens = int(meta["tokens_used"])

    return ChatCompletionResponse(
        id=completion_id,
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
        inference_ms=int(meta["inference_ms"]),
        stub_mode=inference.is_stub_mode(),
    )
