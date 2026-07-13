import re
import logging

logger = logging.getLogger(__name__)

_PII_PATTERN = re.compile(
    r"\b(\d{9}|[A-Z][a-z]+\s[A-Z][a-z]+|\+237\d{9})\b"
)
_FORBIDDEN_MEDICAL = [
    "diagnostic", "prescription", "posologie", "traitement", "pathologie"
]
_REQUIRED_VARS = ["[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]"]
_FALLBACK = "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!"


def validate(template: str) -> tuple[str, bool]:
    """
    Returns (validated_template, was_blocked).
    was_blocked=True means guardrail intervened.
    """
    if not template or not template.strip():
        return _FALLBACK, True

    if _PII_PATTERN.search(template):
        logger.warning("Guardrail: PII detected — blocked")
        return _FALLBACK, True

    lower = template.lower()
    for term in _FORBIDDEN_MEDICAL:
        if term in lower:
            logger.warning("Guardrail: forbidden medical term '%s' — blocked", term)
            return _FALLBACK, True

    if not any(var in template for var in _REQUIRED_VARS):
        logger.warning("Guardrail: no template variables — injecting")
        return template + " [CIVILITE], utilisez vos [SOLDE_POINTS] points chez [NOM_SECTEUR].", True

    return template, False
