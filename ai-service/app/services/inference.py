"""Inférence GGUF (llama-cpp) avec fallback stub Zero-PII si modèle absent."""

from __future__ import annotations

import logging
import os
import time
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_llm = None
_load_attempted = False
_stub_mode = True


def model_file_exists() -> bool:
    path = Path(settings.model_path)
    return path.is_file() and path.stat().st_size > 0


def is_stub_mode() -> bool:
    return _stub_mode or settings.stub_mode_force


def is_model_loaded() -> bool:
    return _llm is not None


def _stub_generate(prompt: str) -> dict:
    """Template Zero-PII déterministe quand le GGUF n'est pas disponible."""
    lower = prompt.lower()
    if "health" in lower or "santé" in lower or "sante" in lower:
        text = (
            "[CIVILITE], pensez à votre bien-être : vos [SOLDE_POINTS] points "
            "sont prêts chez [NOM_SECTEUR]."
        )
    elif "transport" in lower:
        text = (
            "[CIVILITE], vos [SOLDE_POINTS] points couvrent votre prochain trajet "
            "avec [NOM_SECTEUR]!"
        )
    elif "festive" in lower or "fête" in lower or "fete" in lower:
        text = (
            "[CIVILITE], c'est le moment : utilisez vos [SOLDE_POINTS] points "
            "chez [NOM_SECTEUR]!"
        )
    else:
        text = (
            "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez "
            "[NOM_SECTEUR]. Profitez-en!"
        )
    tokens = max(1, len(text.split()))
    return {"text": text, "tokens_used": tokens, "inference_ms": 1, "stub": True}


def get_llm():
    """Charge le modèle GGUF à la demande. Retourne None en mode stub."""
    global _llm, _load_attempted, _stub_mode

    if settings.stub_mode_force:
        _stub_mode = True
        return None

    if _llm is not None:
        return _llm

    if _load_attempted:
        return None

    _load_attempted = True

    if not model_file_exists():
        logger.warning(
            "GGUF introuvable à %s — mode stub Zero-PII actif. "
            "Placez un fichier .gguf et redémarrez (voir README).",
            settings.model_path,
        )
        _stub_mode = True
        return None

    try:
        from llama_cpp import Llama  # type: ignore
    except ImportError:
        logger.warning(
            "llama-cpp-python non installé — mode stub. "
            "pip install llama-cpp-python pour activer le GGUF."
        )
        _stub_mode = True
        return None

    try:
        logger.info("Chargement du modèle GGUF: %s", settings.model_path)
        _llm = Llama(
            model_path=settings.model_path,
            n_ctx=settings.model_n_ctx,
            n_threads=settings.model_n_threads,
            n_gpu_layers=settings.model_n_gpu_layers,
            verbose=False,
        )
        _stub_mode = False
        logger.info("Modèle chargé avec succès")
        return _llm
    except Exception as exc:  # noqa: BLE001
        logger.error("Échec chargement GGUF: %s — mode stub", exc)
        _stub_mode = True
        return None


def generate(prompt: str, max_tokens: int = 200, temperature: float = 0.2) -> dict:
    llm = get_llm()
    if llm is None:
        result = _stub_generate(prompt)
        return {
            "text": result["text"],
            "tokens_used": result["tokens_used"],
            "inference_ms": result["inference_ms"],
        }

    t0 = time.monotonic_ns()
    output = llm(
        prompt,
        max_tokens=max_tokens,
        temperature=temperature,
        stop=["</s>", "[INST]", "<|im_end|>", "<|endoftext|>"],
        echo=False,
    )
    elapsed_ms = int((time.monotonic_ns() - t0) // 1_000_000)
    text = output["choices"][0]["text"].strip()
    tokens_used = int(output.get("usage", {}).get("completion_tokens", len(text.split())))
    return {"text": text, "tokens_used": tokens_used, "inference_ms": elapsed_ms}


def build_chat_prompt(messages: list[dict], rag_context: str = "") -> str:
    parts: list[str] = []
    if rag_context:
        parts.append(
            "Contexte culturel (RAG, Zero-PII):\n"
            + rag_context
            + "\n\nRespecte strictement les placeholders "
            "[CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]. "
            "N'invente aucune donnée personnelle.\n"
        )
    for msg in messages:
        role = msg.get("role", "user")
        content = msg.get("content", "")
        parts.append(f"<|{role}|>\n{content}")
    parts.append("<|assistant|>\n")
    return "\n".join(parts)


# Warm-up flag utilisé par health
def warmup_status() -> dict:
    exists = model_file_exists()
    return {
        "model_path": settings.model_path,
        "model_file_exists": exists,
        "stub_mode": is_stub_mode(),
        "model_loaded": is_model_loaded(),
        "cwd": os.getcwd(),
    }
