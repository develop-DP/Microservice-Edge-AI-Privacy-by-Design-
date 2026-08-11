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


def dynamic_style_guideline(
    language_code: str | None,
    age_bucket: str | None = None,
    persona: str | None = None,
    event_type: str | None = None,
    lifecycle: str | None = None,
    reward: str | None = None,
    departement: str | None = None,
) -> str:
    """Génère une consigne de style affinée selon âge, persona, événements, lifecycle, reward.

    Registres:
      - JEUNE_URBAIN / AGE_18_25 → dynamique & complice
      - MERE_FAMILLE / COMMERCANT → chaleureux / business
      - AGE_50_PLUS / SALARIE → respectueux institutionnel
      - Multi-événements PAYDAY_TONTINE → équilibre cotisation + paie
      - DORMANT / AT_RISK → réengagement sans pression agressive
    """
    base = guideline_for(language_code)
    tone_hints: list[str] = []

    p = (persona or "").upper()
    age = (age_bucket or "").upper().replace("-", "_").replace("+", "_PLUS")
    if not age.startswith("AGE_") and age in ("18_25", "26_35", "36_50", "50_PLUS"):
        age = f"AGE_{age}"
    age_alias = {
        "18-25": "AGE_18_25",
        "26-35": "AGE_26_35",
        "36-50": "AGE_36_50",
        "50+": "AGE_50_PLUS",
    }
    age = age_alias.get((age_bucket or "").strip(), age)

    ev = (event_type or "").upper()
    life = (lifecycle or "").upper()
    rew = (reward or "").upper()
    dep = (departement or "").upper()

    if p == "JEUNE_URBAIN" or age == "AGE_18_25":
        tone_hints.append(
            "Ton dynamique, jeune et complice (bons plans, rapidité). "
            "Si langue vernacular: Camfranglais / Français urbain soft."
        )
    elif p in ("MERE_FAMILLE", "COMMERCANT") or age in ("AGE_26_35", "AGE_36_50"):
        if p == "COMMERCANT":
            tone_hints.append(
                "Ton pragmatique, orienté business, avantage immédiat et roulement / tontine."
            )
        else:
            tone_hints.append(
                "Ton chaleureux, prévenant, valorisant économies du foyer et opportunités tontine/marché."
            )
    elif p == "SALARIE" or age == "AGE_50_PLUS":
        tone_hints.append("Ton courtois, respectueux, clair et institutionnel.")

    if "FUNERAL" in ev or "DEUIL" in ev:
        tone_hints.append(
            "Ton complice, bienveillant avec clins d'œil socioculturels pertinents (ex: 'Avant d'aller au deuil, pensez au sac de riz/boissons 😊'). Proposer l'offre utile et gagnant-gagnant."
        )
    elif "PAYDAY_TONTINE" in ev or ("PAYDAY" in ev and "TONTINE" in ev):
        tone_hints.append(
            "Rappeler intelligemment la paie et la tontine : sécuriser les réserves du mois (riz, huile, pass) avant que l'argent ne s'envole 🚀."
        )
    elif "TONTINE" in ev:
        tone_hints.append(
            "Célébrer le tour de tontine ou anticiper la cotisation : esprit d'entraide, solidarité et investissement malin."
        )
    elif "PAYDAY" in ev:
        tone_hints.append("Rappeler l'entrée d'argent (paie) avec un message enthousiaste : faire le plein de provisions avec les points privilèges.")
    elif "MARKET_DAY" in ev:
        tone_hints.append("Ton direct, complice et axé achats malins du marché (bonnes affaires immédiates).")
    elif "FESTIVAL" in ev:
        tone_hints.append("Ton festif, chaleureux, célébration partagée.")

    if life == "DORMANT":
        tone_hints.append("Réengagement doux : 'on vous a manqué', sans culpabiliser.")
    elif life == "AT_RISK":
        tone_hints.append("Urgence douce sur l'expiration / l'opportunité, jamais agressive.")
    elif life == "VIP":
        tone_hints.append("Valoriser le statut privilégié et l'exclusivité.")
    elif life == "NEW":
        tone_hints.append("Accueil onboarding clair et encourageant.")

    if rew == "CASHBACK":
        tone_hints.append("Verbe d'action: cashback / remboursement.")
    elif rew == "VOUCHER":
        tone_hints.append("Verbe d'action: bon / voucher à échanger.")
    elif rew == "DISCOUNT":
        tone_hints.append("Verbe d'action: réduction immédiate.")
    elif rew == "POINTS":
        tone_hints.append("Verbe d'action: cumul / multiplication de points.")

    if dep in ("OUEST", "MIFI", "HAUTS_PLATEAUX", "NOUN", "BAMBOUTOS", "NDÉ", "MENOUA", "BUI", "MEZAM"):
        tone_hints.append("Inclus une subtile touche culturelle ou une expression de l'Ouest / Grassfields si pertinent (ex: évocation de solidarité, dynamisme communautaire).")
    elif dep in ("LITTORAL", "WOURI", "SANAGA_MARITIME"):
        tone_hints.append("Inclus une subtile touche urbaine vibrante typique de Douala/Littoral (ambiance 'sawa' ou business très direct).")
    elif dep in ("CENTRE", "MFOUNDI"):
        tone_hints.append("Inclus une touche institutionnelle ou d'ambiance festive typique de Yaoundé (Ongola).")
    elif dep and dep != "NA":
        tone_hints.append(f"Inclus un clin d'œil subtil à la culture du département : {dep}.")

    if not tone_hints:
        return base

    return f"{base} Tone & Posture : {' '.join(tone_hints)}"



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
        if contains_vulgarity(note):
            continue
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
        t = f"Distinction: {distinction['camfranglais']}"
        if not contains_vulgarity(t):
            chunks.append(
                {
                    "text": t,
                    "sector": "*",
                    "kind": "style",
                    "language": "camfranglais",
                }
            )
    if distinction.get("pidgin"):
        t = f"Distinction: {distinction['pidgin']}"
        if not contains_vulgarity(t):
            chunks.append(
                {
                    "text": t,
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
