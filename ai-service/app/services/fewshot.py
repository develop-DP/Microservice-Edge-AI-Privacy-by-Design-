"""Few-shot Zero-PII pour prompts chat / generate (miroir backend FewShotLibrary)."""

from __future__ import annotations

import json
import logging
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_shots: list[dict] | None = None
_MAX = 4


def _path() -> Path:
    return Path(settings.lexicon_path).resolve().parent / "fewshot_incentives.json"


def _load() -> list[dict]:
    global _shots
    if _shots is not None:
        return _shots
    path = _path()
    if not path.is_file():
        logger.warning("Few-shot file missing: %s", path)
        _shots = []
        return _shots
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        examples = data.get("examples") or []
        _shots = [e for e in examples if isinstance(e, dict) and e.get("template")]
    except Exception as exc:  # noqa: BLE001
        logger.warning("Few-shot load failed: %s", exc)
        _shots = []
    return _shots


def select(
    sector: str | None,
    language_code: str | None,
    event_type: str | None = None,
    max_shots: int = _MAX,
    source_sector: str | None = None,
    lifecycle: str | None = None,
    reward: str | None = None,
) -> list[str]:
    """Sélectionne des templates few-shot (sector, langue, event, lifecycle, reward, cross)."""
    sector_name = (sector or "RETAIL").upper()
    source_name = (source_sector or "").upper()
    lang = (language_code or "fr").lower()
    event = (event_type or "NORMAL").upper()
    life = (lifecycle or "").upper()
    rew = (reward or "").upper()
    cross = bool(source_name and source_name != sector_name)

    def rank(s: dict) -> int:
        score = 0
        if str(s.get("language", "")).lower() == lang:
            score += 4
        if str(s.get("sector", "")).upper() == sector_name:
            score += 3
        ev = str(s.get("event_type", "NORMAL")).upper()
        if ev == event:
            score += 2
        elif ev == "NORMAL":
            score += 1
        shot_life = str(s.get("lifecycle") or "").upper()
        if life and shot_life == life:
            score += 5
        elif shot_life:
            score -= 2
        shot_rew = str(s.get("reward") or "").upper()
        if rew and shot_rew == rew:
            score += 4
        elif shot_rew:
            score -= 1
        shot_cross = str(s.get("cross_sector") or "").upper()
        if cross and shot_cross == sector_name and str(s.get("sector", "")).upper() == source_name:
            score += 6
        elif shot_cross and not cross:
            score -= 3
        return score

    ranked = sorted(_load(), key=rank, reverse=True)
    out = [
        str(s["template"])
        for s in ranked
        if str(s.get("language", "")).lower() == lang and rank(s) > 0
    ][: max(1, max_shots)]
    return out


def format_block(
    sector: str | None,
    language_code: str | None,
    event_type: str | None = None,
    source_sector: str | None = None,
    lifecycle: str | None = None,
    reward: str | None = None,
    max_shots: int = _MAX,
) -> str:
    if max_shots <= 0:
        return ""
    shots = select(
        sector,
        language_code,
        event_type,
        max_shots=max_shots,
        source_sector=source_sector,
        lifecycle=lifecycle,
        reward=reward,
    )
    if not shots:
        return ""
    return "\nExemples (few-shot Zero-PII):\n" + "\n".join(f"- {t}" for t in shots)
