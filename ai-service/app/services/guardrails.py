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
_PII_NAME_PATTERN = re.compile(r"\b([A-Z][a-z]+)\s([A-Z][a-z]+)\b")
_CIVILITY_TITLES = {
    "monsieur", "madame", "mademoiselle", "mme", "mlle", "mr", "mrs", "sir", "dr", "docteur"
}
_GREETING_PREFIXES = {"bonjour", "bonsoir", "salut", "cher", "chere", "chère", "dear", "hello", "hi"}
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


def validate(template: str | None) -> tuple[str, bool]:
    """
    Returns (validated_template, was_blocked).
    was_blocked=True means guardrail intervened.
    """
    if not template or not template.strip():
        return _FALLBACK, True

    if _PII_PATTERN.search(template):
        logger.warning("Guardrail: PII detected — blocked")
        return _FALLBACK, True

    for match in _PII_NAME_PATTERN.finditer(template):
        first, second = match.group(1), match.group(2)
        first_lower = first.lower()
        second_lower = second.lower()
        # Ex: "Bonjour Monsieur" / "Dear Madam" => civilité acceptable, pas un nom.
        if (first_lower in _GREETING_PREFIXES and second_lower in _CIVILITY_TITLES) or (
            first_lower in _CIVILITY_TITLES and second_lower in _CIVILITY_TITLES
        ):
            continue
        logger.warning("Guardrail: possible full name detected '%s' — blocked", match.group(0))
        return _FALLBACK, True

    if contains_vulgarity(template):
        logger.warning("Guardrail: vulgar / unsafe tone — blocked")
        return _FALLBACK, True

    lower = template.lower()
    for term in _FORBIDDEN_MEDICAL:
        if term in lower:
            logger.warning("Guardrail: forbidden medical term '%s' — blocked", term)
            return _FALLBACK, True

    missing = [var for var in _REQUIRED_VARS if var not in template]
    if missing:
        logger.warning("Guardrail: missing template variables %s — fallback", missing)
        return _FALLBACK, True

    return template, False
