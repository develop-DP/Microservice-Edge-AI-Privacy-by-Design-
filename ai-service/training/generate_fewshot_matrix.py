#!/usr/bin/env python3
"""Génère les few-shots manquants (sector × langue × événement) Zero-PII.

Usage:
  python generate_fewshot_matrix.py
  python generate_fewshot_matrix.py --apply   # merge dans fewshot_incentives.json

N'écrase jamais un template existant (clé sector|language|event_type|lifecycle|reward|cross).
"""

from __future__ import annotations

import argparse
import json
import os
import tempfile
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]
_BACKEND = _ROOT / "backend-service" / "src" / "main" / "resources" / "fewshot_incentives.json"
_AI = _ROOT / "ai-service" / "data" / "fewshot_incentives.json"


def _safe_write(path: Path, text: str) -> None:
    """Write *text* to *path* using atomic temp-file rename.

    Avoids ``OSError: [Errno 22] Invalid argument`` that pathlib.write_text()
    can trigger on OneDrive-synced Windows directories.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    data = text.encode("utf-8")
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), suffix=".tmp")
    try:
        os.write(fd, data)
        os.close(fd)
        fd = -1  # mark closed
        # On Windows, target must not exist for os.rename
        if path.exists():
            os.replace(tmp, str(path))
        else:
            os.rename(tmp, str(path))
    except BaseException:
        if fd >= 0:
            os.close(fd)
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise

SECTORS = ["RETAIL", "HEALTH", "TRANSPORT", "BANKING", "TELCO", "EDUCATION", "HOSPITALITY"]
LANGS = ["fr", "en", "camfranglais", "pidgin"]
EVENTS = [
    "PAYDAY",
    "MARKET_DAY",
    "TONTINE",
    "FESTIVAL",
    "FUNERAL",
    "NORMAL",
    "PAYDAY_TONTINE",
    "BACK_TO_SCHOOL",
    "HARVEST",
    "RAMADAN",
    "DIASPORA_RETURN",
]

# Templates de base par (langue, événement) — placeholders littéraux
_TEMPLATES: dict[tuple[str, str], str] = {
    ("fr", "PAYDAY"): "[CIVILITE], apres la paie : [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("fr", "MARKET_DAY"): "[CIVILITE], jour de marche — [SOLDE_POINTS] points utilisables chez [NOM_SECTEUR].",
    ("fr", "TONTINE"): "[CIVILITE], tontine approche — [SOLDE_POINTS] points chez [NOM_SECTEUR] quand vous etes pret.",
    ("fr", "FESTIVAL"): "[CIVILITE], bonne fete ! [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("fr", "FUNERAL"): "[CIVILITE], nous pensons a vous. [SOLDE_POINTS] points chez [NOM_SECTEUR] sans pression.",
    ("fr", "NORMAL"): "[CIVILITE], vos [SOLDE_POINTS] points sont disponibles chez [NOM_SECTEUR].",
    ("fr", "PAYDAY_TONTINE"): "[CIVILITE], paie et tontine : apres cotisation, [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("fr", "BACK_TO_SCHOOL"): "[CIVILITE], rentree scolaire — [SOLDE_POINTS] points pour les fournitures chez [NOM_SECTEUR].",
    ("fr", "HARVEST"): "[CIVILITE], apres la recolte : [SOLDE_POINTS] points a valoriser chez [NOM_SECTEUR].",
    ("fr", "RAMADAN"): "[CIVILITE], pendant le Ramadan — [SOLDE_POINTS] points utiles chez [NOM_SECTEUR], a votre rythme.",
    ("fr", "DIASPORA_RETURN"): "[CIVILITE], bon retour — [SOLDE_POINTS] points pour les retrouvailles chez [NOM_SECTEUR].",
    ("en", "PAYDAY"): "[CIVILITE], payday is here — [SOLDE_POINTS] points ready at [NOM_SECTEUR].",
    ("en", "MARKET_DAY"): "[CIVILITE], market day — use [SOLDE_POINTS] points at [NOM_SECTEUR].",
    ("en", "TONTINE"): "[CIVILITE], tontine soon — [SOLDE_POINTS] points wait at [NOM_SECTEUR].",
    ("en", "FESTIVAL"): "[CIVILITE], happy celebrations! [SOLDE_POINTS] points at [NOM_SECTEUR].",
    ("en", "FUNERAL"): "[CIVILITE], thinking of you. [SOLDE_POINTS] points at [NOM_SECTEUR] whenever ready.",
    ("en", "NORMAL"): "[CIVILITE], your [SOLDE_POINTS] points are available at [NOM_SECTEUR].",
    ("en", "PAYDAY_TONTINE"): "[CIVILITE], payday meets tontine — after dues, [SOLDE_POINTS] points at [NOM_SECTEUR].",
    ("en", "BACK_TO_SCHOOL"): "[CIVILITE], back to school — [SOLDE_POINTS] points for supplies at [NOM_SECTEUR].",
    ("en", "HARVEST"): "[CIVILITE], harvest season — [SOLDE_POINTS] points ready at [NOM_SECTEUR].",
    ("en", "RAMADAN"): "[CIVILITE], during Ramadan — [SOLDE_POINTS] points at [NOM_SECTEUR], at your pace.",
    ("en", "DIASPORA_RETURN"): "[CIVILITE], welcome back — [SOLDE_POINTS] points for reunions at [NOM_SECTEUR].",
    ("camfranglais", "PAYDAY"): "[CIVILITE], apres salary — [SOLDE_POINTS] points dey chez [NOM_SECTEUR]!",
    ("camfranglais", "MARKET_DAY"): "[CIVILITE], marche day — go use [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("camfranglais", "TONTINE"): "[CIVILITE], njangi day — soft; [SOLDE_POINTS] points wait chez [NOM_SECTEUR].",
    ("camfranglais", "FESTIVAL"): "[CIVILITE], saison sweet — [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
    ("camfranglais", "FUNERAL"): "[CIVILITE], on est avec vous — [SOLDE_POINTS] points dey chez [NOM_SECTEUR].",
    ("camfranglais", "NORMAL"): "[CIVILITE], ton solde dey — [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("camfranglais", "PAYDAY_TONTINE"): "[CIVILITE], salary + njangi — soft d'abord, puis [SOLDE_POINTS] points chez [NOM_SECTEUR].",
    ("camfranglais", "BACK_TO_SCHOOL"): "[CIVILITE], rentree dey — [SOLDE_POINTS] points pour les cahiers chez [NOM_SECTEUR].",
    ("camfranglais", "HARVEST"): "[CIVILITE], recolte done — [SOLDE_POINTS] points a go use chez [NOM_SECTEUR].",
    ("camfranglais", "RAMADAN"): "[CIVILITE], Ramadan soft — [SOLDE_POINTS] points dey chez [NOM_SECTEUR].",
    ("camfranglais", "DIASPORA_RETURN"): "[CIVILITE], welcome back — [SOLDE_POINTS] points pour la famille chez [NOM_SECTEUR].",
    ("pidgin", "PAYDAY"): "[CIVILITE], salary don enter — [SOLDE_POINTS] points dey at [NOM_SECTEUR].",
    ("pidgin", "MARKET_DAY"): "[CIVILITE], market day — go use [SOLDE_POINTS] points at [NOM_SECTEUR].",
    ("pidgin", "TONTINE"): "[CIVILITE], tontine day — [SOLDE_POINTS] points wait at [NOM_SECTEUR].",
    ("pidgin", "FESTIVAL"): "[CIVILITE], celebrate! [SOLDE_POINTS] points dey at [NOM_SECTEUR].",
    ("pidgin", "FUNERAL"): "[CIVILITE], we dey with you — [SOLDE_POINTS] points at [NOM_SECTEUR] when ready.",
    ("pidgin", "NORMAL"): "[CIVILITE], your [SOLDE_POINTS] points don wait at [NOM_SECTEUR].",
    ("pidgin", "PAYDAY_TONTINE"): "[CIVILITE], salary and tontine same day — settle first, then [SOLDE_POINTS] points at [NOM_SECTEUR].",
    ("pidgin", "BACK_TO_SCHOOL"): "[CIVILITE], school dey start — [SOLDE_POINTS] points for books at [NOM_SECTEUR].",
    ("pidgin", "HARVEST"): "[CIVILITE], harvest season — [SOLDE_POINTS] points ready at [NOM_SECTEUR].",
    ("pidgin", "RAMADAN"): "[CIVILITE], for Ramadan — [SOLDE_POINTS] points at [NOM_SECTEUR], take am soft.",
    ("pidgin", "DIASPORA_RETURN"): "[CIVILITE], welcome back home — [SOLDE_POINTS] points at [NOM_SECTEUR] for family.",
}


def _key(ex: dict) -> str:
    return "|".join(
        [
            str(ex.get("sector", "")),
            str(ex.get("language", "")),
            str(ex.get("event_type", "NORMAL")),
            str(ex.get("lifecycle") or ""),
            str(ex.get("reward") or ""),
            str(ex.get("cross_sector") or ""),
        ]
    )


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def missing_base_combos(existing: list[dict]) -> list[dict]:
    present = {_key(e) for e in existing}
    out: list[dict] = []
    for sector in SECTORS:
        for lang in LANGS:
            for event in EVENTS:
                stub = {
                    "sector": sector,
                    "language": lang,
                    "event_type": event,
                    "template": _TEMPLATES[(lang, event)],
                }
                if _key(stub) not in present:
                    out.append(stub)
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Merge into backend + AI JSON")
    parser.add_argument("--out-report", type=Path, default=None)
    args = parser.parse_args()

    data = load(_BACKEND)
    examples = list(data.get("examples") or [])
    gaps = missing_base_combos(examples)
    report = {
        "existing": len(examples),
        "missing_base_combos": len(gaps),
        "coverage_target": len(SECTORS) * len(LANGS) * len(EVENTS),
        "sample_missing": gaps[:10],
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))

    if args.out_report:
        args.out_report.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    if not args.apply:
        print("Dry-run only. Re-run with --apply to merge.")
        return

    examples.extend(gaps)
    data["examples"] = examples
    data.setdefault("meta", {})["coverage"] = (
        f"{len(SECTORS)} secteurs x {len(LANGS)} langues x {len(EVENTS)} evenements "
        f"(base) + lifecycle/reward/cross overlays"
    )
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    _safe_write(_BACKEND, payload)
    _safe_write(_AI, payload)
    print(f"Applied: {len(gaps)} templates -> {_BACKEND} and {_AI}")


if __name__ == "__main__":
    main()
