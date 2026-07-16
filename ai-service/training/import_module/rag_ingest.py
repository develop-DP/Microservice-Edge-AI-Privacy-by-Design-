"""Import de la base de connaissances (zip) → chunks RAG Zero-PII.

Sortie : liste de chunks au format interne EdgeAI
`{text, sector, kind, language}` — identique à celui produit par
`app.services.language_style.glossary_rag_chunks` et consommé par
`app.services.rag`. L'ingestion Qdrant est optionnelle (batch, hors ligne).
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path

from app.services.language_style import normalize_lang

from . import pii
from .detect import normalize
from .readers import iter_text_records, iter_zip_text_members, list_zip_entries

logger = logging.getLogger(__name__)

_MIN_CHUNK = 24
_MAX_CHUNK = 480
_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")
_PARA_SPLIT = re.compile(r"\n\s*\n")


def _guess_lang(text: str, path_hint: str = "") -> str:
    """Devine la langue via chemin (fr/en/camfranglais/pidgin) puis heuristique."""
    hint = normalize(path_hint)
    for lang in ("camfranglais", "pidgin", "fr", "en"):
        if lang in hint:
            return lang
    # Réutilise l'heuristique du builder de dataset si disponible
    try:
        from training.build_dataset import _guess_lang_from_text

        return _guess_lang_from_text(text)
    except Exception:  # noqa: BLE001
        return "fr"


def _guess_sector(path_hint: str) -> str:
    sector = pii.map_sector(path_hint)
    return sector or "*"


def chunk_text(text: str) -> list[str]:
    """Découpe en passages de longueur RAG raisonnable (paragraphes → phrases)."""
    chunks: list[str] = []
    for para in _PARA_SPLIT.split(text):
        para = para.strip()
        if not para:
            continue
        if len(para) <= _MAX_CHUNK:
            chunks.append(para)
            continue
        # paragraphe trop long → regroupe des phrases
        buf = ""
        for sent in _SENT_SPLIT.split(para):
            sent = sent.strip()
            if not sent:
                continue
            if len(buf) + len(sent) + 1 <= _MAX_CHUNK:
                buf = f"{buf} {sent}".strip()
            else:
                if buf:
                    chunks.append(buf)
                buf = sent[:_MAX_CHUNK]
        if buf:
            chunks.append(buf)
    return chunks


@dataclass
class RagResult:
    chunks: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    members_read: int = 0
    raw_passages: int = 0
    rejected_vulgar: int = 0
    redacted_contact: int = 0
    name_bigram_flags: int = 0


def build_chunks(path: Path, strict_pii: bool = False) -> RagResult:
    result = RagResult()
    seen: set[str] = set()

    for member_name, text in iter_zip_text_members(path):
        result.members_read += 1
        for record in iter_text_records(member_name, text):
            raw_text = record.get("text")
            if raw_text is None:
                # concatène les valeurs texte du record structuré
                raw_text = " ".join(
                    str(v) for v in record.values() if isinstance(v, str) and v.strip()
                )
            raw_text = str(raw_text or "").strip()
            if not raw_text:
                continue

            sector_hint = record.get("sector") or member_name
            lang_hint = record.get("language") or member_name

            for passage in chunk_text(raw_text):
                result.raw_passages += 1
                if len(passage) < _MIN_CHUNK:
                    continue
                if pii.contains_vulgarity(passage):
                    result.rejected_vulgar += 1
                    continue

                cleaned = passage
                if pii.contains_contact_pii(cleaned):
                    cleaned = pii.redact_contact_pii(cleaned)
                    result.redacted_contact += 1
                if pii.has_name_bigram(cleaned):
                    result.name_bigram_flags += 1
                    if strict_pii:
                        cleaned = pii.redact_pii(cleaned)

                cleaned = cleaned.strip()
                key = cleaned.lower()
                if not cleaned or key in seen:
                    continue
                seen.add(key)

                sector = (
                    pii.map_sector(record.get("sector"))
                    if record.get("sector")
                    else _guess_sector(str(sector_hint))
                ) or "*"
                language = (
                    normalize_lang(str(record.get("language")))
                    if record.get("language")
                    else _guess_lang(cleaned, str(lang_hint))
                )
                result.chunks.append(
                    {
                        "text": cleaned,
                        "sector": sector,
                        "kind": "rag",
                        "language": language,
                    }
                )

    if not result.chunks:
        result.warnings.append(
            "Aucun chunk RAG produit (zip vide de membres texte, ou tout filtré)."
        )
    return result


def import_rag(path: Path, out_dir: Path, strict_pii: bool = False) -> dict:
    entries = list_zip_entries(path)
    result = build_chunks(path, strict_pii=strict_pii)

    rag_dir = out_dir / "rag"
    rag_dir.mkdir(parents=True, exist_ok=True)
    chunks_path = rag_dir / "imported_rag_chunks.json"
    chunks_path.write_text(
        json.dumps(result.chunks, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    return {
        "status": "ok",
        "source": str(path),
        "zip_entries": len(entries),
        "text_members_read": result.members_read,
        "raw_passages": result.raw_passages,
        "chunks_written": len(result.chunks),
        "rejected_vulgar": result.rejected_vulgar,
        "redacted_contact_pii": result.redacted_contact,
        "name_bigram_flags": result.name_bigram_flags,
        "strict_pii": strict_pii,
        "warnings": result.warnings,
        "output": str(chunks_path),
    }


def ingest_chunks_to_qdrant(chunks_path: Path) -> dict:
    """(Optionnel, batch) upsert des chunks importés dans Qdrant via rag.embed_text.

    Best-effort : nécessite un Qdrant joignable et qdrant-client installé.
    N'est jamais appelé sur le chemin critique d'inférence.
    """
    try:
        from app.config import settings
        from app.services import rag as rag_svc
    except Exception as exc:  # noqa: BLE001
        return {"status": "skipped", "reason": f"import app impossible: {exc}"}

    if not chunks_path.is_file():
        return {"status": "skipped", "reason": "fichier de chunks absent"}
    chunks = json.loads(chunks_path.read_text(encoding="utf-8"))
    if not chunks:
        return {"status": "skipped", "reason": "aucun chunk"}

    try:
        from qdrant_client.http import models as qm

        client = rag_svc._qdrant_client()  # noqa: SLF001
        collection = settings.qdrant_collection
        names = {c.name for c in client.get_collections().collections}
        if collection not in names:
            client.create_collection(
                collection_name=collection,
                vectors_config=qm.VectorParams(
                    size=rag_svc._EMBED_DIM,  # noqa: SLF001
                    distance=qm.Distance.COSINE,
                ),
            )
        base_id = 1_000_000  # évite d'écraser les points du lexique (ids 0..N)
        points = []
        for i, chunk in enumerate(chunks):
            lang = chunk.get("language") or "*"
            enriched = f"sector:{chunk['sector']} language:{lang} {chunk['text']}"
            points.append(
                qm.PointStruct(
                    id=base_id + i,
                    vector=rag_svc.embed_text(enriched),
                    payload={
                        "text": chunk["text"],
                        "sector": chunk["sector"],
                        "kind": chunk.get("kind", "rag"),
                        "language": lang,
                    },
                )
            )
        client.upsert(collection_name=collection, points=points)
        return {"status": "ok", "upserted": len(points), "collection": collection}
    except Exception as exc:  # noqa: BLE001
        return {"status": "error", "reason": str(exc)}
