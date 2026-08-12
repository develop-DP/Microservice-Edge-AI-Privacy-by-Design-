#!/usr/bin/env python3
"""Construit un dataset JSONL Zero-PII pour QLoRA (SMS fidélité multilingues).

Usage:
  python build_dataset.py
  python build_dataset.py --lexicon ../data/cultural_lexicon.json --out dataset/loyalty_sms_zeropii.jsonl
  python build_dataset.py --parquet ../langues/train-00000-of-00001.parquet
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_AI_ROOT = _ROOT.parent
if str(_AI_ROOT) not in sys.path:
    sys.path.insert(0, str(_AI_ROOT))

from app.services.language_style import (  # noqa: E402
    contains_vulgarity,
    guideline_for,
    is_corpus_snippet_safe,
)

_DEFAULT_LEXICON = _AI_ROOT / "data" / "cultural_lexicon.json"
_DEFAULT_GLOSSARY = _AI_ROOT / "data" / "camfranglais_glossary.json"
_DEFAULT_PARQUET = _AI_ROOT / "langues" / "train-00000-of-00001.parquet"
_DEFAULT_SYNTH = _ROOT / "dataset" / "synthetic_cameroon_incentives.jsonl"
_DEFAULT_OUT = _ROOT / "dataset" / "loyalty_sms_zeropii.jsonl"

_SECTORS = (
    "RETAIL",
    "HEALTH",
    "TRANSPORT",
    "BANKING",
    "TELCO",
    "EDUCATION",
    "HOSPITALITY",
)
_LANGS = ("fr", "en", "camfranglais", "pidgin")
_TONES = ("NEUTRAL", "FESTIVE", "URGENT", "EMPATHETIC")

_SECTOR_MAP = {
    "retail": "RETAIL",
    "sante": "HEALTH",
    "santé": "HEALTH",
    "health": "HEALTH",
    "transport": "TRANSPORT",
}
_LANG_MAP = {
    "formel_fr": "fr",
    "fr": "fr",
    "en": "en",
    "camfranglais": "camfranglais",
    "pidgin": "pidgin",
}
_TONE_MAP = {
    "respectueux_aines": "EMPATHETIC",
    "chaleureux": "FESTIVE",
    "direct": "NEUTRAL",
    "NEUTRAL": "NEUTRAL",
    "FESTIVE": "FESTIVE",
    "URGENT": "URGENT",
    "EMPATHETIC": "EMPATHETIC",
}

_TEXT_COLUMN_CANDIDATES = (
    "text",
    "sentence",
    "utterance",
    "content",
    "camfranglais",
    "mboa",
    "pidgin",
    "source",
    "target",
    "fr",
    "en",
    "translation",
    "input",
    "output",
)

_SYSTEM = (
    "Tu es un assistant de fidélité Zero-PII. "
    "Génère UNIQUEMENT un template SMS court (max 160 chars). "
    "Utilise littéralement [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] "
    "sans les remplacer. N'invente aucune donnée personnelle. "
    "Jamais de vulgarité, sexualité, drogue ou insultes."
)

# Variantes de réponses template Zero-PII (en plus des phrases lexique)
_EXTRA_TEMPLATES: dict[str, dict[str, list[str]]] = {
    "fr": {
        "RETAIL": [
            "[CIVILITE], vos [SOLDE_POINTS] points boutique vous attendent chez [NOM_SECTEUR].",
            "[CIVILITE], échangez [SOLDE_POINTS] points chez [NOM_SECTEUR] dès aujourd'hui!",
        ],
        "HEALTH": [
            "[CIVILITE], pensez à vous : [SOLDE_POINTS] points prêts chez [NOM_SECTEUR].",
            "[CIVILITE], vos [SOLDE_POINTS] points bien-être chez [NOM_SECTEUR] vous attendent.",
        ],
        "TRANSPORT": [
            "[CIVILITE], [SOLDE_POINTS] points pour votre prochain trajet avec [NOM_SECTEUR]!",
            "[CIVILITE], allégez le billet : [SOLDE_POINTS] points chez [NOM_SECTEUR].",
        ],
    },
    "en": {
        "RETAIL": [
            "[CIVILITE], your [SOLDE_POINTS] shop points await at [NOM_SECTEUR].",
            "[CIVILITE], redeem [SOLDE_POINTS] points at [NOM_SECTEUR] today!",
        ],
        "HEALTH": [
            "[CIVILITE], your [SOLDE_POINTS] wellness points are ready at [NOM_SECTEUR].",
            "[CIVILITE], take care — [SOLDE_POINTS] points wait at [NOM_SECTEUR].",
        ],
        "TRANSPORT": [
            "[CIVILITE], [SOLDE_POINTS] points toward your next trip with [NOM_SECTEUR]!",
            "[CIVILITE], soften the fare: [SOLDE_POINTS] points at [NOM_SECTEUR].",
        ],
    },
    "camfranglais": {
        "RETAIL": [
            "[CIVILITE], tes [SOLDE_POINTS] points dey ready chez [NOM_SECTEUR] — go check!",
            "[CIVILITE], go redeem [SOLDE_POINTS] points for shop chez [NOM_SECTEUR] wack!",
            "[CIVILITE], yo bro — [SOLDE_POINTS] nkap points dey wait chez [NOM_SECTEUR]!",
        ],
        "HEALTH": [
            "[CIVILITE], body fine? [SOLDE_POINTS] points dey wait chez [NOM_SECTEUR].",
            "[CIVILITE], ta santé — go use [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
        ],
        "TRANSPORT": [
            "[CIVILITE], [SOLDE_POINTS] points fit soft ton trajet avec [NOM_SECTEUR]!",
            "[CIVILITE], bus dey go — use [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
        ],
    },
    "pidgin": {
        "RETAIL": [
            "[CIVILITE], your [SOLDE_POINTS] points dey wait for [NOM_SECTEUR]. Make e soft!",
            "[CIVILITE], go redeem [SOLDE_POINTS] points for shop for [NOM_SECTEUR]!",
        ],
        "HEALTH": [
            "[CIVILITE], how body? [SOLDE_POINTS] points dey ready for [NOM_SECTEUR].",
            "[CIVILITE], make body fine — use [SOLDE_POINTS] points for [NOM_SECTEUR]!",
        ],
        "TRANSPORT": [
            "[CIVILITE], [SOLDE_POINTS] points fit cover your ride with [NOM_SECTEUR]!",
            "[CIVILITE], e don time — use [SOLDE_POINTS] points for [NOM_SECTEUR]!",
        ],
    },
}

_STYLE_SMS_POOL: dict[str, list[str]] = {
    "camfranglais": [
        "[CIVILITE], go check tes [SOLDE_POINTS] points chez [NOM_SECTEUR] before e expire!",
        "[CIVILITE], weh bro — [SOLDE_POINTS] points dey wait chez [NOM_SECTEUR], soft deal!",
        "[CIVILITE], yo — redeem [SOLDE_POINTS] points for shop chez [NOM_SECTEUR] wack!",
        "[CIVILITE], afta tu forget: [SOLDE_POINTS] points ready chez [NOM_SECTEUR]!",
    ],
    "pidgin": [
        "[CIVILITE], abeg check your [SOLDE_POINTS] points for [NOM_SECTEUR]!",
        "[CIVILITE], your [SOLDE_POINTS] points dey wait — make e soft for [NOM_SECTEUR]!",
    ],
}


def _system_for(lang: str) -> str:
    return f"{_SYSTEM}\nLangue: {lang}\nStyle: {guideline_for(lang)}"


def _wrap_phrase_as_sms(phrase: str) -> str:
    """Transforme une phrase lexique en template SMS Zero-PII."""
    text = phrase.strip()
    if contains_vulgarity(text):
        text = "tes points dey ready — go check today"
    if "[CIVILITE]" not in text:
        text = f"[CIVILITE], {text[0].lower() + text[1:] if text else text}"
    if "[SOLDE_POINTS]" not in text:
        text = text.replace("vos points", "[SOLDE_POINTS] points", 1)
        text = text.replace("Vos points", "[SOLDE_POINTS] points", 1)
        text = text.replace("your points", "[SOLDE_POINTS] points", 1)
        text = text.replace("Your points", "[SOLDE_POINTS] points", 1)
        text = text.replace("tes points", "[SOLDE_POINTS] points", 1)
        text = text.replace("Tes points", "[SOLDE_POINTS] points", 1)
        if "[SOLDE_POINTS]" not in text:
            text = text.rstrip(".!") + " ([SOLDE_POINTS] pts)."
    if "[NOM_SECTEUR]" not in text:
        text = text.rstrip(".!") + " chez [NOM_SECTEUR]."
    if len(text) > 160:
        text = text[:157] + "..."
    return text


def _user_prompt(sector: str, lang: str, tone: str, score: float) -> str:
    return (
        f"Génère un template SMS fidélité Zero-PII.\n"
        f"Secteur cible: {sector}\n"
        f"Langue: {lang}\n"
        f"Ton: {tone}\n"
        f"Score d'incitation: {score:.2f}/1.0\n"
        f"IMPORTANT: placeholders littéraux uniquement. Pas de vulgarité."
    )


def _guess_lang_from_text(text: str) -> str:
    low = text.lower()
    pidgin_hits = sum(1 for t in ("abeg", " make ", "dem dey", "for you") if t in low)
    camf_hits = sum(
        1 for t in ("weh", "wack", "nkap", "bolot", "comot", "ça dit", "ton ") if t in low
    )
    if camf_hits > pidgin_hits and camf_hits > 0:
        return "camfranglais"
    if pidgin_hits > 0:
        return "pidgin"
    if any(ch in low for ch in ("é", "è", "à", "vous ", "vos ")):
        return "fr"
    return "camfranglais"


def _read_parquet_rows(path: Path, max_rows: int) -> list[dict]:
    """Charge un parquet via pyarrow ou pandas (schéma libre)."""
    try:
        import pyarrow.parquet as pq

        table = pq.read_table(path)
        if table.num_rows == 0:
            return []
        n = min(max_rows * 3, table.num_rows)  # oversample then filter
        return table.slice(0, n).to_pylist()
    except Exception:
        pass
    try:
        import pandas as pd

        df = pd.read_parquet(path)
        return df.head(max_rows * 3).to_dict(orient="records")
    except Exception as exc:  # noqa: BLE001
        print(f"WARN: lecture parquet impossible ({exc})")
        return []


def _extract_texts_from_row(row: dict) -> list[str]:
    texts: list[str] = []
    lower_map = {str(k).lower(): v for k, v in row.items()}
    for key in _TEXT_COLUMN_CANDIDATES:
        val = lower_map.get(key)
        if isinstance(val, str) and val.strip():
            texts.append(val.strip())
    if texts:
        return texts
    for val in row.values():
        if isinstance(val, str) and val.strip():
            texts.append(val.strip())
    return texts


def examples_from_parquet(
    path: Path,
    rng: random.Random,
    max_rows: int = 400,
) -> list[dict]:
    """Transforme des extraits corpus safe en exemples style → SMS Zero-PII."""
    if not path.is_file():
        return []
    rows = _read_parquet_rows(path, max_rows=max_rows)
    examples: list[dict] = []
    seen: set[str] = set()
    for row in rows:
        if len(examples) >= max_rows:
            break
        for raw in _extract_texts_from_row(row):
            if not is_corpus_snippet_safe(raw):
                continue
            key = raw.lower()
            if key in seen:
                continue
            seen.add(key)
            lang = _guess_lang_from_text(raw)
            pool = _STYLE_SMS_POOL.get(lang) or _STYLE_SMS_POOL["camfranglais"]
            assistant = rng.choice(pool)
            sector = rng.choice(_SECTORS)
            tone = rng.choice(_TONES)
            score = round(rng.uniform(0.4, 0.95), 2)
            examples.append(
                {
                    "messages": [
                        {"role": "system", "content": _system_for(lang)},
                        {
                            "role": "user",
                            "content": (
                                f"Inspire-toi de ce style oral (ne le copie pas brut):\n"
                                f"« {raw[:140]} »\n"
                                + _user_prompt(sector, lang, tone, score)
                            ),
                        },
                        {"role": "assistant", "content": assistant},
                    ],
                    "meta": {
                        "sector": sector,
                        "language": lang,
                        "tone": tone,
                        "source": "parquet_corpus",
                    },
                }
            )
            if len(examples) >= max_rows:
                break
    return examples


def examples_from_glossary(glossary: dict, rng: random.Random) -> list[dict]:
    """Exemples légers à partir des style_examples du glossaire."""
    examples: list[dict] = []
    for raw in glossary.get("style_examples") or []:
        if not is_corpus_snippet_safe(str(raw)):
            continue
        lang = "camfranglais"
        assistant = rng.choice(_STYLE_SMS_POOL["camfranglais"])
        sector = rng.choice(_SECTORS)
        tone = rng.choice(_TONES)
        score = round(rng.uniform(0.45, 0.9), 2)
        examples.append(
            {
                "messages": [
                    {"role": "system", "content": _system_for(lang)},
                    {
                        "role": "user",
                        "content": (
                            f"Inspire-toi de ce style:\n« {raw} »\n"
                            + _user_prompt(sector, lang, tone, score)
                        ),
                    },
                    {"role": "assistant", "content": assistant},
                ],
                "meta": {
                    "sector": sector,
                    "language": lang,
                    "tone": tone,
                    "source": "glossary_style",
                },
            }
        )
    return examples


def examples_from_synth_jsonl(path: Path) -> list[dict]:
    """Fusionne le seed synthétique camerounais (Zero-PII) en ChatML."""
    if not path.is_file():
        return []
    examples: list[dict] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        tmpl = str(row.get("message_template") or "").strip()
        if not tmpl:
            continue
        if contains_vulgarity(tmpl):
            continue
        if not all(v in tmpl for v in ("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]")):
            tmpl = _wrap_phrase_as_sms(tmpl)
        sector = str(row.get("sector") or "").upper()
        if sector not in _SECTORS:
            sector = _SECTOR_MAP.get(
                str(row.get("secteur_cible") or "").lower().strip(), "RETAIL"
            )
        lang = str(row.get("language") or "").lower()
        if lang not in _LANGS:
            lang = _LANG_MAP.get(
                str(row.get("vecteur_linguistique") or "").lower().strip(), "fr"
            )
        tone_raw = str(row.get("ton") or row.get("tone") or "NEUTRAL")
        tone = _TONE_MAP.get(tone_raw, "NEUTRAL")
        try:
            score = float(row.get("score_si", 0.5))
        except (TypeError, ValueError):
            score = 0.5
        event = str(row.get("event_type") or row.get("facteur_calendrier") or "")
        user = _user_prompt(sector, lang, tone, score)
        if event:
            user += f"\nÉvénement calendaire: {event}"
        examples.append(
            {
                "messages": [
                    {"role": "system", "content": _system_for(lang)},
                    {"role": "user", "content": user},
                    {"role": "assistant", "content": tmpl},
                ],
                "meta": {
                    "sector": sector,
                    "language": lang,
                    "tone": tone,
                    "event_type": event,
                    "source": "synth_cameroon",
                },
            }
        )
    return examples


def build_examples(
    lexicon: dict,
    seed: int = 42,
    parquet_path: Path | None = None,
    glossary: dict | None = None,
    parquet_max: int = 400,
    synth_path: Path | None = None,
) -> list[dict]:
    rng = random.Random(seed)
    examples: list[dict] = []
    sectors_data = lexicon.get("sectors") or {}

    for sector in _SECTORS:
        payload = sectors_data.get(sector) or {}
        for lang in _LANGS:
            phrases = payload.get(lang) if isinstance(payload.get(lang), list) else []
            for phrase in phrases:
                if contains_vulgarity(phrase):
                    continue
                tone = rng.choice(_TONES)
                score = round(rng.uniform(0.35, 0.95), 2)
                assistant = _wrap_phrase_as_sms(phrase)
                examples.append(
                    {
                        "messages": [
                            {"role": "system", "content": _system_for(lang)},
                            {"role": "user", "content": _user_prompt(sector, lang, tone, score)},
                            {"role": "assistant", "content": assistant},
                        ],
                        "meta": {
                            "sector": sector,
                            "language": lang,
                            "tone": tone,
                            "source": "lexicon",
                        },
                    }
                )

            for tmpl in (_EXTRA_TEMPLATES.get(lang) or {}).get(sector, []):
                tone = rng.choice(_TONES)
                score = round(rng.uniform(0.4, 1.0), 2)
                examples.append(
                    {
                        "messages": [
                            {"role": "system", "content": _system_for(lang)},
                            {"role": "user", "content": _user_prompt(sector, lang, tone, score)},
                            {"role": "assistant", "content": tmpl},
                        ],
                        "meta": {
                            "sector": sector,
                            "language": lang,
                            "tone": tone,
                            "source": "template",
                        },
                    }
                )

    if glossary:
        examples.extend(examples_from_glossary(glossary, rng))

    if parquet_path:
        examples.extend(examples_from_parquet(parquet_path, rng, max_rows=parquet_max))

    if synth_path:
        examples.extend(examples_from_synth_jsonl(synth_path))

    # Augmentations : mêmes réponses avec scores / tons différents
    base = list(examples)
    for _ in range(2):
        for ex in base:
            clone = json.loads(json.dumps(ex))
            meta = clone["meta"]
            tone = rng.choice(_TONES)
            score = round(rng.uniform(0.3, 1.0), 2)
            meta["tone"] = tone
            # Conserve le préfixe style oral s'il existe
            user_content = clone["messages"][1]["content"]
            if "Inspire-toi" in user_content:
                prefix, _, _rest = user_content.partition("Génère un template")
                clone["messages"][1]["content"] = (
                    prefix + _user_prompt(meta["sector"], meta["language"], tone, score)
                )
            else:
                clone["messages"][1]["content"] = _user_prompt(
                    meta["sector"], meta["language"], tone, score
                )
            clone["meta"]["source"] = meta.get("source", "lexicon") + "+aug"
            examples.append(clone)

    rng.shuffle(examples)
    return examples


def write_jsonl(examples: list[dict], out_path: Path, val_ratio: float = 0.1) -> tuple[int, int]:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    val_path = out_path.with_name(out_path.stem + "_val.jsonl")
    n_val = max(1, int(len(examples) * val_ratio))
    val_set = examples[:n_val]
    train_set = examples[n_val:]

    with out_path.open("w", encoding="utf-8") as f:
        for row in train_set:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    with val_path.open("w", encoding="utf-8") as f:
        for row in val_set:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return len(train_set), len(val_set)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Zero-PII loyalty SMS dataset")
    parser.add_argument("--lexicon", type=Path, default=_DEFAULT_LEXICON)
    parser.add_argument("--glossary", type=Path, default=_DEFAULT_GLOSSARY)
    parser.add_argument("--parquet", type=Path, default=_DEFAULT_PARQUET)
    parser.add_argument("--no-parquet", action="store_true")
    parser.add_argument("--synth", type=Path, default=_DEFAULT_SYNTH)
    parser.add_argument("--no-synth", action="store_true")
    parser.add_argument("--parquet-max", type=int, default=400)
    parser.add_argument("--out", type=Path, default=_DEFAULT_OUT)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    lexicon = json.loads(args.lexicon.read_text(encoding="utf-8"))
    glossary = None
    if args.glossary.is_file():
        glossary = json.loads(args.glossary.read_text(encoding="utf-8"))

    parquet_path = None if args.no_parquet else args.parquet
    synth_path = None if args.no_synth else args.synth
    examples = build_examples(
        lexicon,
        seed=args.seed,
        parquet_path=parquet_path,
        glossary=glossary,
        parquet_max=args.parquet_max,
        synth_path=synth_path,
    )
    n_train, n_val = write_jsonl(examples, args.out)
    print(f"OK — train={n_train} val={n_val} → {args.out}")
    bad = 0
    for ex in examples:
        text = ex["messages"][-1]["content"]
        if "[CIVILITE]" not in text or "[SOLDE_POINTS]" not in text:
            bad += 1
        if contains_vulgarity(text):
            bad += 1
    if bad:
        print(f"WARN: {bad} exemples sans placeholders complets ou non safe")


if __name__ == "__main__":
    main()
