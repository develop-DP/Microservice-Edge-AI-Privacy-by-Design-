"""Zero-PII : détection/rédaction de PII et mapping vers buckets grossiers.

Réutilise `app.services.guardrails` (motif PII unique, aligné backend Java) et
`app.services.language_style` pour ne pas dupliquer les règles. Les buckets
`Sex` / `AgeBucket` / `Sector` reflètent 1:1 les enums Java du backend :
`backend-service/.../domain/model/{Sex,AgeBucket,Sector}.java`.
"""

from __future__ import annotations

import re

from app.services import guardrails
from app.services.language_style import contains_vulgarity

from .detect import normalize

# ── Valeurs canoniques (miroir des enums Java Zero-PII) ─────────────────────
SEX_VALUES = ("H", "F", "NA")
AGE_BUCKETS = ("AGE_18_25", "AGE_26_35", "AGE_36_50", "AGE_50_PLUS", "NA")
SECTORS = (
    "RETAIL",
    "HEALTH",
    "TRANSPORT",
    "BANKING",
    "TELCO",
    "EDUCATION",
    "HOSPITALITY",
)

# Motif PII source unique = celui des guardrails (CNI 9 chiffres, Nom Prénom,
# +237, email). On ajoute des variantes de téléphones espacés/locaux.
_GUARDRAIL_PII = guardrails._PII_PATTERN  # noqa: SLF001 (source unique volontaire)
_PHONE_LOOSE = re.compile(r"(?<!\d)(?:\+?237[\s.\-]?)?[62-9](?:[\s.\-]?\d){7,8}(?!\d)")
_EMAIL = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")

# Sous-motifs « contact » (PII sans ambiguïté) + bigramme nom (heuristique).
_CNI = re.compile(r"\b\d{9}\b")
_PHONE_237 = re.compile(r"\+237\d{9}\b")
_NAME_BIGRAM = re.compile(r"\b[A-Z][a-z]+\s[A-Z][a-z]+\b")


def find_pii(text: str | None) -> list[str]:
    """Retourne la liste des extraits PII détectés (dé-dupliqués, ordre stable)."""
    if not text:
        return []
    hits: list[str] = []
    for match in _GUARDRAIL_PII.finditer(text):
        hits.append(match.group(0))
    for match in _EMAIL.finditer(text):
        hits.append(match.group(0))
    for match in _PHONE_LOOSE.finditer(text):
        token = match.group(0).strip()
        digits = re.sub(r"\D", "", token)
        if len(digits) >= 9:
            hits.append(token)
    seen: set[str] = set()
    unique: list[str] = []
    for h in hits:
        if h not in seen:
            seen.add(h)
            unique.append(h)
    return unique


def contains_pii(text: str | None) -> bool:
    return bool(find_pii(text))


def redact_pii(text: str | None, placeholder: str = "[REDACTED]") -> str:
    """Remplace toute PII détectée par `placeholder`."""
    if not text:
        return ""
    out = _GUARDRAIL_PII.sub(placeholder, text)
    out = _EMAIL.sub(placeholder, out)
    out = _PHONE_LOOSE.sub(placeholder, out)
    return out


def is_safe_snippet(text: str | None) -> bool:
    """Sûr pour ingestion : ni PII, ni vulgarité."""
    if not text or not text.strip():
        return False
    return not contains_pii(text) and not contains_vulgarity(text)


def contains_contact_pii(text: str | None) -> bool:
    """PII « contact » sans ambiguïté (email, téléphone, CNI 9 chiffres)."""
    if not text:
        return False
    return bool(
        _EMAIL.search(text)
        or _PHONE_237.search(text)
        or _PHONE_LOOSE.search(text)
        or _CNI.search(text)
    )


def redact_contact_pii(text: str | None, placeholder: str = "[REDACTED]") -> str:
    """Rédige uniquement la PII contact — préserve les noms propres légitimes.

    Utilisé pour l'ingestion RAG de documents généraux, où un bigramme
    Majuscule+Majuscule (ex. « Le Cameroun ») n'est pas une PII.
    """
    if not text:
        return ""
    out = _PHONE_237.sub(placeholder, text)
    out = _EMAIL.sub(placeholder, out)
    out = _PHONE_LOOSE.sub(placeholder, out)
    out = _CNI.sub(placeholder, out)
    return out


def has_name_bigram(text: str | None) -> bool:
    """Heuristique « Nom Prénom » (deux mots capitalisés) — indicatif, bruité."""
    return bool(_NAME_BIGRAM.search(text or ""))


# ── Mapping vers buckets Zero-PII ───────────────────────────────────────────
_SEX_H = {"h", "m", "homme", "male", "masculin", "man", "garcon", "monsieur", "mr"}
_SEX_F = {"f", "w", "femme", "female", "feminin", "woman", "fille", "madame", "mme", "mlle"}


def map_sex(value: object) -> str:
    """→ 'H' | 'F' | 'NA'. Toute valeur inconnue/vide devient 'NA'."""
    norm = normalize(value)
    if not norm:
        return "NA"
    if norm in {"na", "nc", "n_a", "inconnu", "unknown", "autre", "other"}:
        return "NA"
    if norm in _SEX_H:
        return "H"
    if norm in _SEX_F:
        return "F"
    # Tolère "sexe: masculin", etc.
    if any(tok in norm for tok in ("homme", "male", "mascul")):
        return "H"
    if any(tok in norm for tok in ("femme", "female", "femin")):
        return "F"
    return "NA"


_AGE_LABEL_MAP = {
    "18_25": "AGE_18_25",
    "18a25": "AGE_18_25",
    "1825": "AGE_18_25",
    "26_35": "AGE_26_35",
    "26a35": "AGE_26_35",
    "2635": "AGE_26_35",
    "36_50": "AGE_36_50",
    "36a50": "AGE_36_50",
    "3650": "AGE_36_50",
    "50_plus": "AGE_50_PLUS",
    "50plus": "AGE_50_PLUS",
    "plus_de_50": "AGE_50_PLUS",
    "50_et_plus": "AGE_50_PLUS",
}


def map_age(value: object) -> str:
    """→ AgeBucket ('AGE_18_25'…'AGE_50_PLUS' | 'NA').

    Accepte : entier (âge exact, scrubé en bucket), libellé ('26-35', '50+'),
    ou nom d'enum déjà valide. Un âge exact n'est JAMAIS conservé.
    """
    if value is None:
        return "NA"
    # déjà un nom d'enum valide ?
    raw_up = str(value).strip().upper().replace("-", "_").replace(" ", "_")
    if raw_up in AGE_BUCKETS:
        return raw_up

    # tranche ouverte "50+" / "50 et plus" / "> 50" (le '+' est perdu par normalize).
    # Le nombre est la borne INFÉRIEURE ouverte → on prend le bucket qui commence là.
    raw_str = str(value).strip().lower()
    if "+" in raw_str or "plus" in raw_str or ">" in raw_str:
        m = re.search(r"(\d{2,3})", raw_str)
        if m:
            low = int(m.group(1))
            if low >= 50:
                return "AGE_50_PLUS"
            if low >= 36:
                return "AGE_36_50"
            if low >= 26:
                return "AGE_26_35"
            if low >= 18:
                return "AGE_18_25"
            return "NA"

    norm = normalize(value)
    if not norm or norm in {"na", "nc", "inconnu", "unknown"}:
        return "NA"
    if norm in _AGE_LABEL_MAP:
        return _AGE_LABEL_MAP[norm]

    # entier (âge exact) → bucket
    digits = re.sub(r"[^0-9]", "", norm)
    if digits and norm == digits:
        try:
            age = int(digits)
        except ValueError:
            return "NA"
        return _age_to_bucket(age)

    # motif "18-25" / "26 a 35" capturé via normalize → "18_25"
    m = re.match(r"^(\d{1,3})_(?:a_)?(\d{1,3})$", norm)
    if m:
        low = int(m.group(1))
        return _age_to_bucket(low)
    if norm.endswith("_plus") or norm.startswith("plus_de_"):
        return "AGE_50_PLUS"
    return "NA"


def _age_to_bucket(age: int) -> str:
    if age < 18:
        return "NA"  # hors buckets définis → non identifiant, non exporté comme âge
    if age <= 25:
        return "AGE_18_25"
    if age <= 35:
        return "AGE_26_35"
    if age <= 50:
        return "AGE_36_50"
    return "AGE_50_PLUS"


_SECTOR_KEYWORDS: dict[str, str] = {
    "retail": "RETAIL",
    "commerce": "RETAIL",
    "boutique": "RETAIL",
    "magasin": "RETAIL",
    "shop": "RETAIL",
    "distribution": "RETAIL",
    "health": "HEALTH",
    "sante": "HEALTH",
    "medical": "HEALTH",
    "pharma": "HEALTH",
    "clinique": "HEALTH",
    "hopital": "HEALTH",
    "transport": "TRANSPORT",
    "mobilite": "TRANSPORT",
    "bus": "TRANSPORT",
    "taxi": "TRANSPORT",
    "logistique": "TRANSPORT",
    "banking": "BANKING",
    "banque": "BANKING",
    "finance": "BANKING",
    "microfinance": "BANKING",
    "assurance": "BANKING",
    "telco": "TELCO",
    "telecom": "TELCO",
    "mobile": "TELCO",
    "operateur": "TELCO",
    "internet": "TELCO",
    "education": "EDUCATION",
    "ecole": "EDUCATION",
    "formation": "EDUCATION",
    "school": "EDUCATION",
    "universite": "EDUCATION",
    "hospitality": "HOSPITALITY",
    "hotel": "HOSPITALITY",
    "restauration": "HOSPITALITY",
    "restaurant": "HOSPITALITY",
    "tourisme": "HOSPITALITY",
}


def map_sector(value: object) -> str | None:
    """→ nom de Sector valide, ou None si non reconnu."""
    norm = normalize(value)
    if not norm:
        return None
    up = norm.upper()
    if up in SECTORS:
        return up
    for token, sector in _SECTOR_KEYWORDS.items():
        if token in norm:
            return sector
    return None


_BALANCE_MEDIUM_MIN = 100
_BALANCE_HIGH_MIN = 500


def map_balance_tier(points: object) -> str | None:
    """Palier de solde (miroir de UserProfileDescriptor.deriveBalanceTier)."""
    try:
        p = int(float(str(points).strip()))
    except (TypeError, ValueError):
        return None
    if p <= 0:
        return None
    if p < _BALANCE_MEDIUM_MIN:
        return "LOW"
    if p < _BALANCE_HIGH_MIN:
        return "MEDIUM"
    return "HIGH"
