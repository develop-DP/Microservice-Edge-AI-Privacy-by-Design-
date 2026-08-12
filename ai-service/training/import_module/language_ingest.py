"""Import du pipeline/datasets langues (zip) → JSONL d'entraînement + chunks RAG.

Réutilise `training.build_dataset` (helpers ChatML, pools de style, lecture
parquet) pour NE PAS dupliquer la logique de génération. Chaque extrait est
filtré Zero-PII + anti-vulgarité via `app.services.language_style`.
"""

from __future__ import annotations

import json
import logging
import random
import shutil
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from app.services.language_style import (
    guideline_for,
    is_corpus_snippet_safe,
    normalize_lang,
)

from . import pii
from .detect import normalize
from .readers import iter_text_records, iter_zip_text_members, list_zip_entries

logger = logging.getLogger(__name__)

# Import paresseux des helpers du builder (évite coût si non utilisé).
_bd = None


def _builder():
    global _bd
    if _bd is None:
        from training import build_dataset as bd

        _bd = bd
    return _bd


def _guess_lang(text: str, path_hint: str = "") -> str:
    hint = normalize(path_hint)
    for lang in ("camfranglais", "pidgin", "fr", "en"):
        if lang in hint:
            return lang
    return _builder()._guess_lang_from_text(text)  # noqa: SLF001


def _snippet_to_example(raw: str, lang: str, rng: random.Random) -> dict:
    bd = _builder()
    pool = bd._STYLE_SMS_POOL.get(lang) or bd._STYLE_SMS_POOL["camfranglais"]  # noqa: SLF001
    assistant = rng.choice(pool)
    sector = rng.choice(bd._SECTORS)  # noqa: SLF001
    tone = rng.choice(bd._TONES)  # noqa: SLF001
    score = round(rng.uniform(0.4, 0.95), 2)
    return {
        "messages": [
            {"role": "system", "content": bd._system_for(lang)},  # noqa: SLF001
            {
                "role": "user",
                "content": (
                    f"Inspire-toi de ce style oral (ne le copie pas brut):\n"
                    f"« {raw[:140]} »\n"
                    + bd._user_prompt(sector, lang, tone, score)  # noqa: SLF001
                ),
            },
            {"role": "assistant", "content": assistant},
        ],
        "meta": {
            "sector": sector,
            "language": lang,
            "tone": tone,
            "source": "import_language",
        },
    }


@dataclass
class LanguageResult:
    examples: list[dict] = field(default_factory=list)
    rag_chunks: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    members_read: int = 0
    snippets_seen: int = 0
    snippets_kept: int = 0
    parquet_examples: int = 0
    lang_counts: dict = field(default_factory=dict)


def _extract_text_snippets(record: dict) -> list[str]:
    """Extrait les valeurs texte d'un enregistrement (colonnes multiples OK)."""
    bd = _builder()
    texts = bd._extract_texts_from_row(record)  # noqa: SLF001
    return [t for t in texts if isinstance(t, str) and t.strip()]


def build_language_artifacts(path: Path, seed: int = 42, max_examples: int = 2000) -> LanguageResult:
    result = LanguageResult()
    rng = random.Random(seed)
    seen: set[str] = set()
    lang_counter: dict[str, int] = {}

    # 1) membres texte (txt/csv/json/jsonl) → exemples + chunks
    for member_name, text in iter_zip_text_members(path):
        result.members_read += 1
        for record in iter_text_records(member_name, text):
            explicit_lang = record.get("language")
            for raw in _extract_text_snippets(record):
                result.snippets_seen += 1
                raw = raw.strip()
                if not is_corpus_snippet_safe(raw):
                    continue
                key = raw.lower()
                if key in seen:
                    continue
                seen.add(key)
                result.snippets_kept += 1

                lang = (
                    normalize_lang(str(explicit_lang))
                    if explicit_lang
                    else _guess_lang(raw, member_name)
                )
                lang_counter[lang] = lang_counter.get(lang, 0) + 1

                if len(result.examples) < max_examples:
                    result.examples.append(_snippet_to_example(raw, lang, rng))

                # chunk RAG style (langue-taggé)
                result.rag_chunks.append(
                    {
                        "text": f"Exemple style {lang}: {raw[:160]}",
                        "sector": "*",
                        "kind": "style_example",
                        "language": lang,
                    }
                )

    # 2) parquet éventuels dans le zip → réutilise build_dataset.examples_from_parquet
    parquet_examples = _parquet_examples_from_zip(path, rng, max_examples)
    if parquet_examples:
        result.parquet_examples = len(parquet_examples)
        remaining = max_examples - len(result.examples)
        if remaining > 0:
            result.examples.extend(parquet_examples[:remaining])

    result.lang_counts = lang_counter
    if not result.examples:
        result.warnings.append(
            "Aucun exemple d'entraînement produit (aucun extrait sûr trouvé)."
        )
    return result


def _parquet_examples_from_zip(
    path: Path, rng: random.Random, max_examples: int
) -> list[dict]:
    """Extrait le zip en dossier temporaire et convertit les .parquet trouvés."""
    import zipfile

    try:
        with zipfile.ZipFile(path) as zf:
            has_parquet = any(n.lower().endswith(".parquet") for n in zf.namelist())
    except Exception as exc:  # noqa: BLE001
        logger.warning("Zip illisible pour parquet: %s", exc)
        return []
    if not has_parquet:
        return []

    bd = _builder()
    tmp = Path(tempfile.mkdtemp(prefix="edgeai_lang_"))
    examples: list[dict] = []
    try:
        with zipfile.ZipFile(path) as zf:
            zf.extractall(tmp)
        for pq in tmp.rglob("*.parquet"):
            try:
                examples.extend(
                    bd.examples_from_parquet(pq, rng, max_rows=min(400, max_examples))
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning("Parquet %s ignoré: %s", pq.name, exc)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return examples


def import_language(
    path: Path, out_dir: Path, seed: int = 42, val_ratio: float = 0.1
) -> dict:
    entries = list_zip_entries(path)
    result = build_language_artifacts(path, seed=seed)

    train_dir = out_dir / "training"
    train_dir.mkdir(parents=True, exist_ok=True)
    jsonl_path = train_dir / "imported_language.jsonl"

    # écrit train + val via le writer du builder (cohérence de format)
    bd = _builder()
    if result.examples:
        n_train, n_val = bd.write_jsonl(result.examples, jsonl_path, val_ratio=val_ratio)
    else:
        jsonl_path.write_text("", encoding="utf-8")
        n_train = n_val = 0

    # chunks RAG style → dossier rag (fichier séparé de la base de connaissances)
    rag_dir = out_dir / "rag"
    rag_dir.mkdir(parents=True, exist_ok=True)
    rag_chunks_path = rag_dir / "imported_language_chunks.json"
    rag_chunks_path.write_text(
        json.dumps(result.rag_chunks, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    return {
        "status": "ok",
        "source": str(path),
        "zip_entries": len(entries),
        "text_members_read": result.members_read,
        "snippets_seen": result.snippets_seen,
        "snippets_kept": result.snippets_kept,
        "parquet_examples": result.parquet_examples,
        "examples_total": len(result.examples),
        "train": n_train,
        "val": n_val,
        "language_counts": result.lang_counts,
        "rag_style_chunks": len(result.rag_chunks),
        "warnings": result.warnings,
        "outputs": {
            "training_jsonl": str(jsonl_path),
            "rag_chunks": str(rag_chunks_path),
        },
    }
