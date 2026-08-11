"""Parse docs/research/Classeur1_files/sheet001.html (export Excel MHTML)
vers un JSON structuré : régions / départements du Cameroun avec vecteurs
ethno-économiques. Politique projet : champ absent ou vide => null.

Usage:  python docs/research/parse_classeur1.py
Sortie: docs/research/cameroon-departments.json
"""
from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "Classeur1_files" / "sheet001.html"
OUT = HERE / "cameroon-departments.json"

# Nombres écrits en toutes lettres ("zero point nine eight" -> 0.98)
_DIGITS = {
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
}


class TableParser(HTMLParser):
    """Reconstruit la grille en résolvant `colspan` **et** `rowspan`
    (Excel fusionne verticalement certaines cellules, ex. tontine partagée
    par plusieurs départements — la valeur est alors répétée)."""

    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None
        self._colspan = 1
        self._rowspan = 1
        # col_index -> [lignes restantes, valeur] pour les rowspans en cours
        self._pending: dict[int, list] = {}

    def _fill_pending(self) -> None:
        """Insère les valeurs héritées des rowspans à la position courante."""
        assert self._row is not None
        while self._pending.get(len(self._row)):
            entry = self._pending[len(self._row)]
            self._row.append(entry[1])
            entry[0] -= 1
            if entry[0] <= 0:
                del self._pending[len(self._row) - 1]

    def handle_starttag(self, tag: str, attrs) -> None:
        if tag == "tr":
            self._row = []
        elif tag == "td" and self._row is not None:
            self._fill_pending()
            self._cell = []
            attr = dict(attrs)
            try:
                self._colspan = max(1, int(attr.get("colspan") or 1))
            except (TypeError, ValueError):
                self._colspan = 1
            try:
                self._rowspan = max(1, int(attr.get("rowspan") or 1))
            except (TypeError, ValueError):
                self._rowspan = 1

    def handle_endtag(self, tag: str) -> None:
        if tag == "td" and self._cell is not None and self._row is not None:
            text = re.sub(r"\s+", " ", "".join(self._cell)).strip()
            start_col = len(self._row)
            for k in range(self._colspan):
                self._row.append(text if k == 0 else "")
                if self._rowspan > 1:
                    self._pending[start_col + k] = [
                        self._rowspan - 1,
                        text if k == 0 else "",
                    ]
            self._cell = None
        elif tag == "tr" and self._row is not None:
            self._fill_pending()
            if any(c.strip() for c in self._row):
                self.rows.append(self._row)
            self._row = None

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell.append(data)


def spelled_to_float(text: str) -> float | None:
    words = re.sub(r"[^a-z ]", " ", text.lower()).split()
    if "point" not in words:
        return None
    idx = words.index("point")
    int_part = "".join(_DIGITS.get(w, "") for w in words[:idx])
    frac_part = "".join(_DIGITS.get(w, "") for w in words[idx + 1:])
    if not int_part and not frac_part:
        return None
    return float(f"{int_part or '0'}.{frac_part or '0'}")


def clean(text: str) -> str | None:
    text = text.replace("\u2011", "-").replace("\u2019", "'").strip()
    if not text or text.lower() in {"not specified", "n/a", "na", "-"}:
        return None
    return text


def num_or_text(text: str) -> float | str | None:
    value = spelled_to_float(text)
    return value if value is not None else clean(text)


def parse_loyalty(text: str | None) -> dict[str, float] | None:
    """'retail 0.95 / health 0.95 / transport 0.80' -> dict, sinon None."""
    if not text:
        return None
    pairs = re.findall(r"([a-zA-Z]+)\s+([0-9]*\.?[0-9]+)", text)
    return {k.lower(): float(v) for k, v in pairs} or None


def split_list(text: str | None) -> list[str] | None:
    if not text:
        return None
    items = [t.strip() for t in re.split(r"[,;/]| et ", text) if t.strip()]
    return items or None


def main() -> None:
    raw = SRC.read_text(encoding="windows-1252", errors="replace")
    parser = TableParser()
    parser.feed(raw)

    # ligne 0 = titre fusionné, ligne 1 = en-têtes, ensuite données (20 col.)
    header_idx = next(
        i for i, r in enumerate(parser.rows) if r and r[0].strip() == "Region"
    )
    data_rows: list[list[str]] = []
    for r in parser.rows[header_idx + 1:]:
        cells = list(r)
        while cells and not cells[-1].replace("\xa0", " ").strip():
            cells.pop()
        if len(cells) == 19:
            # 42 lignes du classeur omettent la colonne « Tontine strength » :
            # réalignement droit (tone / formality / loyalty), tontine = null
            cells = cells[:16] + [""] + cells[16:]
        if len(cells) >= 20:
            data_rows.append(cells)

    departments = []
    for r in data_rows:
        departments.append({
            "region": clean(r[0]),
            "department": clean(r[1]),
            "capital": clean(r[2]),
            "urbanizationIndex": spelled_to_float(r[3]),
            "connectivityIndex": spelled_to_float(r[4]),
            "populationDensityIndex": spelled_to_float(r[5]),
            "officialLanguages": split_list(clean(r[6])),
            "localLanguages": split_list(clean(r[7])),
            "camfranglaisIndex": spelled_to_float(r[8]),
            "pidginIndex": spelled_to_float(r[9]),
            "dominantSectors": split_list(clean(r[10])),
            "commerceProfile": clean(r[11]),
            "mainProducts": split_list(clean(r[12])),
            "agricultureDependency": num_or_text(r[13]),
            "healthPriority": num_or_text(r[14]),
            "mobilityScore": num_or_text(r[15]),
            "tontineStrength": num_or_text(r[16]),
            "preferredTone": clean(r[17]),
            "formality": num_or_text(r[18]),
            "loyaltyPriority": parse_loyalty(clean(r[19])),
        })

    payload = {
        "source": "Classeur1.xlsx (export HTML) — Cameroon Regions & Departments, tabulated ethno-economic vectors",
        "policy": "non-specified = null",
        "count": len(departments),
        "regions": sorted({d["region"] for d in departments if d["region"]}),
        "departments": departments,
    }
    OUT.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"OK {len(departments)} departements -> {OUT}")


if __name__ == "__main__":
    main()
