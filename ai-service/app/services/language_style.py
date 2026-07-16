"""Règles de ton multilingues + filtre vulgarité pour SMS fidélité Zero-PII.

Sources: ai-service/langues (Wikipédia Camfranglais, Piebop, CMLF 2016).
"""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

_KNOWN_LANGS = frozenset({"fr", "en", "camfranglais", "pidgin"})

# Termes exclus (sous-chaîne OK car assez distinctifs)
_VULGAR_TERMS = frozenset(
    {
        "baiser",
        "niass",
        "mbinda",
        "tchouker",
        "avort",
        "mouna",
        "caca",
        "poussi",
        "fille facile",
        "draguer",
        "drogue",
        "banga",
        "njap",
        "kobolo",
        "pédé",
        "ndepso",
        "tchèlè",
        "double sim",
        "faire l'amour",
        "kinkonser",
        "framponner",
        "ntouma",
        "fesses",
        "bobis",
        "seins",
        "prostitu",
        "mbock",
        "chat mort",
        "vendeuse de piment",
        "insulte",
        "sissiah",
        "wishman",
        "fuck",
        "shit",
        "bitch",
        "pute",
        "salope",
        "encul",
        "nique",
        "porn",
    }
)

# Mots courts : frontières de mot uniquement (évite banking⊂nak, info⊂fom)
_VULGAR_SHORT = frozenset({"nak", "fom", "lass", "thra", "kosh", "basta", "motto", "lèss"})

_LANG_GUIDELINES: dict[str, str] = {
    "fr": (
        "Français standard, poli et clair. SMS court. "
        "Pas de slang vulgaire."
    ),
    "en": (
        "Clear polite English. Short SMS. No slang abuse or vulgarity."
    ),
    "camfranglais": (
        "Camfranglais (mboa): mélange FR+EN+pidgin urbain camerounais. "
        "Marqueurs OK: go, dey, weh, fit, soft, wack, bro, afta, nkap, bolot, comot, maata, yo. "
        "Distinct du pidgin-english. "
        "INTERDIT: vulgarité, sexualité, drogue, insultes, slurs."
    ),
    "pidgin": (
        "Cameroon Pidgin English (base anglaise). "
        "Marqueurs OK: dey, abeg, fit, soft, don, am, make. "
        "Pas de mélange camfranglais excessif. "
        "INTERDIT: vulgarité, sexualité, drogue, insultes."
    ),
}


def normalize_lang(language_code: str | None) -> str:
    if not language_code:
        return "fr"
    code = language_code.strip().lower()
    return code if code in _KNOWN_LANGS else "fr"


def guideline_for(language_code: str | None) -> str:
    lang = normalize_lang(language_code)
    return _LANG_GUIDELINES[lang]


def contains_vulgarity(text: str | None) -> bool:
    if not text or not text.strip():
        return False
    lower = text.lower()
    for term in _VULGAR_TERMS:
        if term in lower:
            return True
    for term in _VULGAR_SHORT:
        if re.search(rf"\b{re.escape(term)}\b", lower):
            return True
    return False


@lru_cache(maxsize=1)
def load_glossary() -> dict:
    path = Path(__file__).resolve().parents[2] / "data" / "camfranglais_glossary.json"
    if not path.is_file():
        return {}
    import json

    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return {}


def glossary_rag_chunks() -> list[dict]:
    """Chunks RAG: notes de style + entrées safe + exemples."""
    data = load_glossary()
    chunks: list[dict] = []
    if not data:
        return chunks

    for note in data.get("style_notes") or []:
        chunks.append(
            {
                "text": note,
                "sector": "*",
                "kind": "style",
                "language": "camfranglais",
            }
        )

    distinction = data.get("distinction") or {}
    if distinction.get("camfranglais"):
        chunks.append(
            {
                "text": f"Distinction: {distinction['camfranglais']}",
                "sector": "*",
                "kind": "style",
                "language": "camfranglais",
            }
        )
    if distinction.get("pidgin"):
        chunks.append(
            {
                "text": f"Distinction: {distinction['pidgin']}",
                "sector": "*",
                "kind": "style",
                "language": "pidgin",
            }
        )

    for entry in data.get("entries") or []:
        if not entry.get("sms_safe", True):
            continue
        fr = (entry.get("fr") or "").strip()
        forms = [f.strip() for f in (entry.get("forms") or []) if f and f.strip()]
        if not fr or not forms:
            continue
        text = f"Lexique camfranglais: {fr} → {', '.join(forms)}"
        if contains_vulgarity(text):
            continue
        chunks.append(
            {
                "text": text,
                "sector": "*",
                "kind": "glossary",
                "language": "camfranglais",
            }
        )

    for ex in data.get("style_examples") or []:
        if contains_vulgarity(ex):
            continue
        chunks.append(
            {
                "text": f"Exemple style: {ex}",
                "sector": "*",
                "kind": "style_example",
                "language": "camfranglais",
            }
        )

    return chunks


def is_corpus_snippet_safe(text: str, max_len: int = 180) -> bool:
    """Filtre un extrait corpus pour ingestion training/RAG."""
    t = (text or "").strip()
    if len(t) < 8 or len(t) > max_len:
        return False
    if contains_vulgarity(t):
        return False
    if re.search(r"\+237|\b\d{9}\b|@", t):
        return False
    if re.search(r"\b[A-Z][a-z]+\s[A-Z][a-z]+\b", t):
        return False
    return True
