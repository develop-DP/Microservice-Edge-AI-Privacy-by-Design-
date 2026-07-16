from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class GenerateRequest(BaseModel):
    prompt: str
    max_tokens: int = 100
    temperature: float = 0.2


class GenerateResponse(BaseModel):
    text: str
    tokens_used: int
    inference_ms: int


class RagQueryRequest(BaseModel):
    query: str
    sector: str
    language_code: str
    top_k: int = 3


class RagQueryResponse(BaseModel):
    context_chunks: list[str]
    retrieved_count: int


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_path: str
    stub_mode: bool
    qdrant_connected: bool
    rag_backend: str
    n_threads: int = 0
    warmup_inference_ms: Optional[int] = None


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatCompletionRequest(BaseModel):
    model: Optional[str] = None
    messages: list[ChatMessage]
    max_tokens: int = 100
    temperature: float = 0.2
    stream: bool = False
    # Enrichissement RAG optionnel (hors contrat OpenAI strict)
    sector: Optional[str] = None
    language_code: Optional[str] = "fr"
    use_rag: bool = True
    apply_guardrails: bool = True
    # Signaux utilisateur dérivés Zero-PII (étiquettes: segment, solde, récence, ...)
    user_profile: Optional[str] = None


class ChatChoiceMessage(BaseModel):
    role: Literal["assistant"] = "assistant"
    content: str


class ChatChoice(BaseModel):
    index: int = 0
    message: ChatChoiceMessage
    finish_reason: str = "stop"


class ChatUsage(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class ChatCompletionResponse(BaseModel):
    id: str
    object: str = "chat.completion"
    created: int
    model: str
    choices: list[ChatChoice]
    usage: ChatUsage
    # Métadonnées EdgeIA (non bloquantes pour clients OpenAI-like)
    guardrail_blocked: bool = False
    rag_chunks_used: int = 0
    inference_ms: int = 0
    stub_mode: bool = False
    extra: Optional[dict[str, Any]] = None


class ChatModelsResponse(BaseModel):
    object: str = "list"
    data: list[dict[str, Any]] = Field(default_factory=list)
