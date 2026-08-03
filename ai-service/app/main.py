from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import chat, health, inference, propensity, rag
from app.services import inference as inference_svc
from app.services import rag as rag_svc
from app.services import propensity as propensity_svc

logging.basicConfig(level=settings.log_level)
logger = logging.getLogger("ai-service")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.allow_stub_fallback:
        logger.warning(
            "ALLOW_STUB_FALLBACK=true explicite — usage dégradé, réserver au dev/démo."
        )
    inference_svc.get_llm()
    warm = inference_svc.warmup()
    indexed = rag_svc.ensure_qdrant_index()
    rag_backend = rag_svc.backend_name()
    mode = "STUB (pas de GGUF)" if inference_svc.is_stub_mode() else "GGUF"
    logger.info(
        "AI service prêt — mode=%s model_path=%s n_threads=%s warmup_ms=%s rag=%s qdrant_indexed=%d propensity=%s",
        mode,
        settings.model_path,
        warm.get("n_threads"),
        warm.get("warmup_inference_ms"),
        rag_backend,
        indexed,
        propensity_svc.health(),
    )
    yield


app = FastAPI(
    title="LoyaltySwitch AI Service",
    description=(
        "Edge-AI — inférence GGUF locale, RAG culturel, guardrails Zero-PII. "
        "Compat backend Java: POST /generate, POST /rag/query. "
        "Compat chat: GET/POST /v1/chat/completions. "
        "Sans fichier .gguf: mode stub documenté (templates Zero-PII)."
    ),
    version="1.1.0",
    lifespan=lifespan,
)

try:
    from prometheus_fastapi_instrumentator import Instrumentator

    Instrumentator().instrument(app).expose(app, endpoint="/metrics")
except ImportError:  # pragma: no cover — image minimale sans instrumentator
    logger.warning("prometheus-fastapi-instrumentator absent — /metrics non exposé")

_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
if settings.environment.lower() == "production" and _origins == ["*"]:
    raise RuntimeError("CORS_ORIGINS='*' is forbidden when ENVIRONMENT=production")

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins if _origins != ["*"] else ["*"],
    allow_credentials=_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(inference.router)
app.include_router(rag.router)
app.include_router(health.router)
app.include_router(chat.router)
app.include_router(propensity.router)
