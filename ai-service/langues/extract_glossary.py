#!/usr/bin/env python3
"""Extrait un glossaire camfranglais SMS-safe depuis les sources langues/.

Usage:
  python extract_glossary.py
  python extract_glossary.py --wiki "Camfranglais — Wikipédia.htm" --out ../data/camfranglais_glossary.json
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_DEFAULT_WIKI = _ROOT / "Camfranglais — Wikipédia.htm"
_DEFAULT_OUT = _ROOT.parent / "data" / "camfranglais_glossary.json"

# Lemmes FR exclus (sexualité, drogue, insultes, violence, slurs) — aligné language_style
_BLOCKED_FR = frozenset(
    {
        "baiser",
        "accoucher",
        "avort",
        "caca",
        "chat",
        "draguer",
        "drogue",
        "efféminé",
        "faire l'amour",
        "fesses",
        "homosexuel",
        "insulte",
        "prostituée",
        "seins",
        "battre",
        "taper",
        "menacer",
        "sorcellerie",
        "sorcier",
        "arnaqueur",
        "prison",
        "odeur",
        "omonime",
    }
)

_BLOCKED_FORM_RE = re.compile(
    r"\b(niass|fom|mbinda|tchouker|poussi|banga|njap|pédé|ndepso|"
    r"bobis|mbock|nak|basta|kosh|wishman)\b",
    re.IGNORECASE,
)

_LI_RE = re.compile(
    r"<li[^>]*>(.*?)</li>",
    re.IGNORECASE | re.DOTALL,
)
_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")


def _strip_html(fragment: str) -> str:
    text = _TAG_RE.sub(" ", fragment)
    text = html.unescape(text)
    text = text.replace("\xa0", " ")
    return _SPACE_RE.sub(" ", text).strip()


def _is_blocked_fr(fr: str) -> bool:
    low = fr.lower().strip()
    for blocked in _BLOCKED_FR:
        if blocked in low:
            return True
    return False


def extract_entries(wiki_html: str) -> list[dict]:
    """Parse le dictionnaire FR → camfranglais de la page Wikipédia."""
    # Limite à la section dictionnaire si possible
    start = wiki_html.find("Dictionnaire_des_équivalents")
    end = wiki_html.find("Quelques_mots_et_expressions_typiques")
    section = wiki_html[start:end] if start >= 0 and end > start else wiki_html

    entries: list[dict] = []
    seen: set[str] = set()
    for match in _LI_RE.finditer(section):
        raw = _strip_html(match.group(1))
        if ":" not in raw:
            continue
        fr, forms_raw = raw.split(":", 1)
        fr = fr.strip()
        if not fr or len(fr) > 60:
            continue
        if _is_blocked_fr(fr):
            continue
        forms = []
        for part in re.split(r"[,/;]", forms_raw):
            form = part.strip(" .")
            # Retire notes entre parenthèses
            form = re.sub(r"\([^)]*\)", "", form).strip(" .")
            if not form or len(form) > 40:
                continue
            if _BLOCKED_FORM_RE.search(form):
                continue
            forms.append(form)
        if not forms:
            continue
        key = fr.lower()
        if key in seen:
            continue
        seen.add(key)
        entries.append({"fr": fr, "forms": forms, "sms_safe": True})
    return entries


def build_glossary(entries: list[dict], existing: dict | None = None) -> dict:
    base = existing or {}
    return {
        "source": base.get(
            "source",
            "ai-service/langues (Wikipédia Camfranglais + docs académiques)",
        ),
        "language": "camfranglais",
        "aka": base.get("aka", ["mboa", "francamglais"]),
        "distinction": base.get(
            "distinction",
            {
                "camfranglais": (
                    "Parler urbain hybride FR + EN + pidgin + langues locales "
                    "(base française)."
                ),
                "pidgin": (
                    "Pidgin-english camerounais (base anglaise), "
                    "distinct du camfranglais."
                ),
            },
        ),
        "style_notes": base.get(
            "style_notes",
            [
                "Camfranglais (mboa): code-switching FR/EN/pidgin.",
                "Ton SMS fidélité: familier, jamais vulgaire.",
                "Zero-PII: placeholders littéraux uniquement.",
            ],
        ),
        "entries": entries,
        "style_examples": base.get("style_examples", []),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract SMS-safe camfranglais glossary")
    parser.add_argument("--wiki", type=Path, default=_DEFAULT_WIKI)
    parser.add_argument("--out", type=Path, default=_DEFAULT_OUT)
    parser.add_argument(
        "--merge",
        type=Path,
        default=None,
        help="Fusionne style_notes / examples depuis un glossaire existant",
    )
    args = parser.parse_args()

    if not args.wiki.is_file():
        print(f"Wiki introuvable: {args.wiki}", file=sys.stderr)
        return 1

    existing = None
    merge_path = args.merge or (args.out if args.out.is_file() else None)
    if merge_path and merge_path.is_file():
        existing = json.loads(merge_path.read_text(encoding="utf-8"))

    html_text = args.wiki.read_text(encoding="utf-8", errors="replace")
    entries = extract_entries(html_text)
    glossary = build_glossary(entries, existing)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(glossary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"OK — {len(entries)} entrées → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
