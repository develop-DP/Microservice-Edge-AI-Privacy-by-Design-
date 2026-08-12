"""One-shot: parquet preview, Camfranglais dictionary, PDF peek."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARQUET = ROOT / "train-00000-of-00001.parquet"
HTML = ROOT / "Camfranglais — Wikipédia.htm"
OUT_PREVIEW = ROOT / "_parquet_preview.json"
OUT_DICT = ROOT.parent / "data" / "camfranglais_dictionary.json"
PDFS = [ROOT / "shsconf_cmlf2016_03003.pdf", ROOT / "9.pdf"]

UNSAFE_RE = re.compile(
    r"|".join(
        [
            r"\b(sexe?|sexuel|baiser|niqu|foutre|couill|bite|chatte|cul\b|prostitu|porno",
            r"|merde|connard|salop|pute|encul|batard|debil|con\b|conne",
            r"|beuh|shit|weed|cocain|hero|drogue|joint\b|defonce",
            r"|assassin|tuer|arme\b|vol\b|voleur)",
        ]
    ),
    re.I,
)

SMS_GLOSSARY_HINTS = re.compile(
    r"aller|venir|attendre|acheter|magasin|boutique|ami|amie|bon|bien|merci|bonjour|salut|"
    r"argent|monnaie|payer|offre|promo|point|fidél|client|attente|go\b|come|wait|buy|shop|"
    r"friend|good|money|thank|hello|dey|fine|chop|massa|njangi|waka|see|look|give|take|"
    r"today|demain|maintenant|here|there|ici|là",
    re.I,
)


def is_safe(text: str) -> bool:
    t = (text or "").strip()
    if not t or UNSAFE_RE.search(t):
        return False
    return True


def inspect_parquet() -> dict:
    import pandas as pd

    df = pd.read_parquet(PARQUET)
    cols = list(df.columns)
    dtypes = {c: str(df[c].dtype) for c in cols}
    samples = json.loads(df.head(5).to_json(orient="records", force_ascii=False))

    text_cols = [c for c in cols if df[c].dtype == object or str(df[c].dtype) == "string"]
    lang_bits: list[str] = []
    for c in text_cols[:6]:
        for v in df[c].dropna().astype(str).head(20):
            if re.search(r"\b(go|dey|waka|chop|fine|massa|njangi|for\s+go)\b", v, re.I):
                lang_bits.append("camfranglais/code-mixed EN-FR")
                break
            if re.search(r"\b(pidgin|dem dey|na im|wetin|abeg)\b", v, re.I):
                lang_bits.append("nigerian pidgin / english mix")
                break
            if re.search(r"[àâäéèêëïîôùûüç]", v):
                lang_bits.append("french")
                break
    language_guess = ", ".join(dict.fromkeys(lang_bits)) or "unknown (inspect sample_rows)"

    useful = [c for c in text_cols if df[c].astype(str).str.len().median() > 3]

    summary = {
        "columns": cols,
        "dtypes": dtypes,
        "num_rows": int(len(df)),
        "sample_rows": samples,
        "language_guess": language_guess,
        "useful_text_columns": useful,
    }
    OUT_PREVIEW.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=== PARQUET ===")
    print("num_rows:", summary["num_rows"])
    print("columns:", cols)
    print("dtypes:", dtypes)
    print("language_guess:", language_guess)
    print("useful_text_columns:", useful)
    print("sample_rows:", json.dumps(samples, ensure_ascii=False)[:2000])
    return summary


def parse_wikipedia_html() -> dict:
    from bs4 import BeautifulSoup

    raw = HTML.read_text(encoding="utf-8", errors="replace")
    soup = BeautifulSoup(raw, "html.parser")
    content = soup.find("div", id="mw-content-text") or soup

    def section_after(title_sub: str):
        for h in content.find_all(["h2", "h3"]):
            span = h.find("span", class_="mw-headline")
            label = (span.get_text() if span else h.get_text()).strip()
            if title_sub.lower() in label.lower():
                return h
        return None

    equivalents: list[dict] = []
    expressions: list[dict] = []

    h_eq = section_after("Dictionnaire des équivalents")
    if h_eq:
        for sib in h_eq.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            if sib.name in ("ul", "ol"):
                for li in sib.find_all("li", recursive=False):
                    txt = li.get_text(" ", strip=True)
                    m = re.match(r"^(.+?)\s*:\s*(.+)$", txt)
                    if not m:
                        continue
                    fr, cam = m.group(1).strip(), m.group(2).strip()
                    cams = [x.strip() for x in re.split(r"[,;/]| ou ", cam) if x.strip()]
                    safe = is_safe(fr) and all(is_safe(c) for c in cams)
                    if safe:
                        equivalents.append({"fr": fr, "camfranglais": cams, "safe": True})
            if sib.name == "dl":
                for dt in sib.find_all("dt"):
                    dd = dt.find_next_sibling("dd")
                    if not dd:
                        continue
                    fr = dt.get_text(" ", strip=True)
                    cam = dd.get_text(" ", strip=True)
                    cams = [x.strip() for x in re.split(r"[,;/]| ou ", cam) if x.strip()]
                    if is_safe(fr) and all(is_safe(c) for c in cams):
                        equivalents.append({"fr": fr, "camfranglais": cams, "safe": True})

    h_ex = section_after("Quelques mots et expressions")
    if h_ex:
        for sib in h_ex.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            if sib.name in ("ul", "ol"):
                for li in sib.find_all("li", recursive=False):
                    txt = li.get_text(" ", strip=True)
                    m = re.match(r"^(.+?)\s*:\s*(.+)$", txt) or re.match(
                        r"^(.+?)\s*[–—-]\s*(.+)$", txt
                    )
                    if m:
                        left, right = m.group(1).strip(), m.group(2).strip()
                        if is_safe(left) and is_safe(right):
                            expressions.append(
                                {"camfranglais": left, "fr": right, "safe": True}
                            )
                    elif is_safe(txt):
                        expressions.append({"camfranglais": txt, "fr": "", "safe": True})

    sms_safe_glossary: dict[str, str] = {}
    for e in equivalents:
        if SMS_GLOSSARY_HINTS.search(e["fr"]):
            for c in e["camfranglais"]:
                key = c.lower().split()[0]
                if len(key) > 1 and is_safe(key):
                    sms_safe_glossary[key] = e["fr"]
    for ex in expressions:
        if ex["fr"] and SMS_GLOSSARY_HINTS.search(ex["fr"] + " " + ex["camfranglais"]):
            key = ex["camfranglais"].lower().split()[0]
            if len(key) > 1:
                sms_safe_glossary.setdefault(key, ex["fr"])

    curated = {
        "go": "aller",
        "come": "venir",
        "wait": "attendre",
        "fine": "bien / d'accord",
        "dey": "être / il y a",
        "chop": "manger",
        "massa": "argent",
        "njangi": "tontine / épargne collective",
        "waka": "marcher / partir",
        "see": "voir",
        "thank": "merci",
        "hello": "bonjour",
        "good": "bon",
        "buy": "acheter",
        "shop": "magasin / faire les courses",
        "friend": "ami(e)",
        "point": "point (fidélité)",
        "offer": "offre",
        "promo": "promotion",
    }
    for k, v in curated.items():
        sms_safe_glossary.setdefault(k, v)

    out = {
        "source": "wikipedia-camfranglais",
        "equivalents": equivalents,
        "expressions": expressions,
        "sms_safe_glossary": dict(sorted(sms_safe_glossary.items())),
    }
    OUT_DICT.parent.mkdir(parents=True, exist_ok=True)
    OUT_DICT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== DICTIONARY ===")
    print("equivalents:", len(equivalents))
    print("expressions:", len(expressions))
    print("sms_safe_glossary:", len(out["sms_safe_glossary"]))
    return out


def peek_pdfs() -> None:
    print("\n=== PDFs ===")
    for p in PDFS:
        if not p.exists():
            print(p.name, "MISSING")
            continue
        size = p.stat().st_size
        title = None
        try:
            from pypdf import PdfReader

            reader = PdfReader(str(p))
            if reader.metadata and reader.metadata.title:
                title = reader.metadata.title
            if not title and reader.pages:
                title = (reader.pages[0].extract_text() or "").strip().split("\n")[0][:200]
        except Exception as ex:
            title = f"(pypdf unavailable: {ex})"
        print(f"{p.name}: {size} bytes, first-page/title: {title!r}")


def main() -> int:
    if not PARQUET.exists():
        print("Missing", PARQUET, file=sys.stderr)
        return 1
    if not HTML.exists():
        print("Missing", HTML, file=sys.stderr)
        return 1
    inspect_parquet()
    parse_wikipedia_html()
    peek_pdfs()
    print("\nWrote:", OUT_PREVIEW, OUT_DICT)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
