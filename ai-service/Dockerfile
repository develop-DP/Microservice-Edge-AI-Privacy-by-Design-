# LoyaltySwitch AI Service
#
# Targets:
#   stub (défaut) — image légère, mode stub Zero-PII si pas de .gguf / pas de llama-cpp
#   gguf          — Debian + llama-cpp compilé (glibc) + qdrant-client (sans torch)
#
# Build:
#   docker build -t loyalty-ai --target stub .
#   docker build -t loyalty-ai --target gguf .

FROM python:3.12-slim AS base

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY app/ app/
COPY data/ data/
COPY models/propensity_logreg.json models/propensity_logreg.json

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

# ── gguf : Debian + compilation llama-cpp (glibc native) — SANS torch ────────
# Les wheels GitHub "linux_x86_64" sont musl (Alpine) → incompatibles Debian.
# On compile llama-cpp-python (~15-25 min au 1er build, fiable sur glibc).
# requirements-gguf-host.txt = requirements.txt + llama-cpp-python uniquement.
# sentence-transformers/torch ne sont PAS installés ici (>2GB inutiles pour GGUF CPU).
FROM base AS gguf

COPY requirements.txt requirements-gguf-host.txt ./

ENV CMAKE_ARGS="-DGGML_NATIVE=OFF -DCMAKE_BUILD_TYPE=Release" \
    PIP_DEFAULT_TIMEOUT=600 \
    PIP_RETRIES=10

RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        cmake \
        git \
        libgomp1 \
    && pip install --no-cache-dir --default-timeout=600 --retries=10 \
        -r requirements.txt \
    && pip install --no-cache-dir --default-timeout=600 --retries=10 \
        --no-binary=llama-cpp-python \
        "llama-cpp-python==0.3.19" \
    && python -c "from llama_cpp import Llama; print('llama-cpp OK')" \
    && apt-get purge -y build-essential cmake git \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/* /root/.cache

USER loyalty
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# ── stub (DERNIER STAGE = défaut si --target omis) ───────────────────────────
FROM base AS stub

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

USER loyalty
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
