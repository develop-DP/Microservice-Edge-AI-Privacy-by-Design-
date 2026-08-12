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
    msg_dicts = [m.model_dump() for m in request.messages]
    mode = inference.detect_response_mode(msg_dicts, request.response_mode)
    prompt = inference.build_chat_prompt(
        msg_dicts,
        rag_context=rag_context,
        language_code=lang,
        user_profile=request.user_profile or "",
        sector=sector,
        response_mode=mode,
    )

    max_tokens = request.max_tokens
    if mode == "conseil" and max_tokens < 120:
        # Réponse ouverte : laisser de la place (sinon coupe avant le conseil)
        max_tokens = 160

    try:
        result = inference.generate(
            prompt=prompt,
            max_tokens=max_tokens,
            temperature=request.temperature,
            top_p=request.top_p,
            polish=(mode == "sms"),
            stop_newline=(mode == "sms"),
            response_mode=mode,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    text = result["text"]
    blocked = False
    if request.apply_guardrails:
        text, blocked = guardrails.validate(text, response_mode=mode)

    return text, rag_chunks, {
        **result,
        "blocked": blocked,
        "prompt": prompt,
        "response_mode": mode,
    }


def _stream_with_token_support(
    request: ChatCompletionRequest,
    *,
    model_id: str,
    completion_id: str,
) -> Iterator[str]:
    """Token streaming réel via llama-cpp quand disponible."""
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
    msg_dicts = [m.model_dump() for m in request.messages]
    mode = inference.detect_response_mode(msg_dicts, request.response_mode)
    prompt = inference.build_chat_prompt(
        msg_dicts,
        rag_context=rag_context,
        language_code=lang,
        user_profile=request.user_profile or "",
        sector=sector,
        response_mode=mode,
    )

    max_tokens = request.max_tokens
    if mode == "conseil" and max_tokens < 120:
        max_tokens = 160

    try:
        stream_iter, _meta = inference.generate_stream(
            prompt=prompt,
            max_tokens=max_tokens,
            temperature=request.temperature,
            top_p=request.top_p,
            stop_newline=(mode == "sms"),
            response_mode=mode,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if stream_iter is None:
        text, fallback_chunks, fallback_meta = _prepare_completion(request)
        yield from _sse_chunks(
            text,
            model_id,
            completion_id,
            bool(fallback_meta["blocked"]),
            rag_chunks_used=len(fallback_chunks),
            inference_ms=int(fallback_meta["inference_ms"]),
            tokens_used=int(fallback_meta["tokens_used"]),
            stub_mode=inference.is_stub_mode(),
            response_mode=str(fallback_meta.get("response_mode") or mode),
        )
        return

    created = int(time.time())
    first = {
        "id": completion_id,
        "object": "chat.completion.chunk",
        "created": created,
        "model": model_id,
        "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": None}],
    }
    yield f"data: {json.dumps(first, ensure_ascii=False)}\n\n"

    text_parts: list[str] = []
    completion_tokens = 0
    t0 = time.monotonic_ns()
    try:
        for event in stream_iter:
            delta = (event.get("choices") or [{}])[0].get("text", "")
            if not delta:
                continue
            text_parts.append(delta)
            completion_tokens += max(1, len(delta.split()))
            chunk = {
                "id": completion_id,
                "object": "chat.completion.chunk",
                "created": created,
                "model": model_id,
                "choices": [{"index": 0, "delta": {"content": delta}, "finish_reason": None}],
            }
            yield f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n"
    except Exception:
        # Best-effort streaming: la réponse partielle déjà envoyée reste valide.
        pass
    elapsed_ms = int((time.monotonic_ns() - t0) // 1_000_000)
    final_text = "".join(text_parts).strip()
    blocked = False
    if request.apply_guardrails:
        _validated, blocked = guardrails.validate(final_text, response_mode=mode)

    finish_reason = "content_filter" if blocked else "stop"
    last = {
        "id": completion_id,
        "object": "chat.completion.chunk",
        "created": created,
        "model": model_id,
        "choices": [{"index": 0, "delta": {}, "finish_reason": finish_reason}],
    }
    yield f"data: {json.dumps(last, ensure_ascii=False)}\n\n"
    meta_event = {
        "object": "edgeia.meta",
        "id": completion_id,
        "guardrail_blocked": blocked,
        "guardrail_post_check": bool(request.apply_guardrails),
        "rag_chunks_used": len(rag_chunks),
        "inference_ms": elapsed_ms,
        "tokens_used": completion_tokens,
        "stub_mode": inference.is_stub_mode(),
        "response_mode": mode,
    }
    yield f"data: {json.dumps(meta_event, ensure_ascii=False)}\n\n"
    yield "data: [DONE]\n\n"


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
    response_mode: str = "sms",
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
        "response_mode": response_mode,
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
    model_id = request.model or settings.model_name
    completion_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"

    if request.stream:
        return StreamingResponse(
            _stream_with_token_support(request, model_id=model_id, completion_id=completion_id),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    text, rag_chunks, meta = _prepare_completion(request)
    blocked = bool(meta["blocked"])
    prompt = str(meta["prompt"])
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
        extra={"response_mode": meta.get("response_mode")},
    )
