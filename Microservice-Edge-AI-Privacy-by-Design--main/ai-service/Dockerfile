# ── Stage 1 : Build ──────────────────────────────────────────────────────────
FROM python:3.12-slim AS builder
WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake git && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ── Stage 2 : Runtime ─────────────────────────────────────────────────────────
FROM python:3.12-slim
WORKDIR /app

RUN addgroup --system loyalty && adduser --system --ingroup loyalty loyalty
USER loyalty

COPY --from=builder /install /usr/local
COPY app/ app/

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
