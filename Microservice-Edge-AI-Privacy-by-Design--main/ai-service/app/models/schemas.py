from pydantic import BaseModel
from typing import Optional


class GenerateRequest(BaseModel):
    prompt: str
    max_tokens: int = 200
    temperature: float = 0.2


class GenerateResponse(BaseModel):
    text: str
    tokens_used: int
    inference_ms: int


class EmbedRequest(BaseModel):
    texts: list[str]


class EmbedResponse(BaseModel):
    embeddings: list[list[float]]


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
    qdrant_connected: bool
