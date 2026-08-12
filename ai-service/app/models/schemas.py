from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.config import settings


class GenerateRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=settings.generate_max_prompt_chars)
    max_tokens: int = Field(default=48, ge=1, le=512)
    temperature: float = Field(default=0.4, ge=0.0, le=2.0)
    top_p: float = Field(default=0.9, ge=0.05, le=1.0)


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
    # True seulement si POST /generate peut inférer (GGUF chargé, ou stub autorisé)
    generation_ready: bool = False
    # Dernière erreur de chargement GGUF (si model_loaded=false)
    load_error: Optional[str] = None
    model_loading: bool = False
    # Verrou GGUF : une seule génération à la fois (generate + stream)
    inference_busy: bool = False
    busy_ms: Optional[int] = None
    # Transparence jury : embeddings RAG (hash-ngram-384 ou neural)
    embedding_backend: Optional[str] = None
    embedding_dim: Optional[int] = None


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=settings.chat_max_message_chars)


class ChatCompletionRequest(BaseModel):
    model: Optional[str] = None
    messages: list[ChatMessage] = Field(min_length=1, max_length=settings.chat_max_messages)
    # Défaut bas pour CPU 7B ; mode rapide plafonne encore plus bas côté router
    max_tokens: int = Field(default=48, ge=1, le=512)
    temperature: float = Field(default=0.4, ge=0.0, le=2.0)
    # Nucleus sampling — rendu effectif côté llama-cpp (sinon température seule peu visible)
    top_p: float = Field(default=0.9, ge=0.05, le=1.0)
    stream: bool = False
    # Enrichissement RAG optionnel (hors contrat OpenAI strict)
    sector: Optional[str] = None
    language_code: Optional[str] = "fr"
    use_rag: bool = False  # défaut démo : off (moins de latence CPU)
    apply_guardrails: bool = True
    # Signaux utilisateur dérivés Zero-PII (étiquettes: segment, solde, récence, ...)
    user_profile: Optional[str] = None
    # Mode rapide CPU : prompt compact, max_tokens bas (réduit la latence d'inférence)
    fast_mode: bool = True
    # sms = 1 ligne Zero-PII ; conseil = réponse ouverte (ton, culture, exemples) ;
    # auto = détection depuis le dernier message user
    response_mode: Literal["auto", "sms", "conseil"] = "auto"

    @field_validator("sector")
    @classmethod
    def _normalize_sector(cls, value: Optional[str]) -> Optional[str]:
        return value.strip().upper() if value else value

    @model_validator(mode="after")
    def _validate_total_chars(self) -> "ChatCompletionRequest":
        total_chars = sum(len(msg.content) for msg in self.messages)
        if total_chars > settings.chat_max_total_chars:
            raise ValueError(
                f"messages content too large ({total_chars} chars > {settings.chat_max_total_chars})"
            )
        return self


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
