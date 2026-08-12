"""Lecture bas niveau des sources : zip (stdlib) et xlsx (openpyxl paresseux).

`openpyxl` n'est importé qu'au moment de lire un xlsx → importer ce module ne
nécessite pas openpyxl (les tests peuvent skip proprement s'il manque).
"""

from __future__ import annotations

import csv
import io
import json
import logging
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

from .config import TEXT_MEMBER_SUFFIXES

logger = logging.getLogger(__name__)


# ── ZIP ─────────────────────────────────────────────────────────────────────
@dataclass
class ZipEntry:
    name: str
    size: int
    is_dir: bool
    suffix: str


def list_zip_entries(path: Path) -> list[ZipEntry]:
    entries: list[ZipEntry] = []
    with zipfile.ZipFile(path) as zf:
        for info in zf.infolist():
            name = info.filename
            is_dir = name.endswith("/")
            entries.append(
                ZipEntry(
                    name=name,
                    size=info.file_size,
                    is_dir=is_dir,
                    suffix=Path(name).suffix.lower(),
                )
            )
    return entries


def iter_zip_text_members(path: Path):
    """Itère (nom_membre, texte) pour les membres textuels décodables."""
    with zipfile.ZipFile(path) as zf:
        for info in zf.infolist():
            if info.filename.endswith("/"):
                continue
            suffix = Path(info.filename).suffix.lower()
            if suffix not in TEXT_MEMBER_SUFFIXES:
                continue
            try:
                raw = zf.read(info.filename)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Membre zip illisible %s: %s", info.filename, exc)
                continue
            text = raw.decode("utf-8", errors="replace")
            yield info.filename, text


def extract_zip_to(path: Path, dest: Path) -> Path:
    """Extrait le zip dans `dest` (offline) et renvoie `dest`."""
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path) as zf:
        zf.extractall(dest)
    return dest


def iter_text_records(member_name: str, text: str):
    """Convertit un membre texte en lignes/enregistrements exploitables.

    - .json / .jsonl / .ndjson → dicts (ou {"text": ...})
    - .csv / .tsv → dicts par ligne (en-tête = 1re ligne)
    - autres (.txt/.md/.text) → {"text": ligne} par ligne non vide
    """
    suffix = Path(member_name).suffix.lower()
    if suffix in (".jsonl", ".ndjson"):
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                yield {"text": line}
                continue
            yield obj if isinstance(obj, dict) else {"text": str(obj)}
        return
    if suffix == ".json":
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            yield {"text": text.strip()}
            return
        if isinstance(data, list):
            for obj in data:
                yield obj if isinstance(obj, dict) else {"text": str(obj)}
        elif isinstance(data, dict):
            # dict de listes ou dict simple
            values = [v for v in data.values() if isinstance(v, list)]
            if values and all(isinstance(v, list) for v in values):
                for v in values:
                    for item in v:
                        yield item if isinstance(item, dict) else {"text": str(item)}
            else:
                yield data
        return
    if suffix in (".csv", ".tsv"):
        delimiter = "\t" if suffix == ".tsv" else ","
        reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
        for row in reader:
            yield {k: v for k, v in row.items() if k is not None}
        return
    # texte libre
    for line in text.splitlines():
        line = line.strip()
        if line:
            yield {"text": line}


# ── XLSX ────────────────────────────────────────────────────────────────────
@dataclass
class SheetData:
    name: str
    headers: list[str]
    rows: list[dict]
    row_count: int
    truncated: bool = False
    extra_warnings: list[str] = field(default_factory=list)


def _require_openpyxl():
    try:
        import openpyxl  # noqa: F401
    except ImportError as exc:  # pragma: no cover - dépend de l'env
        raise RuntimeError(
            "openpyxl requis pour lire les .xlsx — "
            "pip install -r training/requirements-train.txt"
        ) from exc
    return openpyxl


def read_xlsx(path: Path, max_rows: int | None = None) -> list[SheetData]:
    """Lit toutes les feuilles d'un xlsx en `SheetData` (openpyxl read_only)."""
    openpyxl = _require_openpyxl()
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheets: list[SheetData] = []
    try:
        for ws in wb.worksheets:
            headers: list[str] = []
            rows: list[dict] = []
            row_count = 0
            truncated = False
            for i, raw_row in enumerate(ws.iter_rows(values_only=True)):
                if i == 0:
                    headers = _clean_headers(raw_row)
                    continue
                if raw_row is None or all(c is None for c in raw_row):
                    continue
                row_count += 1
                if max_rows is not None and len(rows) >= max_rows:
                    truncated = True
                    continue
                rows.append(_row_to_dict(headers, raw_row))
            sheets.append(
                SheetData(
                    name=ws.title,
                    headers=headers,
                    rows=rows,
                    row_count=row_count,
                    truncated=truncated,
                )
            )
    finally:
        wb.close()
    return sheets


def _clean_headers(raw_row) -> list[str]:
    headers: list[str] = []
    for i, cell in enumerate(raw_row or ()):
        if cell is None or str(cell).strip() == "":
            headers.append(f"col_{i}")
        else:
            headers.append(str(cell).strip())
    return headers


def _row_to_dict(headers: list[str], raw_row) -> dict:
    out: dict = {}
    for i, value in enumerate(raw_row or ()):
        key = headers[i] if i < len(headers) else f"col_{i}"
        out[key] = value
    return out


def pick_primary_sheet(sheets: list[SheetData]) -> SheetData | None:
    """Choisit la feuille la plus « pleine » (plus de lignes de données)."""
    non_empty = [s for s in sheets if s.row_count > 0]
    if not non_empty:
        return sheets[0] if sheets else None
    return max(non_empty, key=lambda s: (s.row_count, len(s.headers)))
