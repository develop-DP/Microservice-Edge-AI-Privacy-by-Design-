# LoyaltySwitch AI Service
#
# Targets:
#   stub (défaut) — image légère, mode stub Zero-PII si pas de .gguf / pas de llama-cpp
#   gguf          — installe requirements-full (llama-cpp-python + RAG Qdrant)
#
# Build:
#   docker build -t loyalty-ai --target stub .
#   docker build -t loyalty-ai --target gguf .
# Compose:
#   docker compose up --build                          # target stub
#   AI_BUILD_TARGET=gguf docker compose up --build     # target gguf (+ monter .gguf sur /models)

FROM python:3.12-slim AS base

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY app/ app/
COPY data/ data/

RUN mkdir -p /models \
    && addgroup --system loyalty \
    && adduser --system --ingroup loyalty loyalty \
    && chown -R loyalty:loyalty /app /models

ENV MODEL_PATH=/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf \
    STUB_MODE_FORCE=false \
    LEXICON_PATH=/app/data/cultural_lexicon.json

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=20s \
  CMD curl -fsS http://localhost:8000/health || exit 1

# ── gguf : llama-cpp-python + stack RAG optionnelle ──────────────────────────
FROM base AS gguf

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
COPY requirements-full.txt .
# CPU-only llama-cpp ; le .gguf reste monté sur /models (non embarqué)
ENV CMAKE_ARGS="-DGGML_NATIVE=OFF"
RUN pip install --no-cache-dir -r requirements-full.txt \
    && apt-get purge -y --auto-remove build-essential cmake git \
    && rm -rf /var/lib/apt/lists/*

USER loyalty
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# ── stub (DERNIER STAGE = défaut si --target omis) ───────────────────────────
FROM base AS stub

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

USER loyalty
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
