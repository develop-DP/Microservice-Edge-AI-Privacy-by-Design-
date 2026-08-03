"""Inférence GGUF (llama-cpp) ; stub Zero-PII seulement si autorisé / forcé."""

from __future__ import annotations

import logging
import os
import re
import time

from pathlib import Path

from app.config import settings
from app.services.language_style import dynamic_style_guideline, guideline_for
from app.services import fewshot as fewshot_svc

logger = logging.getLogger(__name__)


_llm = None

_load_attempted = False
_stub_mode = True
_effective_n_threads: int = 4
_warmup_inference_ms: int | None = None
_warmup_done = False
_allow_stub_warning_logged = False

_KNOWN_LANGS = frozenset({"fr", "en", "camfranglais", "pidgin"})

# Templates Zero-PII par langue × secteur (placeholders littéraux)
_STUB_TEMPLATES: dict[str, dict[str, str]] = {
    "fr": {
        "HEALTH": (
            "[CIVILITE], pensez à votre bien-être : vos [SOLDE_POINTS] points "
            "sont prêts chez [NOM_SECTEUR]."
        ),
        "TRANSPORT": (
            "[CIVILITE], vos [SOLDE_POINTS] points couvrent votre prochain trajet "
            "avec [NOM_SECTEUR]!"
        ),
        "BANKING": (
            "[CIVILITE], vos [SOLDE_POINTS] points banque peuvent alléger "
            "vos frais chez [NOM_SECTEUR]."
        ),
        "TELCO": (
            "[CIVILITE], boostez votre forfait : [SOLDE_POINTS] points "
            "attendent chez [NOM_SECTEUR]."
        ),
        "EDUCATION": (
            "[CIVILITE], vos [SOLDE_POINTS] points formation soutiennent "
            "votre prochaine inscription chez [NOM_SECTEUR]."
        ),
        "HOSPITALITY": (
            "[CIVILITE], vos [SOLDE_POINTS] points séjour allègent "
            "votre prochaine réservation chez [NOM_SECTEUR]."
        ),
        "FESTIVE": (
            "[CIVILITE], c'est le moment : utilisez vos [SOLDE_POINTS] points "
            "chez [NOM_SECTEUR]!"
        ),
        "DEFAULT": (
            "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez "
            "[NOM_SECTEUR]. Profitez-en!"
        ),
    },
    "en": {
        "HEALTH": (
            "[CIVILITE], think of your well-being: your [SOLDE_POINTS] points "
            "are ready at [NOM_SECTEUR]."
        ),
        "TRANSPORT": (
            "[CIVILITE], your [SOLDE_POINTS] points cover your next trip "
            "with [NOM_SECTEUR]!"
        ),
        "BANKING": (
            "[CIVILITE], your [SOLDE_POINTS] bank points can soften fees "
            "at [NOM_SECTEUR]."
        ),
        "TELCO": (
            "[CIVILITE], boost your plan: [SOLDE_POINTS] points await "
            "at [NOM_SECTEUR]."
        ),
        "EDUCATION": (
            "[CIVILITE], your [SOLDE_POINTS] learning points support "
            "enrollment at [NOM_SECTEUR]."
        ),
        "HOSPITALITY": (
            "[CIVILITE], your [SOLDE_POINTS] stay points soften "
            "your next booking at [NOM_SECTEUR]."
        ),
        "FESTIVE": (
            "[CIVILITE], now's the time: use your [SOLDE_POINTS] points "
            "at [NOM_SECTEUR]!"
        ),
        "DEFAULT": (
            "[CIVILITE], your [SOLDE_POINTS] points are waiting at "
            "[NOM_SECTEUR]. Enjoy!"
        ),
    },
    "camfranglais": {
        "HEALTH": (
            "[CIVILITE], body fine? Tes [SOLDE_POINTS] points dey ready "
            "chez [NOM_SECTEUR]."
        ),
        "TRANSPORT": (
            "[CIVILITE], tes [SOLDE_POINTS] points fit cover ton trajet "
            "avec [NOM_SECTEUR]!"
        ),
        "BANKING": (
            "[CIVILITE], tes [SOLDE_POINTS] points banque fit soft tes frais "
            "chez [NOM_SECTEUR]."
        ),
        "TELCO": (
            "[CIVILITE], go boost data — [SOLDE_POINTS] points dey wait "
            "chez [NOM_SECTEUR]."
        ),
        "EDUCATION": (
            "[CIVILITE], tes [SOLDE_POINTS] points école fit help inscription "
            "chez [NOM_SECTEUR]."
        ),
        "HOSPITALITY": (
            "[CIVILITE], tes [SOLDE_POINTS] points hotel fit soft booking "
            "chez [NOM_SECTEUR]."
        ),
        "FESTIVE": (
            "[CIVILITE], c'est la fête — go use tes [SOLDE_POINTS] points "
            "chez [NOM_SECTEUR]!"
        ),
        "DEFAULT": (
            "[CIVILITE], tes [SOLDE_POINTS] points don wait for you "
            "chez [NOM_SECTEUR]. Go check!"
        ),
    },
    "pidgin": {
        "HEALTH": (
            "[CIVILITE], how body? Your [SOLDE_POINTS] points dey ready "
            "for [NOM_SECTEUR]."
        ),
        "TRANSPORT": (
            "[CIVILITE], your [SOLDE_POINTS] points fit cover your ride "
            "with [NOM_SECTEUR]!"
        ),
        "BANKING": (
            "[CIVILITE], your [SOLDE_POINTS] bank points fit soft fees "
            "for [NOM_SECTEUR]."
        ),
        "TELCO": (
            "[CIVILITE], boost data — [SOLDE_POINTS] points dey wait "
            "for [NOM_SECTEUR]."
        ),
        "EDUCATION": (
            "[CIVILITE], your [SOLDE_POINTS] school points fit help registration "
            "for [NOM_SECTEUR]."
        ),
        "HOSPITALITY": (
            "[CIVILITE], your [SOLDE_POINTS] hotel points fit soft booking "
            "for [NOM_SECTEUR]."
        ),
        "FESTIVE": (
            "[CIVILITE], e don time — use your [SOLDE_POINTS] points "
            "for [NOM_SECTEUR]!"
        ),
        "DEFAULT": (
            "[CIVILITE], your [SOLDE_POINTS] points dey wait for you "
            "for [NOM_SECTEUR]. Make e soft!"
        ),
    },
}


def resolve_n_threads() -> int:
    """0 ou négatif → auto min(CPU, 8) ; sinon valeur forcée."""
    configured = settings.model_n_threads
    if configured and configured > 0:
        return configured
    return max(1, min(os.cpu_count() or 4, 8))


def model_file_exists() -> bool:
    path = Path(settings.model_path)
    return path.is_file() and path.stat().st_size > 0


def is_stub_mode() -> bool:
    return _stub_mode or settings.stub_mode_force


def is_model_loaded() -> bool:
    return _llm is not None


def effective_n_threads() -> int:
    return _effective_n_threads


def warmup_inference_ms() -> int | None:
    return _warmup_inference_ms


def _parse_language(prompt: str) -> str:
    """Extrait `Langue: <code>` (format RagContextService / chat)."""
    match = re.search(r"Langue\s*:\s*([a-zA-Z_-]+)", prompt, re.IGNORECASE)
    if match:
        code = match.group(1).strip().lower()
        if code in _KNOWN_LANGS:
            return code
    return "fr"


def _detect_sector_key(prompt: str) -> str:
    lower = prompt.lower()
    if "health" in lower or "santé" in lower or "sante" in lower:
        return "HEALTH"
    if "transport" in lower:
        return "TRANSPORT"
    if "banking" in lower or "banque" in lower:
        return "BANKING"
    if "telco" in lower or "telecom" in lower or "télécom" in lower or "telecom" in lower:
        return "TELCO"
    if "education" in lower or "éducation" in lower or "education" in lower or "formation" in lower:
        return "EDUCATION"
    if "hospitality" in lower or "hôtel" in lower or "hotel" in lower or "séjour" in lower:
        return "HOSPITALITY"
    if "festive" in lower or "fête" in lower or "fete" in lower:
        return "FESTIVE"
    return "DEFAULT"


def _stub_generate(prompt: str) -> dict:
    """Template Zero-PII déterministe multilingue quand le GGUF n'est pas disponible."""
    lang = _parse_language(prompt)
    sector_key = _detect_sector_key(prompt)
    templates = _STUB_TEMPLATES.get(lang) or _STUB_TEMPLATES["fr"]
    text = templates.get(sector_key) or templates["DEFAULT"]
    tokens = max(1, len(text.split()))
    return {"text": text, "tokens_used": tokens, "inference_ms": 1, "stub": True}


def get_llm():
    """Charge le modèle GGUF à la demande. Retourne None en mode stub."""
    global _llm, _load_attempted, _stub_mode, _effective_n_threads

    global _allow_stub_warning_logged

    if settings.stub_mode_force:
        _stub_mode = True
        return None

    if _llm is not None:
        return _llm

    if _load_attempted:
        return None

    _load_attempted = True
    _effective_n_threads = resolve_n_threads()

    if settings.allow_stub_fallback and not _allow_stub_warning_logged:
        logger.warning(
            "ALLOW_STUB_FALLBACK=true explicitement activé — mode dégradé acceptable uniquement hors prod."
        )
        _allow_stub_warning_logged = True

    if not model_file_exists():
        msg = (
            f"GGUF introuvable à {settings.model_path}. "
            "Téléchargez via DOWNLOAD-GGUF.cmd puis redémarrez."
        )
        if settings.allow_stub_fallback or settings.stub_mode_force:
            logger.warning("%s — mode stub Zero-PII actif.", msg)
            _stub_mode = True
            return None
        logger.error("%s — ALLOW_STUB_FALLBACK=false : SLM intégré requis.", msg)
        _stub_mode = True
        return None

    try:
        from llama_cpp import Llama  # type: ignore
    except ImportError:
        msg = (
            "llama-cpp-python non installé. "
            "Build Docker AI_BUILD_TARGET=gguf ou : pip install llama-cpp-python"
        )
        if settings.allow_stub_fallback or settings.stub_mode_force:
            logger.warning("%s — mode stub.", msg)
            _stub_mode = True
            return None
        logger.error("%s — ALLOW_STUB_FALLBACK=false : SLM intégré requis.", msg)
        _stub_mode = True
        return None

    try:
        logger.info(
            "Chargement GGUF: %s (n_ctx=%s n_threads=%s n_batch=%s mmap=%s)",
            settings.model_path,
            settings.model_n_ctx,
            _effective_n_threads,
            settings.model_n_batch,
            settings.model_use_mmap,
        )
        _llm = Llama(
            model_path=settings.model_path,
            n_ctx=settings.model_n_ctx,
            n_threads=_effective_n_threads,
            n_batch=settings.model_n_batch,
            n_gpu_layers=settings.model_n_gpu_layers,
            use_mmap=settings.model_use_mmap,
            use_mlock=settings.model_use_mlock,
            verbose=False,
        )
        _stub_mode = False
        logger.info("Modèle chargé avec succès")
        return _llm
    except Exception as exc:  # noqa: BLE001
        if settings.allow_stub_fallback or settings.stub_mode_force:
            logger.error("Échec chargement GGUF: %s — mode stub", exc)
            _stub_mode = True
            return None
        logger.error(
            "Échec chargement GGUF: %s — ALLOW_STUB_FALLBACK=false",
            exc,
        )
        _stub_mode = True
        return None


# Registre linguistique par tranche d'âge (bucket Zero-PII) et civilité par sexe.
_AGE_REGISTER: dict[str, str] = {
    "18-25": "registre jeune et dynamique (phrases courtes, énergie, vouvoiement léger)",
    "26-35": "registre standard et dynamique",
    "36-50": "registre standard et professionnel",
    "50+":   "registre formel et respectueux (vouvoiement, courtoisie)",
}
_SEX_CIVILITY: dict[str, str] = {
    "H": "civilité masculine pour [CIVILITE] (ex. « Cher client »)",
    "F": "civilité féminine pour [CIVILITE] (ex. « Chère cliente »)",
}


def _extract_profile(prompt: str) -> str:
    """Récupère la ligne « Profil (Zero-PII): ... » d'un prompt backend, sinon ""."""
    match = re.search(r"Profil\s*\(Zero-PII\)\s*:\s*([^\n]+)", prompt, re.IGNORECASE)
    return match.group(1).strip() if match else ""


def _demographic_guidance(profile: str) -> str:
    """Traduit les buckets sexe/âge d'un profil en consigne concrète civilité+registre.

    N'expose jamais l'attribut brut ; guide seulement le ton. "" si aucun bucket.
    """
    if not profile:
        return ""
    hints: list[str] = []
    m_sex = re.search(r"sexe\s*=\s*([HF])", profile, re.IGNORECASE)
    if m_sex:
        hints.append(_SEX_CIVILITY.get(m_sex.group(1).upper(), ""))
    m_age = re.search(r"age\s*=\s*(18-25|26-35|36-50|50\+)", profile, re.IGNORECASE)
    if m_age:
        hints.append(_AGE_REGISTER.get(m_age.group(1), ""))
    hints = [h for h in hints if h]
    if not hints:
        return ""
    return (
        "Adapte la civilité et le registre au profil: "
        + " ; ".join(hints)
        + ". Conserve [CIVILITE] littéral (ne le remplace jamais)."
    )


def _ensure_chatml(prompt: str) -> str:
    """Enrobe un prompt backend (RagContextService) en ChatML si besoin.

    Si le backend a déjà injecté few-shots / RAG / profil, wrap lean —
    sinon ``build_chat_prompt`` re-injecte un second bloc few-shot (prefill CPU x2).
    """
    if "<|im_start|>" in prompt:
        return prompt
    lang = _parse_language(prompt)
    already_enriched = (
        "Exemples (few-shot" in prompt
        or "Contexte culturel" in prompt
        or "Contexte lexique" in prompt
        or "Contexte ethno" in prompt
        or "Profil (Zero-PII)" in prompt
        or "Score d'incitation" in prompt
    )
    if already_enriched:
        return (
            "<|im_start|>system\n"
            "Tu es un assistant de fidélité Zero-PII. "
            "Réponds UNIQUEMENT par le template SMS demandé (max 160 chars). "
            "Placeholders littéraux [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]. "
            f"Langue: {lang}<|im_end|>\n"
            f"<|im_start|>user\n{prompt}<|im_end|>\n"
            "<|im_start|>assistant\n"
        )
    return build_chat_prompt(
        [{"role": "user", "content": prompt}],
        language_code=lang,
        user_profile=_extract_profile(prompt),
    )


def generate(prompt: str, max_tokens: int = 48, temperature: float = 0.15) -> dict:
    llm = get_llm()
    if llm is None:
        if not (settings.stub_mode_force or settings.allow_stub_fallback):
            raise RuntimeError(
                "SLM GGUF requis (stub désactivé). "
                "Vérifiez MODEL_PATH, AI_BUILD_TARGET=gguf et DOWNLOAD-GGUF.cmd."
            )
        result = _stub_generate(prompt)
        return {
            "text": result["text"],
            "tokens_used": result["tokens_used"],
            "inference_ms": result["inference_ms"],
        }

    chatml_prompt = _ensure_chatml(prompt)
    t0 = time.monotonic_ns()
    output = llm(
        chatml_prompt,
        max_tokens=max_tokens,
        temperature=temperature,
        stop=["</s>", "[INST]", "<|im_end|>", "<|endoftext|>"],
        echo=False,
    )
    elapsed_ms = int((time.monotonic_ns() - t0) // 1_000_000)
    text = output["choices"][0]["text"].strip()
    tokens_used = int(output.get("usage", {}).get("completion_tokens", len(text.split())))
    return {"text": text, "tokens_used": tokens_used, "inference_ms": elapsed_ms}


def generate_stream(
    prompt: str, max_tokens: int = 48, temperature: float = 0.15
) -> tuple[object | None, dict]:
    """
    Retourne un itérateur de tokens llama-cpp si disponible.
    Fallback: (None, {}) et l'appelant peut streamer en best-effort.
    """
    llm = get_llm()
    if llm is None:
        return None, {}
    try:
        stream_iter = llm(
            _ensure_chatml(prompt),
            max_tokens=max_tokens,
            temperature=temperature,
            stop=["</s>", "[INST]", "<|im_end|>", "<|endoftext|>"],
            echo=False,
            stream=True,
        )
        return stream_iter, {"stub": False}
    except TypeError:
        logger.debug("llama-cpp stream=True non supporté — fallback partial stream")
        return None, {}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Token streaming indisponible (%s) — fallback partial stream", exc)
        return None, {}


def reset_runtime_state_for_tests() -> None:
    """Reset état global pour tests d'intégration GGUF optionnels."""
    global _llm, _load_attempted, _stub_mode, _effective_n_threads
    global _warmup_inference_ms, _warmup_done, _allow_stub_warning_logged
    _llm = None
    _load_attempted = False
    _stub_mode = True
    _effective_n_threads = 4
    _warmup_inference_ms = None
    _warmup_done = False
    _allow_stub_warning_logged = False


def _parse_profile_tags(profile: str) -> dict[str, str]:
    """Extrait age=/persona=/segment=/reward= d'une ligne Profil Zero-PII."""
    tags: dict[str, str] = {}
    if not profile:
        return tags
    m_age = re.search(r"age\s*=\s*([^\s,]+)", profile, re.IGNORECASE)
    if m_age:
        tags["age"] = m_age.group(1).strip()
    m_persona = re.search(r"persona\s*=\s*([A-Z_]+)", profile, re.IGNORECASE)
    if m_persona:
        tags["persona"] = m_persona.group(1).upper()
    m_seg = re.search(r"segment\s*=\s*([A-Z_]+)", profile, re.IGNORECASE)
    if m_seg:
        tags["segment"] = m_seg.group(1).upper()
    m_rew = re.search(r"reward\s*=\s*([A-Z_]+)", profile, re.IGNORECASE)
    if m_rew:
        tags["reward"] = m_rew.group(1).upper()
    m_opts = re.search(r"options_recommandees\s*=\s*\[([^\]]+)\]", profile, re.IGNORECASE)
    if m_opts:
        tags["options"] = m_opts.group(1).strip()
    return tags


def build_chat_prompt(
    messages: list[dict],
    rag_context: str = "",
    language_code: str = "fr",
    user_profile: str = "",
    sector: str = "RETAIL",
    event_type: str | None = None,
    age_bucket: str | None = None,
    persona: str | None = None,
) -> str:
    """Prompt ChatML Qwen2.5 (<|im_start|>/<|im_end|>) + Langue pour le stub.

    ``user_profile`` : ligne d'étiquettes Zero-PII dérivées (segment, palier de solde,
    récence, engagement, canal, options_recommandees) — jamais de PII.
    """
    lang = (language_code or "fr").strip().lower()
    if lang not in _KNOWN_LANGS:
        lang = "fr"

    tags = _parse_profile_tags(user_profile)
    age = age_bucket or tags.get("age")
    pers = persona or tags.get("persona")
    life = tags.get("segment")
    rew = tags.get("reward")
    # Multi-events éventuels dans le profil / event_type (PAYDAY+TONTINE)
    ev = event_type

    system_parts = [
        "Tu es un assistant de fidélité Zero-PII. "
        "Génère UNIQUEMENT un template SMS court (max 160 chars). "
        "Utilise littéralement [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] "
        "sans les remplacer. N'invente aucune donnée personnelle. "
        "Jamais de vulgarité, sexualité, drogue ou insultes.",
        f"Langue: {lang}",
        f"Style: {dynamic_style_guideline(lang, age_bucket=age, persona=pers, event_type=ev, lifecycle=life, reward=rew)}",
    ]
    few_block = fewshot_svc.format_block(
        sector,
        lang,
        event_type,
        lifecycle=life,
        reward=rew,
    )
    if few_block:
        system_parts.append(few_block.strip())
    if user_profile and user_profile.strip():
        system_parts.append(
            "Profil (Zero-PII): "
            + user_profile.strip()
            + ". Adapte le ton et l'accroche à ce profil, "
            "sans jamais citer ces étiquettes."
        )
        demographic = _demographic_guidance(user_profile)
        if demographic:
            system_parts.append(demographic)
        opts = tags.get("options")
        if opts:
            system_parts.append(
                "Options produit recommandées (catégories anonymes): "
                + opts
                + ". Oriente l'offre vers l'une de ces options sans inventer de marque nominative."
            )
    if rag_context:
        system_parts.append(
            "Contexte culturel (RAG, Zero-PII):\n"
            + rag_context
            + "\n\nRespecte strictement les placeholders "
            "[CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]."
        )

    parts: list[str] = [
        "<|im_start|>system\n" + "\n".join(system_parts) + "<|im_end|>"
    ]
    for msg in messages:
        role = msg.get("role", "user")
        if role not in ("system", "user", "assistant"):
            role = "user"
        content = msg.get("content", "")
        if role == "system":
            parts.append(f"<|im_start|>system\n{content}<|im_end|>")
        else:
            parts.append(f"<|im_start|>{role}\n{content}<|im_end|>")
    parts.append("<|im_start|>assistant\n")
    return "\n".join(parts)


def warmup() -> dict:
    """1 génération courte pour éviter le cold-start démo (no-op en stub)."""
    global _warmup_done, _warmup_inference_ms

    if _warmup_done:
        return warmup_status()

    llm = get_llm()
    if llm is None or not settings.model_warmup:
        _warmup_done = True
        _warmup_inference_ms = None
        return warmup_status()

    prompt = build_chat_prompt(
        [{"role": "user", "content": "SMS retail Zero-PII court"}],
        language_code="fr",
    )
    try:
        result = generate(prompt, max_tokens=16, temperature=0.0)
        _warmup_inference_ms = int(result.get("inference_ms") or 0)
        logger.info("Warm-up GGUF terminé en %sms", _warmup_inference_ms)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Warm-up échoué (non bloquant): %s", exc)
        _warmup_inference_ms = None
    _warmup_done = True
    return warmup_status()


def warmup_status() -> dict:
    exists = model_file_exists()
    return {
        "model_path": settings.model_path,
        "model_file_exists": exists,
        "stub_mode": is_stub_mode(),
        "model_loaded": is_model_loaded(),
        "n_threads": effective_n_threads(),
        "warmup_inference_ms": warmup_inference_ms(),
        "cwd": os.getcwd(),
    }
