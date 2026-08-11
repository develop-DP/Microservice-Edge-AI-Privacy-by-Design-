#!/usr/bin/env python3
"""Copie fewshot_incentives.json AI → backend (source de vérité unique)."""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "ai-service" / "data" / "fewshot_incentives.json"
DST = ROOT / "backend-service" / "src" / "main" / "resources" / "fewshot_incentives.json"


def main() -> int:
    if not SRC.is_file():
        print(f"ERR source absente: {SRC}", file=sys.stderr)
        return 1
    DST.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SRC, DST)
    print(f"OK {SRC} -> {DST} ({SRC.stat().st_size} octets)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
