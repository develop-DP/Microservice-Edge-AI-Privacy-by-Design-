"""RAG léger sur lexique culturel embarqué (+ Qdrant optionnel avec embeddings)."""

from __future__ import annotations

import hashlib
import json
import logging
import math
import re
from pathlib import Path

from app.config import settings
from app.services.language_style import glossary_rag_chunks, normalize_lang

logger = logging.getLogger(__name__)

_chunks: list[dict] | None = None
# Embedding offline déterministe (word + char n-grammes) — edge sans GPU.
# Dim 384 : meilleur pouvoir séparateur que le MVP 64D ; pas un encodeur neural.
_EMBED_DIM = 384
_EMBED_BACKEND = "hash-ngram-384"
_hash_fallback_warned = False

# Codes CDC alignés (frontend + backend IncentiveRequest)
_KNOWN_LANGS = frozenset({"fr", "en", "camfranglais", "pidgin"})


def _normalize_lang(language_code: str | None) -> str:
    return normalize_lang(language_code)


def _load_lexicon_chunks() -> list[dict]:
    global _chunks
    if _chunks is not None:
        return _chunks

    path = Path(settings.lexicon_path)
    chunks: list[dict] = []
    if not path.is_file():
        logger.warning("Lexique RAG introuvable: %s", path)
        _chunks = []
        return _chunks

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        logger.error("Lecture lexique échouée: %s", exc)
        _chunks = []
        return _chunks

    for sector, payload in (data.get("sectors") or {}).items():
        if not isinstance(payload, dict):
            continue
        # Nouveau format: sectors.RETAIL.fr / .en / .camfranglais / .pidgin → listes
        # Ancien format (compat): sectors.RETAIL.incentive_phrases → liste mixte
        if "incentive_phrases" in payload and isinstance(payload["incentive_phrases"], list):
            for phrase in payload["incentive_phrases"]:
                chunks.append(
                    {
                        "text": phrase,
                        "sector": sector.upper(),
                        "kind": "incentive",
                        "language": "*",
                    }
                )
        else:
            for lang, phrases in payload.items():
                if not isinstance(phrases, list):
                    continue
                lang_key = lang.strip().lower()
                for phrase in phrases:
                    chunks.append(
                        {
                            "text": phrase,
                            "sector": sector.upper(),
                            "kind": "incentive",
                            "language": lang_key,
                        }
                    )

    for tone, phrase in (data.get("tones") or {}).items():
        chunks.append(
            {
                "text": f"[{tone}] {phrase}",
                "sector": "*",
                "kind": "tone",
                "language": "*",
            }
        )

    for key, phrase in (data.get("greetings") or {}).items():
        lang = key.strip().lower() if key.strip().lower() in _KNOWN_LANGS else "*"
        chunks.append(
            {
                "text": phrase if lang != "*" else f"{key}: {phrase}",
                "sector": "*",
                "kind": "greeting",
                "language": lang,
            }
        )

    for event, meta in (data.get("calendar_modifiers") or {}).items():
        note = meta.get("note") or ""
        chunks.append(
            {
                "text": f"Événement {event}: tone={meta.get('preferred_tone')} "
                f"boost={meta.get('liquidity_boost')} "
                f"si_cal={meta.get('si_calendar')} si_liq={meta.get('si_liquidity')} "
                f"{note}".strip(),
                "sector": "*",
                "kind": "calendar",
                "language": "*",
            }
        )

    for lang, guide in (data.get("style_guidelines") or {}).items():
        lang_key = lang.strip().lower()
        if lang_key not in _KNOWN_LANGS:
            continue
        chunks.append(
            {
                "text": f"Style {lang_key}: {guide}",
                "sector": "*",
                "kind": "style",
                "language": lang_key,
            }
        )

    chunks.extend(glossary_rag_chunks())
    chunks.extend(_load_stats_chunks())
    chunks.extend(_load_ethno_chunks())
    chunks.extend(_load_nacam_chunks())
    chunks.extend(_load_department_chunks())
    chunks.extend(_load_imported_chunks())

    _chunks = chunks
    logger.info("RAG lexique chargé: %d chunks", len(chunks))
    return _chunks


def _load_json_file(path: Path) -> dict | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception as exc:  # noqa: BLE001
        logger.warning("Lecture JSON RAG échouée (%s): %s", path, exc)
        return None


def _load_stats_chunks() -> list[dict]:
    """Chunks ethno-économiques depuis cameroon_stats.json."""
    data = _load_json_file(Path(settings.cameroon_stats_path))
    if not data:
        return []
    out: list[dict] = []
    for key in ("poverty", "financial_inclusion", "wages", "loyalty_market", "tontines"):
        section = data.get(key)
        if not isinstance(section, dict):
            continue
        text = section.get("rag_text") or section.get("description")
        if not text:
            continue
        out.append(
            {
                "text": str(text),
                "sector": "*",
                "kind": "stats",
                "language": "*",
            }
        )
    return out


def _load_ethno_chunks() -> list[dict]:
    """Chunks calendrier ethno depuis ethno_calendar.json."""
    data = _load_json_file(Path(settings.ethno_calendar_path))
    if not data:
        return []
    out: list[dict] = []
    for event in data.get("events") or []:
        if not isinstance(event, dict):
            continue
        event_type = event.get("event_type") or "NORMAL"
        desc = event.get("description") or ""
        hint = event.get("prompt_hint") or ""
        base = f"[{event_type}] {desc} {hint}".strip()
        out.append(
            {
                "text": base,
                "sector": "*",
                "kind": "ethno",
                "language": "*",
            }
        )
        snippets = event.get("lexicon_snippets") or {}
        if isinstance(snippets, dict):
            for lang, words in snippets.items():
                lang_key = str(lang).strip().lower()
                if lang_key not in _KNOWN_LANGS or not isinstance(words, list):
                    continue
                joined = ", ".join(str(w) for w in words if w)
                if not joined:
                    continue
                out.append(
                    {
                        "text": f"Lexique {event_type} ({lang_key}): {joined}",
                        "sector": "*",
                        "kind": "ethno",
                        "language": lang_key,
                    }
                )
    return out


def _nacam_catalog_path() -> Path:
    data_dir = Path(settings.lexicon_path).resolve().parent
    here = data_dir / "nacam-sectors.json"
    if here.is_file():
        return here
    return data_dir.parent.parent / "docs" / "research" / "nacam-sectors.json"


def _load_nacam_chunks() -> list[dict]:
    """Sections NACAM Rév.1 — activités économiques (pas de PII métier nominatif)."""
    data = _load_json_file(_nacam_catalog_path())
    if not data:
        return []
    out: list[dict] = []
    for sec in data.get("sections") or []:
        if not isinstance(sec, dict):
            continue
        code = sec.get("section") or ""
        label = sec.get("label") or ""
        edgeia = sec.get("edgeia_sector")
        sector_tag = str(edgeia).upper() if edgeia else "*"
        branches = "; ".join(str(b) for b in (sec.get("subsectors") or [])[:4] if b)
        activities = ", ".join(str(p) for p in (sec.get("professions") or [])[:5] if p)
        text = (
            f"NACAM {code} ({sec.get('nacam_codes') or 'null'}): {label}. "
            f"Branche(s): {branches or 'null'}."
        )
        if activities:
            text += f" Types d'activité (exemples, pas PII): {activities}."
        if edgeia is None:
            text += " edgeia_sector=null."
        out.append(
            {
                "text": text,
                "sector": sector_tag,
                "kind": "nacam",
                "language": "fr",
            }
        )
    return out


def _departments_catalog_path() -> Path:
    data_dir = Path(settings.lexicon_path).resolve().parent
    here = data_dir / "cameroon-departments.json"
    if here.is_file():
        return here
    return data_dir.parent.parent / "docs" / "research" / "cameroon-departments.json"


def _load_department_chunks() -> list[dict]:
    """Vecteurs ethno-économiques régions/départements (Classeur1) — agrégés
    par région pour rester compacts et Zero-PII (aucune donnée individuelle)."""
    data = _load_json_file(_departments_catalog_path())
    if not data:
        return []
    by_region: dict[str, list[dict]] = {}
    for dep in data.get("departments") or []:
        if isinstance(dep, dict) and dep.get("region"):
            by_region.setdefault(str(dep["region"]), []).append(dep)

    out: list[dict] = []
    for region, deps in by_region.items():
        sectors: list[str] = []
        languages: list[str] = []
        tones: list[str] = []
        tontine_vals: list[float] = []
        for d in deps:
            for s in d.get("dominantSectors") or []:
                if s and s not in sectors:
                    sectors.append(str(s))
            for l in d.get("localLanguages") or []:
                if l and l not in languages:
                    languages.append(str(l))
            tone = d.get("preferredTone")
            if tone and tone not in tones:
                tones.append(str(tone))
            ts = d.get("tontineStrength")
            if isinstance(ts, (int, float)):
                tontine_vals.append(float(ts))
        tontine_avg = (
            f"{sum(tontine_vals) / len(tontine_vals):.2f}" if tontine_vals else "null"
        )
        text = (
            f"Région {region} ({len(deps)} départements): "
            f"secteurs dominants: {', '.join(sectors[:6]) or 'null'}. "
            f"Langues locales: {', '.join(languages[:6]) or 'null'}. "
            f"Ton conseillé: {', '.join(tones[:3]) or 'null'}. "
            f"Force tontine moyenne: {tontine_avg}."
        )
        out.append(
            {
                "text": text,
                "sector": "*",
                "kind": "region",
                "language": "*",
            }
        )
    return out


def _imported_chunk_paths() -> list[Path]:
    """Artefacts import scrubés (versionnés sous data/imported + sortie batch)."""
    here = Path(__file__).resolve()
    ai_root = here.parents[2]  # ai-service/
    return [
        ai_root / "data" / "imported" / "imported_rag_chunks.json",
        ai_root / "data" / "imported" / "imported_language_chunks.json",
        ai_root / "imports" / "outputs" / "rag" / "imported_rag_chunks.json",
        ai_root / "imports" / "outputs" / "rag" / "imported_language_chunks.json",
    ]


def _load_imported_chunks() -> list[dict]:
    """Chunks issus de base_connaissances_RAG.zip / language zip (Zero-PII scrub)."""
    out: list[dict] = []
    seen: set[str] = set()
    for path in _imported_chunk_paths():
        if not path.is_file():
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            logger.warning("Import RAG illisible (%s): %s", path, exc)
            continue
        items = raw if isinstance(raw, list) else (raw.get("chunks") or [])
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            text = str(item.get("text") or item.get("content") or "").strip()
            if len(text) < 12:
                continue
            key = text[:160]
            if key in seen:
                continue
            seen.add(key)
            out.append(
                {
                    "text": text[:1200],
                    "sector": str(item.get("sector") or "*"),
                    "kind": str(item.get("kind") or "imported"),
                    "language": str(item.get("language") or "*").lower(),
                }
            )
    if out:
        logger.info("RAG import: %d chunks additionnels", len(out))
    return out


def _lang_match(chunk: dict, language_code: str) -> bool:
    """True si le chunk est utilisable pour la langue demandée (pas de mélange fort)."""
    lang = _normalize_lang(language_code)
    chunk_lang = (chunk.get("language") or "*").lower()
    if chunk_lang == "*":
        return True
    return chunk_lang == lang


def _score(chunk: dict, query: str, sector: str, language_code: str) -> float:
    if not _lang_match(chunk, language_code):
        return -1.0

    text = chunk["text"].lower()
    q = query.lower()
    score = 0.0
    lang = _normalize_lang(language_code)
    chunk_lang = (chunk.get("language") or "*").lower()

    for token in re.findall(r"[a-zA-Zàâäéèêëïîôùûüç0-9_]+", q):
        if len(token) < 3:
            continue
        if token in text:
            score += 1.0
    if chunk["sector"] == sector.upper():
        score += 2.5
    # Priorité forte à la langue demandée (chunks tagués, pas substring dans le texte)
    if chunk_lang == lang:
        score += 5.0
    elif chunk_lang == "*":
        score += 0.25
    if chunk["kind"] == "incentive" and sector.upper() == chunk["sector"]:
        score += 1.0
    if chunk["kind"] == "incentive" and chunk_lang == lang:
        score += 1.5
    # Boost léger pour contexte ethno/stats quand la requête évoque calendrier / liquidité
    if chunk["kind"] in ("ethno", "stats", "calendar"):
        ethno_tokens = (
            "tontine", "njangi", "paie", "payday", "marché", "market", "deuil",
            "funeral", "fête", "festival", "pauvreté", "mobile", "liquidit",
        )
        if any(t in q for t in ethno_tokens):
            score += 2.0
    if chunk["kind"] == "nacam":
        nacam_tokens = (
            "nacam", "secteur", "activit", "branche", "agriculture", "cacao",
            "taxi", "microfinance", "tontine", "commerce", "sante", "santé",
        )
        if any(t in q for t in nacam_tokens):
            score += 1.5
    if chunk["kind"] == "region":
        region_tokens = (
            "région", "region", "département", "departement", "douala", "yaound",
            "bamenda", "buea", "garoua", "maroua", "bafoussam", "bertoua",
            "ebolowa", "ngaound", "littoral", "adamaoua", "urbain", "rural",
        )
        if any(t in q for t in region_tokens):
            score += 1.5
    return score


def query_local(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    chunks = _load_lexicon_chunks()
    if not chunks:
        return []
    lang = _normalize_lang(language_code)
    ranked = sorted(
        chunks,
        key=lambda c: _score(c, text, sector, lang),
        reverse=True,
    )
    selected = [
        c["text"]
        for c in ranked[: max(1, top_k)]
        if _score(c, text, sector, lang) > 0
    ]
    if not selected:
        # Fallback: incentives du secteur + langue exacte uniquement
        selected = [
            c["text"]
            for c in chunks
            if c["sector"] == sector.upper()
            and c.get("kind") == "incentive"
            and (c.get("language") or "").lower() == lang
        ][:top_k]
    if not selected:
        selected = [
            c["text"]
            for c in chunks
            if c["sector"] == sector.upper() and _lang_match(c, lang)
        ][:top_k]
    return selected[:top_k]


def embedding_dim() -> int:
    return _EMBED_DIM


def embedding_backend() -> str:
    """Nom du backend d'embedding actif (hash offline ou neural si branché)."""
    return _EMBED_BACKEND


def _feature_tokens(text: str) -> list[str]:
    """Tokens mots + n-grammes caractères (3–4) pour un bag-of-features edge."""
    raw = (text or "").lower()
    words = re.findall(r"[a-zA-Zàâäéèêëïîôùûüç0-9_]+", raw)
    feats: list[str] = []
    for w in words:
        feats.append(f"w:{w}")
        compact = re.sub(r"[^a-z0-9]", "", w)
        if len(compact) >= 3:
            for n in (3, 4):
                if len(compact) < n:
                    continue
                for i in range(len(compact) - n + 1):
                    feats.append(f"c{n}:{compact[i : i + n]}")
    # bigrammes de mots adjacents (contexte local sector/event)
    for a, b in zip(words, words[1:]):
        feats.append(f"bg:{a}_{b}")
    return feats or ["empty"]


def embed_text(text: str, dim: int = _EMBED_DIM) -> list[float]:
    """
    Embedding déterministe offline (hash de features word/char-ngram, dim=384).

    Conçu pour l'edge Privacy-by-Design sans télécharger un encodeur neural.
    Chemin neural optionnel : `requirements-full.txt` + BGE-M3 (LlamaIndex) si
    la collection Qdrant est en 768/1024 — sinon ce chemin hash reste la référence.
    """
    vec = [0.0] * dim
    for feat in _feature_tokens(text):
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=32).digest()
        # 2–3 projections par feature → densité contrôlée
        for k in range(3):
            idx = int.from_bytes(digest[k * 4 : (k + 1) * 4], "little") % dim
            sign = 1.0 if digest[16 + k] % 2 == 0 else -1.0
            vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def _qdrant_client():
    from qdrant_client import QdrantClient

    return QdrantClient(
        host=settings.qdrant_host,
        port=settings.qdrant_port,
        timeout=float(settings.qdrant_timeout),
    )


def qdrant_wanted() -> bool:
    """True si Qdrant doit être utilisé (activé et hors stub/nodocker forcé)."""
    return bool(settings.qdrant_enabled) and not settings.stub_mode_force


def ensure_qdrant_index() -> int:
    """
    Crée la collection et indexe le lexique culturel (embeddings hash).
    Appelé au démarrage si QDRANT_ENABLED=true (sauf STUB_MODE_FORCE).
    Retourne le nombre de points upsertés (0 si désactivé / stub / erreur).
    """
    if not qdrant_wanted():
        if settings.stub_mode_force and settings.qdrant_enabled:
            logger.info(
                "Qdrant ignoré (STUB_MODE_FORCE) — RAG lexicon-local intentionnel"
            )
        return 0
    try:
        from qdrant_client.http import models as qm
    except ImportError:
        logger.warning(
            "qdrant-client absent — installez requirements.txt (ou image gguf). "
            "RAG reste en lexicon-local."
        )
        return 0

    chunks = _load_lexicon_chunks()
    if not chunks:
        return 0

    collection = settings.qdrant_collection
    try:
        client = _qdrant_client()
        names = {c.name for c in client.get_collections().collections}
        recreate = False
        if collection in names:
            try:
                info = client.get_collection(collection)
                vectors = getattr(getattr(info.config, "params", None), "vectors", None)
                size = getattr(vectors, "size", None)
                if size is not None and int(size) != _EMBED_DIM:
                    logger.warning(
                        "Collection %s dim=%s ≠ %s — recreation index hash-ngram",
                        collection,
                        size,
                        _EMBED_DIM,
                    )
                    client.delete_collection(collection)
                    recreate = True
            except Exception as exc:  # noqa: BLE001
                logger.debug("Inspection collection: %s", exc)
        if collection not in names or recreate:
            client.create_collection(
                collection_name=collection,
                vectors_config=qm.VectorParams(size=_EMBED_DIM, distance=qm.Distance.COSINE),
            )
            logger.info(
                "Collection Qdrant créée: %s (dim=%d backend=%s)",
                collection,
                _EMBED_DIM,
                _EMBED_BACKEND,
            )

        points = []
        for i, chunk in enumerate(chunks):
            lang = chunk.get("language") or "*"
            payload = {
                "text": chunk["text"],
                "sector": chunk["sector"],
                "kind": chunk["kind"],
                "language": lang,
            }
            enriched = f"sector:{chunk['sector']} language:{lang} {chunk['text']}"
            points.append(
                qm.PointStruct(
                    id=i,
                    vector=embed_text(enriched),
                    payload=payload,
                )
            )
        # Upsert par lots — évite timeout HTTP sous charge CPU (warm-up GGUF)
        batch_size = 64
        for start in range(0, len(points), batch_size):
            client.upsert(
                collection_name=collection,
                points=points[start : start + batch_size],
            )
        logger.info("Qdrant indexé: %d chunks → %s", len(points), collection)
        return len(points)
    except Exception as exc:  # noqa: BLE001
        logger.error("Indexation Qdrant échouée: %s — fallback lexicon-local", exc)
        return 0


def query_qdrant(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    global _hash_fallback_warned
    if not qdrant_wanted():
        return []

    lang = _normalize_lang(language_code)

    # Chemin LlamaIndex + HuggingFace (image gguf / requirements-full) si dispo
    llama_hits = _query_qdrant_llamaindex(text, sector, lang, top_k)
    if llama_hits:
        return llama_hits

    # Chemin embeddings hash-ngram (référence edge offline)
    if not settings.stub_mode_force and not _hash_fallback_warned:
        logger.info(
            "RAG embeddings %s actifs (BGE-M3 optionnel via requirements-full.txt).",
            _EMBED_BACKEND,
        )
        _hash_fallback_warned = True
    try:
        from qdrant_client.http import models as qm

        client = _qdrant_client()
        enriched = f"sector:{sector} language:{lang} {text}"
        # Filtre dur langue: exact match OU language=* (tones/calendar)
        hits = client.search(
            collection_name=settings.qdrant_collection,
            query_vector=embed_text(enriched),
            query_filter=qm.Filter(
                should=[
                    qm.FieldCondition(key="language", match=qm.MatchValue(value=lang)),
                    qm.FieldCondition(key="language", match=qm.MatchValue(value="*")),
                ]
            ),
            limit=max(1, top_k),
            with_payload=True,
        )
        results: list[str] = []
        for hit in hits:
            payload = hit.payload or {}
            t = payload.get("text")
            if t:
                results.append(str(t))
        return results
    except Exception as exc:  # noqa: BLE001
        logger.error("RAG Qdrant (hash) échoué: %s", exc)
        return []


def _query_qdrant_llamaindex(
    text: str, sector: str, language_code: str, top_k: int
) -> list[str]:
    try:
        from llama_index.core import StorageContext, VectorStoreIndex
        from llama_index.embeddings.huggingface import HuggingFaceEmbedding
        from llama_index.vector_stores.qdrant import QdrantVectorStore
    except ImportError:
        return []

    try:
        client = _qdrant_client()
        # Ne pas forcer LlamaIndex si la collection utilise nos vecteurs hash-ngram (dim 384)
        info = client.get_collection(settings.qdrant_collection)
        size = getattr(getattr(info, "config", None), "params", None)
        vector_size = None
        if size is not None and hasattr(size, "vectors"):
            vectors = size.vectors
            vector_size = getattr(vectors, "size", None)
        if vector_size is not None and vector_size not in (768, 1024):
            # Collection hash-ngram edge — laisser le chemin hash
            return []

        vector_store = QdrantVectorStore(
            client=client,
            collection_name=settings.qdrant_collection,
        )
        embed_model = HuggingFaceEmbedding(model_name=settings.embedding_model)
        storage_context = StorageContext.from_defaults(vector_store=vector_store)
        index = VectorStoreIndex.from_vector_store(
            vector_store,
            storage_context=storage_context,
            embed_model=embed_model,
        )
        retriever = index.as_retriever(similarity_top_k=top_k)
        enriched = f"sector:{sector} language:{language_code} {text}"
        nodes = retriever.retrieve(enriched)
        return [node.get_content() for node in nodes]
    except Exception as exc:  # noqa: BLE001
        logger.debug("LlamaIndex Qdrant non utilisé: %s", exc)
        return []


def query(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    if qdrant_wanted():
        remote = query_qdrant(text, sector, language_code, top_k)
        if remote:
            return remote
    return query_local(text, sector, language_code, top_k)


def is_connected() -> bool:
    if not qdrant_wanted():
        return bool(_load_lexicon_chunks())
    try:
        _qdrant_client().get_collections()
        return True
    except Exception:
        return False


def backend_name() -> str:
    if qdrant_wanted() and is_connected():
        return "qdrant"
    return "lexicon-local"


def embedding_info() -> dict[str, str | int]:
    return {"backend": embedding_backend(), "dim": embedding_dim()}

