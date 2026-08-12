"""Inférence GGUF (llama-cpp) ; stub Zero-PII seulement si autorisé / forcé."""

from __future__ import annotations

import logging
import os
import re
import threading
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
_load_error: str | None = None
_model_loading = False
_last_load_attempt_monotonic: float = 0.0
# Évite un second chargement concurrent / crash llama-cpp non thread-safe
_load_lock = threading.Lock()
_infer_lock = threading.Lock()
# Horodatage monotonic du début de hold sur _infer_lock (health busy_ms)
_infer_busy_since: float | None = None
# Re-tente un chargement échoué après ce délai (fichier OneDrive, OOM transitoire, …)
_LOAD_RETRY_COOLDOWN_S = 15.0

# Racine ai-service/ (parent de app/) — pour résoudre MODEL_PATH relatif même si cwd ≠ ai-service
_AI_SERVICE_ROOT = Path(__file__).resolve().parent.parent

_KNOWN_LANGS = frozenset({"fr", "en", "camfranglais", "pidgin"})

_REQUIRED_PLACEHOLDERS = ("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]")

# Questions ouvertes / conseil (ton, culture) — pas un SMS unique forcé
_ADVISORY_RE = re.compile(
    r"(?i)\b("
    r"quel\s+ton|quelle\s+approche|comment\s+(adopter|adapter|communiquer|r[eé]agir)|"
    r"p[eé]riode\s+de\s+deuil|mourning|fun[eé]railles?|"
    r"explique(?:r|z)?|pourquoi|conseil|recommandation|"
    r"quelles?\s+(sont\s+)?les\s+(bonnes\s+)?pratiques|"
    r"donner?\s+un\s+exemple\s+de\s+message\s+sobre|"
    r"adopter\s+pour\s+communiquer"
    r")\b"
)
_SMS_FORCE_RE = re.compile(
    r"(?i)\b("
    r"r[eé]dige(?:r|z)?\s+(un\s+)?(sms|push|message)|"
    r"g[eé]n[eè]re(?:r|z)?\s+(un\s+)?(sms|message)|"
    r"sms\s+de\s+(relance|fid[eé]lit)|"
    r"placeholders?\s+\[CIVILITE\]|"
    r"max\s*160"
    r")\b"
)


def detect_response_mode(messages: list[dict], requested: str | None = None) -> str:
    """Résout ``auto|sms|conseil`` → ``sms`` ou ``conseil``."""
    mode = (requested or "auto").strip().lower()
    if mode in ("sms", "conseil"):
        return mode
    last_user = next(
        (str(m.get("content", "")) for m in reversed(messages) if m.get("role") == "user"),
        "",
    )
    if _ADVISORY_RE.search(last_user) and not _SMS_FORCE_RE.search(last_user):
        return "conseil"
    if _ADVISORY_RE.search(last_user) and "exemple" in last_user.lower():
        # « Quel ton… ? Donne un exemple… » → conseil (pas SMS-only)
        return "conseil"
    return "sms"


def polish_sms_template(text: str) -> str:
    """Nettoie les artefacts GGUF courants tout en préservant les placeholders Zero-PII."""
    if not text:
        return text
    out = text.strip()
    # Une seule ligne SMS
    out = out.splitlines()[0].strip()
    # Guillemets / markdown résiduels
    out = out.strip("`\"'«»")
    # Espaces autour des placeholders
    out = re.sub(r"\[\s*(CIVILITE|SOLDE_POINTS|NOM_SECTEUR)\s*\]", r"[\1]", out)
    # Artefacts FR fréquents du 7B non LoRA
    replacements = (
        (r"\bd['’]\s+fid[eé]lit[eé]", "de fidélité"),
        (r"\bl['’]\s+offre", "l'offre"),
        (r"\s{2,}", " "),
        (r"\s+([,.;:!?])", r"\1"),
        (r"points\s+d['’]\s*fid", "points de fid"),
    )
    for pat, repl in replacements:
        out = re.sub(pat, repl, out, flags=re.IGNORECASE)
    # Couper les hallucinations après le dernier placeholder (ex. "…chez [NOM_SECTEUR] des activités…")
    if "[NOM_SECTEUR]" in out:
        head, _, tail = out.partition("[NOM_SECTEUR]")
        # garder une courte fin grammaticale (?, !, .) sinon tronquer
        tail = tail.strip()
        if tail and not re.match(r"^[.!?]?\s*$", tail):
            # Autoriser suffixes courts type " dès aujourd'hui." / " !"
            if len(tail) > 28 or re.search(
                r"\b(activit|NACAM|econom|économ|camer|secteur|code)\b",
                tail,
                re.IGNORECASE,
            ):
                # conserver ponctuation finale éventuelle
                m = re.match(r"^([.!?]*)", tail)
                punct = m.group(1) if m else ""
                out = f"{head}[NOM_SECTEUR]{punct}".rstrip()
            else:
                out = f"{head}[NOM_SECTEUR] {tail}".strip()
    return out.strip()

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
    """0 ou négatif → tous les cœurs dispo ; sinon valeur forcée."""
    configured = settings.model_n_threads
    if configured and configured > 0:
        return configured
    # Sur host CPU Windows, plafonner à 8 restait souvent sous-utilisé (4–12 logical).
    return max(1, os.cpu_count() or 4)


def resolved_model_path() -> Path:
    """Résout MODEL_PATH (absolu ou relatif à ai-service/), même si cwd ≠ ai-service."""
    raw = Path(settings.model_path)
    candidates: list[Path] = []
    if raw.is_absolute():
        candidates.append(raw)
    else:
        candidates.append(Path.cwd() / raw)
        candidates.append(_AI_SERVICE_ROOT / raw)
    for cand in candidates:
        try:
            resolved = cand.resolve()
        except OSError:
            continue
        if resolved.is_file() and resolved.stat().st_size > 0:
            return resolved
    # Dernier recours : chemin configuré tel quel (pour messages d'erreur)
    if raw.is_absolute():
        return raw
    return (_AI_SERVICE_ROOT / raw).resolve(strict=False)


def model_file_exists() -> bool:
    path = resolved_model_path()
    try:
        return path.is_file() and path.stat().st_size > 0
    except OSError:
        return False


def is_stub_mode() -> bool:
    return _stub_mode or settings.stub_mode_force


def is_model_loaded() -> bool:
    return _llm is not None


def is_model_loading() -> bool:
    return _model_loading


def is_generation_ready() -> bool:
    """True si /generate peut produire une réponse (GGUF ou stub autorisé)."""
    if settings.stub_mode_force or settings.allow_stub_fallback:
        return True
    return is_model_loaded()


def effective_n_threads() -> int:
    return _effective_n_threads


def warmup_inference_ms() -> int | None:
    return _warmup_inference_ms


def load_error() -> str | None:
    return _load_error


def is_inference_busy() -> bool:
    """True si une génération GGUF (generate ou stream) détient le verrou."""
    return _infer_lock.locked()


def inference_busy_ms() -> int | None:
    if _infer_busy_since is None:
        return None
    return max(0, int((time.monotonic() - _infer_busy_since) * 1000))


def _mark_infer_busy() -> None:
    global _infer_busy_since
    _infer_busy_since = time.monotonic()


def _clear_infer_busy() -> None:
    global _infer_busy_since
    _infer_busy_since = None


def _set_load_error(msg: str | None) -> None:
    global _load_error
    _load_error = msg


def _stub_allowed() -> bool:
    return bool(settings.stub_mode_force or settings.allow_stub_fallback)


def _generation_unavailable_message() -> str:
    if _model_loading:
        return (
            "SLM GGUF en cours de chargement — réessayez dans quelques secondes. "
            f"MODEL_PATH={settings.model_path}"
        )
    detail = _load_error or (
        "modèle non chargé (fichier absent, llama-cpp manquant, ou échec Llama())."
    )
    return (
        "SLM GGUF requis (stub désactivé). "
        f"{detail} "
        "Vérifiez MODEL_PATH, DOWNLOAD-GGUF.cmd, et les logs « Échec chargement GGUF »."
    )


def get_llm():
    """Charge le modèle GGUF à la demande. Retourne None en mode stub / si indisponible."""
    global _llm, _load_attempted, _stub_mode, _effective_n_threads
    global _allow_stub_warning_logged, _model_loading, _last_load_attempt_monotonic

    if settings.stub_mode_force:
        _stub_mode = True
        return None

    if _llm is not None:
        return _llm

    # Un autre thread charge déjà — ne pas lancer un 2e Llama() concurrent
    if _model_loading:
        return None

    with _load_lock:
        if _llm is not None:
            return _llm
        if _model_loading:
            return None

        # Après un échec, re-tenter après cooldown (évite un 503 permanent jusqu'au restart)
        now = time.monotonic()
        if _load_attempted and (now - _last_load_attempt_monotonic) < _LOAD_RETRY_COOLDOWN_S:
            return None

        _model_loading = True
        _load_attempted = True
        _last_load_attempt_monotonic = now
        _effective_n_threads = resolve_n_threads()

        try:
            if settings.allow_stub_fallback and not _allow_stub_warning_logged:
                logger.warning(
                    "ALLOW_STUB_FALLBACK=true explicitement activé — "
                    "mode dégradé acceptable uniquement hors prod."
                )
                _allow_stub_warning_logged = True

            model_path = resolved_model_path()
            if not model_path.is_file() or model_path.stat().st_size <= 0:
                msg = (
                    f"GGUF introuvable ou vide : configuré={settings.model_path!r} "
                    f"résolu={str(model_path)!r} cwd={os.getcwd()!r}. "
                    "Téléchargez via DOWNLOAD-GGUF.cmd puis redémarrez."
                )
                _set_load_error(msg)
                if _stub_allowed():
                    logger.warning("%s — mode stub Zero-PII actif.", msg)
                    _stub_mode = True
                    return None
                logger.error("%s — ALLOW_STUB_FALLBACK=false : SLM intégré requis.", msg)
                _stub_mode = False
                return None

            try:
                from llama_cpp import Llama  # type: ignore
            except ImportError:
                msg = (
                    "llama-cpp-python non installé. "
                    "pip install -r requirements-gguf-host.txt (Python 3.12) "
                    "ou SETUP-PY312-GGUF.cmd"
                )
                _set_load_error(msg)
                if _stub_allowed():
                    logger.warning("%s — mode stub.", msg)
                    _stub_mode = True
                    return None
                logger.error("%s — ALLOW_STUB_FALLBACK=false : SLM intégré requis.", msg)
                _stub_mode = False
                return None

            n_batch = max(1, int(settings.model_n_batch or 128))
            batch_candidates = [n_batch]
            if n_batch != 128:
                batch_candidates.append(128)

            last_exc: Exception | None = None
            for batch in batch_candidates:
                try:
                    logger.info(
                        "Chargement GGUF: %s (n_ctx=%s n_threads=%s n_batch=%s mmap=%s)",
                        model_path,
                        settings.model_n_ctx,
                        _effective_n_threads,
                        batch,
                        settings.model_use_mmap,
                    )
                    # n_threads_batch = n_threads : accélère le prefill (sinon souvent mono-thread)
                    _llm = Llama(
                        model_path=str(model_path),
                        n_ctx=settings.model_n_ctx,
                        n_threads=_effective_n_threads,
                        n_threads_batch=_effective_n_threads,
                        n_batch=batch,
                        n_gpu_layers=settings.model_n_gpu_layers,
                        use_mmap=settings.model_use_mmap,
                        use_mlock=settings.model_use_mlock,
                        verbose=False,
                    )
                    _stub_mode = False
                    _set_load_error(None)
                    logger.info("Modèle chargé avec succès (n_batch=%s)", batch)
                    return _llm
                except Exception as exc:  # noqa: BLE001
                    last_exc = exc
                    logger.warning(
                        "Échec chargement GGUF (n_batch=%s): %s",
                        batch,
                        exc,
                    )
                    _llm = None

            msg = f"Échec chargement GGUF ({model_path}): {last_exc}"
            _set_load_error(msg)
            if _stub_allowed():
                logger.error("%s — mode stub", msg)
                _stub_mode = True
                return None
            logger.error("%s — ALLOW_STUB_FALLBACK=false", msg)
            _stub_mode = False
            return None
        finally:
            _model_loading = False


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


_STUB_CONSEIL: dict[str, list[str]] = {
    "fr": [
        (
            "Pendant un deuil au Cameroun, privilégiez un ton sobre, bref et respectueux : "
            "pas d'urgence commerciale ni d'exclamation. Exemple : "
            "[CIVILITE], nous restons à vos côtés — vos [SOLDE_POINTS] points restent disponibles "
            "chez [NOM_SECTEUR], sans aucune pression."
        ),
        (
            "En période de funérailles, communiquez avec retenue : une phrase de présence, "
            "puis l'info pratique. Exemple : "
            "[CIVILITE], pensées solidaires — vos [SOLDE_POINTS] points sont en sécurité "
            "chez [NOM_SECTEUR] ; prenez le temps qu'il faut."
        ),
        (
            "Adoptez un registre formel, phrases courtes, zéro promo festive. Exemple : "
            "[CIVILITE], dans ce moment difficile, vos [SOLDE_POINTS] points restent "
            "disponibles chez [NOM_SECTEUR] quand vous le souhaiterez."
        ),
    ],
    "en": [
        (
            "During mourning in Cameroon, keep a sober, brief, respectful tone — no sales urgency. "
            "Example: [CIVILITE], we remain by your side — your [SOLDE_POINTS] points stay available "
            "at [NOM_SECTEUR], with no pressure."
        ),
    ],
}


def _stub_generate(prompt: str, *, response_mode: str = "sms", temperature: float = 0.15) -> dict:
    """Template Zero-PII déterministe multilingue quand le GGUF n'est pas disponible."""
    lang = _parse_language(prompt)
    if response_mode == "conseil":
        variants = _STUB_CONSEIL.get(lang) or _STUB_CONSEIL["fr"]
        # Température visible en stub : bucket → variante différente
        idx = min(len(variants) - 1, int(max(0.0, temperature) * 2.0))
        text = variants[idx]
        tokens = max(1, len(text.split()))
        return {"text": text, "tokens_used": tokens, "inference_ms": 1, "stub": True}
    sector_key = _detect_sector_key(prompt)
    templates = _STUB_TEMPLATES.get(lang) or _STUB_TEMPLATES["fr"]
    text = polish_sms_template(templates.get(sector_key) or templates["DEFAULT"])
    tokens = max(1, len(text.split()))
    return {"text": text, "tokens_used": tokens, "inference_ms": 1, "stub": True}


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


def _ensure_chatml(prompt: str, response_mode: str = "sms") -> str:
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
        # Mode rapide backend (prompt compact)
        or "SMS fidélité Zero-PII" in prompt
        or "Score:" in prompt
    )
    if already_enriched and response_mode != "conseil":
        # Wrap minimal — le prompt backend contient déjà consignes / few-shots / profil.
        # Éviter un second system long (prefill CPU ×2).
        return (
            "<|im_start|>system\n"
            f"SMS Zero-PII, une ligne, français correct, placeholders littéraux "
            f"[CIVILITE]/[SOLDE_POINTS]/[NOM_SECTEUR]. Langue: {lang}<|im_end|>\n"
            f"<|im_start|>user\n{prompt}<|im_end|>\n"
            "<|im_start|>assistant\n"
        )
    return build_chat_prompt(
        [{"role": "user", "content": prompt}],
        language_code=lang,
        user_profile=_extract_profile(prompt),
        response_mode=response_mode,
    )


def _sampling_stop(*, stop_newline: bool) -> list[str]:
    stop = ["</s>", "[INST]", "<|im_end|>", "<|endoftext|>"]
    if stop_newline:
        # SMS = une ligne ; coupe le decode inutile sur CPU
        stop.append("\n")
    return stop


def generate(
    prompt: str,
    max_tokens: int = 48,
    temperature: float = 0.15,
    *,
    top_p: float = 0.9,
    polish: bool = True,
    stop_newline: bool = True,
    response_mode: str = "sms",
) -> dict:
    llm = get_llm()
    if llm is None:
        if not _stub_allowed():
            raise RuntimeError(_generation_unavailable_message())
        result = _stub_generate(prompt, response_mode=response_mode, temperature=temperature)
        return {
            "text": result["text"],
            "tokens_used": result["tokens_used"],
            "inference_ms": result["inference_ms"],
        }

    chatml_prompt = _ensure_chatml(prompt, response_mode=response_mode)
    max_chars = settings.generate_max_prompt_chars
    if len(chatml_prompt) > max_chars:
        logger.warning(
            "Prompt tronqué %s→%s chars (prefill CPU)",
            len(chatml_prompt),
            max_chars,
        )
        chatml_prompt = chatml_prompt[:max_chars]
    stop = _sampling_stop(stop_newline=stop_newline)
    # Température basse + top_p large → encore quasi-déterministe ; on resserre top_p
    # un peu quand T est élevée pour diversifier sans dérive totale.
    eff_top_p = float(top_p)
    if temperature >= 0.7:
        eff_top_p = min(1.0, max(eff_top_p, 0.92))
    elif temperature <= 0.2:
        eff_top_p = min(eff_top_p, 0.85)

    # llama-cpp n'est pas thread-safe — une seule génération à la fois.
    # On rend le verrou bloquant pour créer une file d'attente (queueing).
    _infer_lock.acquire(blocking=True)
    _mark_infer_busy()
    t0 = time.monotonic_ns()
    try:
        output = llm(
            chatml_prompt,
            max_tokens=max_tokens,
            temperature=max(0.0, float(temperature)),
            top_p=eff_top_p,
            repeat_penalty=1.08 if response_mode == "conseil" else 1.05,
            stop=stop,
            echo=False,
        )
    finally:
        _clear_infer_busy()
        _infer_lock.release()
    elapsed_ms = int((time.monotonic_ns() - t0) // 1_000_000)
    raw = output["choices"][0]["text"].strip()
    text = polish_sms_template(raw) if polish else raw
    tokens_used = int(output.get("usage", {}).get("completion_tokens", len(text.split())))
    return {"text": text, "tokens_used": tokens_used, "inference_ms": elapsed_ms}


def generate_stream(
    prompt: str,
    max_tokens: int = 48,
    temperature: float = 0.15,
    *,
    top_p: float = 0.9,
    stop_newline: bool = True,
    response_mode: str = "sms",
) -> tuple[object | None, dict]:
    """
    Retourne un itérateur de tokens llama-cpp si disponible.
    Partage ``_infer_lock`` avec ``generate`` (llama-cpp non thread-safe).
    Fallback: (None, {}) et l'appelant peut streamer en best-effort.
    Lève RuntimeError si le verrou est déjà pris (503 côté router).
    """
    llm = get_llm()
    if llm is None:
        return None, {}
    _infer_lock.acquire(blocking=True)
    _mark_infer_busy()
    try:
        chatml_prompt = _ensure_chatml(prompt, response_mode=response_mode)
        max_chars = settings.generate_max_prompt_chars
        if len(chatml_prompt) > max_chars:
            chatml_prompt = chatml_prompt[:max_chars]
        eff_top_p = float(top_p)
        if temperature >= 0.7:
            eff_top_p = min(1.0, max(eff_top_p, 0.92))
        stream_iter = llm(
            chatml_prompt,
            max_tokens=max_tokens,
            temperature=max(0.0, float(temperature)),
            top_p=eff_top_p,
            repeat_penalty=1.08 if response_mode == "conseil" else 1.05,
            stop=_sampling_stop(stop_newline=stop_newline),
            echo=False,
            stream=True,
        )
    except TypeError:
        _clear_infer_busy()
        _infer_lock.release()
        logger.debug("llama-cpp stream=True non supporté — fallback partial stream")
        return None, {}
    except Exception as exc:  # noqa: BLE001
        _clear_infer_busy()
        _infer_lock.release()
        logger.warning("Token streaming indisponible (%s) — fallback partial stream", exc)
        return None, {}

    def _locked_stream():
        try:
            yield from stream_iter
        finally:
            _clear_infer_busy()
            _infer_lock.release()

    return _locked_stream(), {"stub": False}


def reset_runtime_state_for_tests() -> None:
    """Reset état global pour tests d'intégration GGUF optionnels."""
    global _llm, _load_attempted, _stub_mode, _effective_n_threads
    global _warmup_inference_ms, _warmup_done, _allow_stub_warning_logged
    global _load_error, _model_loading, _last_load_attempt_monotonic
    _llm = None
    _load_attempted = False
    _stub_mode = True
    _effective_n_threads = 4
    _warmup_inference_ms = None
    _warmup_done = False
    _allow_stub_warning_logged = False
    _load_error = None
    _model_loading = False
    _last_load_attempt_monotonic = 0.0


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
    m_dep = re.search(r"departement\s*=\s*([^\s,]+)", profile, re.IGNORECASE)
    if m_dep:
        tags["departement"] = m_dep.group(1).upper()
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
    response_mode: str = "sms",
) -> str:
    """Prompt ChatML Qwen2.5 (<|im_start|>/<|im_end|>) + Langue pour le stub.

    ``user_profile`` : ligne d'étiquettes Zero-PII dérivées (segment, palier de solde,
    récence, engagement, canal, options_recommandees) — jamais de PII.
    ``response_mode`` : ``sms`` (1 ligne) ou ``conseil`` (réponse ouverte, temp. visible).
    """
    lang = (language_code or "fr").strip().lower()
    if lang not in _KNOWN_LANGS:
        lang = "fr"

    tags = _parse_profile_tags(user_profile)
    age = age_bucket or tags.get("age")
    pers = persona or tags.get("persona")
    life = tags.get("segment")
    rew = tags.get("reward")
    dep = tags.get("departement")
    # Multi-events éventuels dans le profil / event_type (PAYDAY+TONTINE)
    ev = event_type
    mode = (response_mode or "sms").strip().lower()
    if mode not in ("sms", "conseil"):
        mode = "sms"

    if mode == "conseil":
        system_parts = [
            "Tu es un conseiller communication fidélité Zero-PII pour le Cameroun "
            "(LoyaltySwitch EdgeIA). "
            "Structure OBLIGATOIRE : (1) 1–2 phrases de conseil de ton / contexte culturel ; "
            "(2) puis un exemple de message si demandé. "
            "Interdit de répondre uniquement par un SMS marketing du type "
            "« [CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR] ». "
            "Dans l'exemple SMS, utilise EXACTEMENT ces trois placeholders littéraux — "
            "et aucun autre crochet : [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]. "
            "Jamais de vrai nom, téléphone ou montant FCFA. "
            "Interdit : PII, vulgarité, sexualité, drogue, insultes. "
            "Varie le phrasé du conseil ET de l'exemple selon la température.",
            f"Langue: {lang}",
            f"Style: {dynamic_style_guideline(lang, age_bucket=age, persona=pers, event_type=ev, lifecycle=life, reward=rew, departement=dep)}",
        ]
    else:
        system_parts = [
            "Tu es un assistant de fidélité Zero-PII pour le Cameroun (LoyaltySwitch EdgeIA). "
            "Génère UNIQUEMENT un SMS d'une seule ligne, clair, grammaticalement correct, "
            "ton professionnel chaleureux. "
            "Utilise littéralement [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] "
            "sans les remplacer ni les inventer. "
            "Interdit : PII (noms, téléphones, montants FCFA bruts), vulgarité, sexualité, "
            "drogue, insultes, markdown, guillemets, listes, explications. "
            "Évite les fautes du type \"d' fidélité\" — écris \"de fidélité\".",
            f"Langue: {lang}",
            f"Style: {dynamic_style_guideline(lang, age_bucket=age, persona=pers, event_type=ev, lifecycle=life, reward=rew, departement=dep)}",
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
        if mode == "conseil":
            system_parts.append(
                "Contexte culturel (RAG, Zero-PII):\n"
                + rag_context
                + "\n\nAppuie-toi sur ce contexte pour le conseil de ton ; "
                "placeholders SMS uniquement dans les exemples : "
                "[CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR]."
            )
        else:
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
        # En mode conseil, ignorer un system client trop « SMS-only » qui écraserait
        # la consigne ouverte (le frontend injectait toujours le system SMS).
        if role == "system" and mode == "conseil":
            low = content.lower()
            if "uniquement" in low and "placeholder" in low:
                continue
            if "génère uniquement un sms" in low or "genere uniquement un sms" in low:
                continue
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

    # Warm-up lean (sans few-shots) — sinon prefill seul peut prendre des dizaines de min sur CPU
    prompt = (
        "<|im_start|>system\n"
        "SMS Zero-PII court.<|im_end|>\n"
        "<|im_start|>user\n"
        "Langue: fr\nSecteur: RETAIL\n"
        "Génère 1 ligne avec [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR].\n"
        "<|im_end|>\n"
        "<|im_start|>assistant\n"
    )
    try:
        result = generate(prompt, max_tokens=12, temperature=0.0)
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
        "model_path": str(resolved_model_path()) if exists else settings.model_path,
        "model_file_exists": exists,
        "stub_mode": is_stub_mode(),
        "model_loaded": is_model_loaded(),
        "model_loading": is_model_loading(),
        "generation_ready": is_generation_ready(),
        "load_error": load_error(),
        "n_threads": effective_n_threads(),
        "warmup_inference_ms": warmup_inference_ms(),
        "inference_busy": is_inference_busy(),
        "busy_ms": inference_busy_ms(),
        "cwd": os.getcwd(),
    }
