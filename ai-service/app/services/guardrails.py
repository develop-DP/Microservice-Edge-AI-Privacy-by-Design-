"""Guardrails Zero-PII — alignés sur Java GuardrailService / application.properties
(guardrail.pii-pattern : CNI 9 chiffres, Nom Prénom, +237, email).
+ filtre vulgarité / ton SMS (language_style).
"""

from __future__ import annotations

import logging
import re

from app.services.language_style import contains_vulgarity

logger = logging.getLogger(__name__)

# Per-alternative \b: a leading \b before '+' never matches (+ is non-word).
_PII_PATTERN = re.compile(
    r"("
    r"\b\d{9}\b"
    r"|\+237\d{9}\b"
    r"|\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b"
    r")"
)
_PII_NAME_PATTERN = re.compile(r"\b([A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ][a-zàâäéèêëîïôöùûüç]+)\s([A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ][a-zàâäéèêëîïôöùûüç]+)\b")
_CIVILITY_TITLES = {
    "monsieur", "madame", "mademoiselle", "mme", "mlle", "mr", "mrs", "sir", "dr", "docteur"
}
_GREETING_PREFIXES = {"bonjour", "bonsoir", "salut", "cher", "chere", "chère", "dear", "hello", "hi"}
# Faux positifs FR courants (« En Cameroun », « Au village », …)
_NAME_FALSE_POS_FIRST = frozenset({
    "en", "au", "aux", "le", "la", "les", "du", "de", "des", "un", "une",
    "ce", "cet", "cette", "ces", "pour", "sur", "par", "avec", "dans", "chez",
    "sans", "sous", "vers", "entre", "notre", "votre", "leur", "mon", "ton",
    "son", "ma", "ta", "sa", "mes", "tes", "ses", "nos", "vos", "pendant",
    "après", "apres", "avant", "selon", "via", "the", "a", "an", "to", "of",
    "in", "on", "at", "from", "by", "for", "with", "about", "quel", "quelle",
    "quels", "quelles", "tout", "toute", "tous", "toutes", "chaque", "autre",
    "même", "meme", "très", "tres", "plus", "moins", "aussi", "encore",
})
_FORBIDDEN_MEDICAL = [
    "diagnostic",
    "prescription",
    "posologie",
    "traitement",
    "pathologie",
    "cancer",
    "diabète",
    "diabete",
    "vih",
    "prescri",
    "médicament",
    "medicament",
]
_REQUIRED_VARS = ["[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]"]
_FALLBACK = (
    "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!"
)
_FALLBACK_CONSEIL = (
    "Adoptez un ton sobre et respectueux, sans urgence commerciale. "
    "Exemple : [CIVILITE], nous restons disponibles — vos [SOLDE_POINTS] points "
    "sont en sécurité chez [NOM_SECTEUR], sans aucune pression."
)
_UNKNOWN_BRACKET = re.compile(
    r"\[(?!CIVILITE|SOLDE_POINTS|NOM_SECTEUR)[^\]]+\]"
)
_SAFE_EXAMPLE = (
    "[CIVILITE], nous restons à vos côtés — vos [SOLDE_POINTS] points restent "
    "disponibles chez [NOM_SECTEUR], sans aucune pression."
)


def _sanitize_conseil(text: str) -> str:
    """Nettoie un conseil GGUF sans écraser tout le texte (préserve la température)."""
    out = _UNKNOWN_BRACKET.sub("un proche", text)
    # Si placeholders partiels → retirer les phrases qui les portent, puis exemple propre
    if any(v in out for v in _REQUIRED_VARS):
        missing = [var for var in _REQUIRED_VARS if var not in out]
        if missing:
            parts = re.split(r"(?<=[.!?])\s+", out.strip())
            kept = [p for p in parts if not any(v in p for v in _REQUIRED_VARS)]
            advice = " ".join(kept).strip()
            if not advice:
                advice = (
                    "Adoptez un ton sobre et respectueux, sans urgence commerciale."
                )
            out = f"{advice} Exemple : {_SAFE_EXAMPLE}"
    return out.strip()


def validate(template: str | None, *, response_mode: str = "sms") -> tuple[str, bool]:
    """
    Returns (validated_template, was_blocked).
    was_blocked=True means guardrail intervened.

    En mode ``conseil``, on sanitize (placeholders inconnus / incomplets) au lieu
    de tout remplacer par le même fallback — sinon la température n'a aucun effet.
    """
    mode = (response_mode or "sms").strip().lower()
    fallback = _FALLBACK_CONSEIL if mode == "conseil" else _FALLBACK

    if not template or not template.strip():
        return fallback, True

    text = template
    if mode == "conseil":
        text = _sanitize_conseil(text)

    if _PII_PATTERN.search(text):
        logger.warning("Guardrail: PII detected — blocked")
        return fallback, True

    for match in _PII_NAME_PATTERN.finditer(text):
        first, second = match.group(1), match.group(2)
        first_lower = first.lower()
        second_lower = second.lower()
        if first_lower in _NAME_FALSE_POS_FIRST:
            continue
        if len(first) <= 2:
            continue
        # Ex: "Bonjour Monsieur" / "Dear Madam" => civilité acceptable, pas un nom.
        if (first_lower in _GREETING_PREFIXES and second_lower in _CIVILITY_TITLES) or (
            first_lower in _CIVILITY_TITLES and second_lower in _CIVILITY_TITLES
        ):
            continue
        if first.isupper() or second.isupper():
            continue
        logger.warning("Guardrail: possible full name detected '%s' — blocked", match.group(0))
        return fallback, True

    if mode != "conseil" and _UNKNOWN_BRACKET.search(text):
        logger.warning("Guardrail: unknown bracket token — blocked")
        return fallback, True

    if contains_vulgarity(text):
        logger.warning("Guardrail: vulgar / unsafe tone — blocked")
        return fallback, True

    lower = text.lower()
    for term in _FORBIDDEN_MEDICAL:
        if term in lower:
            logger.warning("Guardrail: forbidden medical term '%s' — blocked", term)
            return fallback, True

    if mode != "conseil":
        missing = [var for var in _REQUIRED_VARS if var not in text]
        if missing:
            logger.warning("Guardrail: missing template variables %s — fallback", missing)
            return fallback, True

    # Sanitization conseil ≠ blocage (le texte varie encore avec la température)
    was_blocked = False
    if mode == "conseil" and text != template.strip():
        logger.info("Guardrail conseil: sanitized output (placeholders / brackets)")
    return text, was_blocked
