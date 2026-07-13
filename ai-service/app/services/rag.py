"""RAG léger sur lexique culturel embarqué (+ Qdrant optionnel avec embeddings)."""

from __future__ import annotations

import hashlib
import json
import logging
import math
import re
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_chunks: list[dict] | None = None
_EMBED_DIM = 64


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
        selected = [c["text"] for c in chunks if c["sector"] == sector.upper()][:top_k]
    return selected[:top_k]


def embed_text(text: str, dim: int = _EMBED_DIM) -> list[float]:
    """
    Embedding déterministe léger (hash de tokens) — MVP offline sans HuggingFace.
    Suffisant pour démo Qdrant ; image `gguf` peut brancher BGE via LlamaIndex.
    """
    vec = [0.0] * dim
    tokens = re.findall(r"[a-zA-Zàâäéèêëïîôùûüç0-9_]+", text.lower())
    if not tokens:
        tokens = ["empty"]
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        for i in range(dim):
            # octet cyclique → [-1, 1]
            vec[i] += (digest[i % len(digest)] / 127.5) - 1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def _qdrant_client():
    from qdrant_client import QdrantClient

    return QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)


def ensure_qdrant_index() -> int:
    """
    Crée la collection et indexe le lexique culturel (embeddings hash).
    Appelé au démarrage si QDRANT_ENABLED=true.
    Retourne le nombre de points upsertés (0 si désactivé / erreur).
    """
    if not settings.qdrant_enabled:
        return 0
    try:
        from qdrant_client.http import models as qm
    except ImportError:
        logger.warning(
            "qdrant-client absent — installez requirements.txt (ou image gguf). "
            "RAG reste en lexicon-local."
        )
        return 0

    chunks = _load_lexicon_chunks()
    if not chunks:
        return 0

    collection = settings.qdrant_collection
    try:
        client = _qdrant_client()
        names = {c.name for c in client.get_collections().collections}
        if collection not in names:
            client.create_collection(
                collection_name=collection,
                vectors_config=qm.VectorParams(size=_EMBED_DIM, distance=qm.Distance.COSINE),
            )
            logger.info("Collection Qdrant créée: %s (dim=%d)", collection, _EMBED_DIM)

        points = []
        for i, chunk in enumerate(chunks):
            payload = {
                "text": chunk["text"],
                "sector": chunk["sector"],
                "kind": chunk["kind"],
            }
            enriched = f"sector:{chunk['sector']} {chunk['text']}"
            points.append(
                qm.PointStruct(
                    id=i,
                    vector=embed_text(enriched),
                    payload=payload,
                )
            )
        client.upsert(collection_name=collection, points=points)
        logger.info("Qdrant indexé: %d chunks → %s", len(points), collection)
        return len(points)
    except Exception as exc:  # noqa: BLE001
        logger.error("Indexation Qdrant échouée: %s — fallback lexicon-local", exc)
        return 0


def query_qdrant(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    if not settings.qdrant_enabled:
        return []

    # Chemin LlamaIndex + HuggingFace (image gguf / requirements-full) si dispo
    llama_hits = _query_qdrant_llamaindex(text, sector, language_code, top_k)
    if llama_hits:
        return llama_hits

    # Chemin embeddings hash (toujours si qdrant-client présent)
    try:
        client = _qdrant_client()
        enriched = f"sector:{sector} language:{language_code} {text}"
        hits = client.search(
            collection_name=settings.qdrant_collection,
            query_vector=embed_text(enriched),
            limit=max(1, top_k),
            with_payload=True,
        )
        results: list[str] = []
        for hit in hits:
            payload = hit.payload or {}
            t = payload.get("text")
            if t:
                results.append(str(t))
        return results
    except Exception as exc:  # noqa: BLE001
        logger.error("RAG Qdrant (hash) échoué: %s", exc)
        return []


def _query_qdrant_llamaindex(
    text: str, sector: str, language_code: str, top_k: int
) -> list[str]:
    try:
        from llama_index.core import StorageContext, VectorStoreIndex
        from llama_index.embeddings.huggingface import HuggingFaceEmbedding
        from llama_index.vector_stores.qdrant import QdrantVectorStore
        from qdrant_client import QdrantClient
    except ImportError:
        return []

    try:
        client = QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
        # Ne pas forcer LlamaIndex si la collection utilise nos vecteurs hash (dim 64)
        info = client.get_collection(settings.qdrant_collection)
        size = getattr(getattr(info, "config", None), "params", None)
        vector_size = None
        if size is not None and hasattr(size, "vectors"):
            vectors = size.vectors
            vector_size = getattr(vectors, "size", None)
        if vector_size is not None and vector_size != 1024 and vector_size != 768:
            # Collection MVP hash — laisser le chemin hash
            return []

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
        logger.debug("LlamaIndex Qdrant non utilisé: %s", exc)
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
        _qdrant_client().get_collections()
        return True
    except Exception:
        return False


def backend_name() -> str:
    if settings.qdrant_enabled and is_connected():
        return "qdrant"
    return "lexicon-local"
