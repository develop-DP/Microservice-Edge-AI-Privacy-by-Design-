"""RAG léger sur lexique culturel embarqué (+ Qdrant optionnel)."""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_chunks: list[dict] | None = None


def _load_lexicon_chunks() -> list[dict]:
    global _chunks
    if _chunks is not None:
        return _chunks

    path = Path(settings.lexicon_path)
    chunks: list[dict] = []
    if not path.is_file():
        logger.warning("Lexique RAG introuvable: %s", path)
        _chunks = []
        return _chunks

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        logger.error("Lecture lexique échouée: %s", exc)
        _chunks = []
        return _chunks

    for sector, payload in (data.get("sectors") or {}).items():
        for phrase in payload.get("incentive_phrases") or []:
            chunks.append(
                {
                    "text": phrase,
                    "sector": sector.upper(),
                    "kind": "incentive",
                }
            )

    for tone, phrase in (data.get("tones") or {}).items():
        chunks.append({"text": f"[{tone}] {phrase}", "sector": "*", "kind": "tone"})

    for key, phrase in (data.get("greetings") or {}).items():
        chunks.append({"text": f"{key}: {phrase}", "sector": "*", "kind": "greeting"})

    for event, meta in (data.get("calendar_modifiers") or {}).items():
        chunks.append(
            {
                "text": f"Événement {event}: tone={meta.get('preferred_tone')} "
                f"boost={meta.get('liquidity_boost')}",
                "sector": "*",
                "kind": "calendar",
            }
        )

    _chunks = chunks
    logger.info("RAG lexique chargé: %d chunks", len(chunks))
    return _chunks


def _score(chunk: dict, query: str, sector: str, language_code: str) -> float:
    text = chunk["text"].lower()
    q = query.lower()
    score = 0.0
    for token in re.findall(r"[a-zA-Zàâäéèêëïîôùûüç0-9_]+", q):
        if len(token) < 3:
            continue
        if token in text:
            score += 1.0
    if chunk["sector"] == sector.upper():
        score += 2.5
    if language_code and language_code.lower() in text:
        score += 1.5
    if chunk["kind"] == "incentive" and sector.upper() == chunk["sector"]:
        score += 1.0
    return score


def query_local(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    chunks = _load_lexicon_chunks()
    if not chunks:
        return []
    ranked = sorted(
        chunks,
        key=lambda c: _score(c, text, sector, language_code),
        reverse=True,
    )
    selected = [c["text"] for c in ranked[: max(1, top_k)] if _score(c, text, sector, language_code) > 0]
    if not selected:
        # Fallback: phrases du secteur
        selected = [c["text"] for c in chunks if c["sector"] == sector.upper()][:top_k]
    return selected[:top_k]


def query_qdrant(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    if not settings.qdrant_enabled:
        return []
    try:
        from llama_index.core import StorageContext, VectorStoreIndex
        from llama_index.embeddings.huggingface import HuggingFaceEmbedding
        from llama_index.vector_stores.qdrant import QdrantVectorStore
        from qdrant_client import QdrantClient
    except ImportError:
        logger.warning("Dépendances Qdrant/LlamaIndex absentes — RAG local uniquement")
        return []

    try:
        client = QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
        vector_store = QdrantVectorStore(
            client=client,
            collection_name=settings.qdrant_collection,
        )
        embed_model = HuggingFaceEmbedding(model_name=settings.embedding_model)
        storage_context = StorageContext.from_defaults(vector_store=vector_store)
        index = VectorStoreIndex.from_vector_store(
            vector_store,
            storage_context=storage_context,
            embed_model=embed_model,
        )
        retriever = index.as_retriever(similarity_top_k=top_k)
        enriched = f"sector:{sector} language:{language_code} {text}"
        nodes = retriever.retrieve(enriched)
        return [node.get_content() for node in nodes]
    except Exception as exc:  # noqa: BLE001
        logger.error("RAG Qdrant échoué: %s", exc)
        return []


def query(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    if settings.qdrant_enabled:
        remote = query_qdrant(text, sector, language_code, top_k)
        if remote:
            return remote
    return query_local(text, sector, language_code, top_k)


def is_connected() -> bool:
    if not settings.qdrant_enabled:
        return bool(_load_lexicon_chunks())
    try:
        from qdrant_client import QdrantClient

        QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port).get_collections()
        return True
    except Exception:
        return False


def backend_name() -> str:
    if settings.qdrant_enabled and is_connected():
        return "qdrant"
    return "lexicon-local"
