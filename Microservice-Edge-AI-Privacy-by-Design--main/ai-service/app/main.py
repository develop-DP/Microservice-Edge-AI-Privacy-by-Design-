from fastapi import FastAPI
from prometheus_fastapi_instrumentator import Instrumentator
from app.routers import inference, rag, health
from app.config import settings
import logging

logging.basicConfig(level=settings.log_level)

app = FastAPI(
    title="LoyaltySwitch AI Service",
    description="Edge-AI inference service — Qwen3 8B + RAG (LlamaIndex + Qdrant)",
    version="1.0.0",
)

app.include_router(inference.router)
app.include_router(rag.router)
app.include_router(health.router)

Instrumentator().instrument(app).expose(app, endpoint="/metrics")
