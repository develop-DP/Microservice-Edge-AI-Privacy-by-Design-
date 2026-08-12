#!/usr/bin/env python3
"""Enrichit le seed synthétique via l'API locale /generate (GGUF) si disponible.

Sans GGUF / API : no-op — le seed curaté synthetic_cameroon_incentives.jsonl suffit.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_PROMPT = _ROOT / "prompts" / "synth_cameroon_incentives.txt"
_OUT = _ROOT / "dataset" / "synthetic_cameroon_incentives.jsonl"


def _call_generate(base_url: str, prompt: str, timeout: float = 120.0) -> str | None:
    body = json.dumps(
        {
            "prompt": prompt,
            "max_tokens": 2048,
            "temperature": 0.7,
            "apply_guardrails": False,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/generate",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("text") or data.get("generated_text") or data.get("template")
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"WARN: /generate indisponible ({exc}) — seed curaté inchangé", file=sys.stderr)
        return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Optional synth seed enrichment via local SLM")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--prompt", type=Path, default=_PROMPT)
    parser.add_argument("--out", type=Path, default=_OUT)
    parser.add_argument("--append", action="store_true", help="Append parsed lines to existing seed")
    args = parser.parse_args()

    if not args.prompt.is_file():
        print(f"ERR: prompt manquant: {args.prompt}", file=sys.stderr)
        sys.exit(1)

    prompt = args.prompt.read_text(encoding="utf-8")
    raw = _call_generate(args.base_url, prompt)
    if not raw:
        print(f"OK — aucune génération ; conservez {args.out}")
        return

    # Extrait les objets JSON ligne par ligne ou blocs {…}
    lines: list[str] = []
    for line in raw.splitlines():
        s = line.strip().rstrip(",")
        if s.startswith("{") and s.endswith("}"):
            try:
                json.loads(s)
                lines.append(s)
            except json.JSONDecodeError:
                continue

    if not lines:
        print("WARN: aucun JSON valide extrait de la réponse SLM", file=sys.stderr)
        return

    args.out.parent.mkdir(parents=True, exist_ok=True)
    mode = "a" if args.append and args.out.is_file() else "w"
    with args.out.open(mode, encoding="utf-8") as f:
        for s in lines:
            f.write(s + "\n")
    print(f"OK — {len(lines)} lignes → {args.out} (mode={mode})")


if __name__ == "__main__":
    main()
