"""CLI du module d'import EdgeAI.

Exemples (depuis ai-service/, cmd.exe) :
  python -m training.import_module --inspect
  python -m training.import_module
  python -m training.import_module --input-dir "%USERPROFILE%\\Downloads"
  python -m training.import_module --only clients,guardrails
  python -m training.import_module --strict-pii --ingest-qdrant
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from .config import (
    DEFAULT_DOWNLOADS_DIR,
    DEFAULT_INCOMING_DIR,
    DEFAULT_OUTPUT_DIR,
    SOURCE_SPECS,
    ImportPaths,
)
from . import pipeline

_VALID_KEYS = tuple(spec.key for spec in SOURCE_SPECS)


def _parse_only(value: str | None) -> list[str] | None:
    if not value:
        return None
    keys = [k.strip().lower() for k in value.split(",") if k.strip()]
    invalid = [k for k in keys if k not in _VALID_KEYS]
    if invalid:
        raise SystemExit(
            f"--only : clés invalides {invalid}. Valides: {list(_VALID_KEYS)}"
        )
    return keys


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="python -m training.import_module",
        description="Import offline (batch) des documents EdgeAI → artefacts Zero-PII.",
    )
    p.add_argument(
        "--input-dir",
        type=Path,
        default=DEFAULT_DOWNLOADS_DIR,
        help=f"Dossier source secondaire (défaut: {DEFAULT_DOWNLOADS_DIR}).",
    )
    p.add_argument(
        "--incoming-dir",
        type=Path,
        default=DEFAULT_INCOMING_DIR,
        help=f"Dossier de dépôt prioritaire (défaut: {DEFAULT_INCOMING_DIR}).",
    )
    p.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Dossier de sortie (défaut: {DEFAULT_OUTPUT_DIR}).",
    )
    p.add_argument(
        "--inspect",
        action="store_true",
        help="Dry-run : imprime la structure détectée, n'écrit rien.",
    )
    p.add_argument(
        "--only",
        type=str,
        default=None,
        help=f"Sous-ensemble séparé par des virgules parmi {list(_VALID_KEYS)}.",
    )
    p.add_argument(
        "--max-rows",
        type=int,
        default=None,
        help="Limite de lignes lues par feuille xlsx (défaut: toutes).",
    )
    p.add_argument(
        "--strict-pii",
        action="store_true",
        help="RAG : rédige aussi les bigrammes 'Nom Prénom' (par défaut: flag seul).",
    )
    p.add_argument(
        "--ingest-qdrant",
        action="store_true",
        help="Après import, upsert les chunks RAG dans Qdrant (best-effort, batch).",
    )
    p.add_argument("--quiet", action="store_true", help="Réduit la verbosité des logs.")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.WARNING if args.quiet else logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
    )
    only = _parse_only(args.only)

    paths = ImportPaths(
        incoming_dir=args.incoming_dir,
        input_dir=args.input_dir,
        output_dir=args.out_dir,
    )

    if args.inspect:
        pipeline.inspect(paths, only=only)
        return 0

    summary = pipeline.run(
        paths,
        only=only,
        max_rows=args.max_rows,
        strict_pii=args.strict_pii,
        ingest_qdrant=args.ingest_qdrant,
    )

    print("")
    print("=" * 68)
    print("RÉSUMÉ IMPORT")
    print("=" * 68)
    for key, res in summary.get("results", {}).items():
        status = res.get("status", "?")
        print(f"  [{status}] {key}")
        for field_name in (
            "chunks_written",
            "examples_total",
            "train",
            "val",
            "records_written",
            "count",
            "total",
            "matched",
            "mismatched",
            "pii_cells_scrubbed",
        ):
            if field_name in res:
                print(f"       {field_name} = {res[field_name]}")
        for w in res.get("warnings", []) or []:
            print(f"       ! {w}")
    if summary.get("missing"):
        print(f"  (introuvables) : {summary['missing']}")
    print(f"\nRésumé complet : {summary.get('summary_file')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
