"""Stage 2: text extraction.

PDFs: pymupdf text layer -> quality score (arabic ratio, common-word hit-rate,
tatweel density, split-word proxy). If bad: try OCR engine (tesseract 'ara'
if binary present; swappable — EasyOCR/Surya hooks), else repaired text layer
flagged low-confidence. Engines recorded per page.

HTML (LOB details pages): parsed DOM text, page = whole document.

Output: data/text/<doc_id>.json {doc_id, extraction_method, engine, pages:
[{page, text, ocr_confidence, quality}], ...}
"""
from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import TEXT_DIR, dump_json  # noqa: E402

COMMON_WORDS = {
    "المادة", "قانون", "يكون", "على", "أن", "ما", "لا", "من", "في", "إلى",
    "الى", "هذا", "هذه", "مع", "عن", "بعد", "قبل", "عند", "لدى", "لدى",
    "يتم", "يجوز", "يحظر", "يجب", "يعد", "تعد", "كل", "أي", "غير", "أو",
    "و", "ثم", "حسب", "وفق", "بمقتضى", "المذكور", "المشار", "التي", "الذي",
    "خلال", "دون", "ضمن", "بين", "لدى", "عليه", "عليها", "منه", "منها",
}
_AR = re.compile(r"[؀-ۿ]")
_TATWEEL = "ـ"


def quality_metrics(text: str) -> dict:
    words = re.findall(r"[^\s]+", text)
    ar_chars = len(_AR.findall(text))
    ratio = ar_chars / max(len(text), 1)
    hits = sum(1 for w in words if w.strip(".,:;()[]«»\"'") in COMMON_WORDS)
    hit_rate = hits / max(len(words), 1)
    tatweel_rate = text.count(_TATWEEL) / max(len(text), 1)
    # split-word proxy: words of length<=2 that aren't common short words
    short = [w for w in words if len(w) <= 2 and w not in COMMON_WORDS]
    split_rate = len(short) / max(len(words), 1)
    score = round(max(0.0, min(1.0,
                                0.35 * min(ratio / 0.6, 1.0) +
                                0.45 * min(hit_rate / 0.08, 1.0) +
                                0.20 * max(0.0, 1.0 - tatweel_rate * 40) -
                                0.5 * max(0.0, split_rate - 0.05))), 3)
    if tatweel_rate > 0.01 or split_rate > 0.12 or hit_rate < 0.02:
        verdict = "bad" if (tatweel_rate > 0.03 or hit_rate < 0.02) else "poor"
    elif score >= 0.55:
        verdict = "good"
    elif score >= 0.3:
        verdict = "poor"
    else:
        verdict = "bad"
    return {"chars": len(text), "arabic_ratio": round(ratio, 3),
            "common_word_hit_rate": round(hit_rate, 4),
            "tatweel_rate": round(tatweel_rate, 5), "split_word_rate": round(split_rate, 3),
            "quality_score": score, "verdict": verdict}


def repair_text(text: str) -> str:
    """Repair DocuWare-style OCR layer: drop tatweel, collapse split spacing,
    join hyphen/line-split words, drop standalone gazette page numbers."""
    t = text.replace(_TATWEEL, "")
    # letter-doubling artefacts common in this OCR ("الا" for إلى cannot be
    # fixed reliably — left for OCR engine; only structural repairs here)
    t = re.sub(r"(?<=\w)-\n(?=\w)", "", t)                     # hyphenated line breaks
    lines = []
    for ln in t.splitlines():
        s = ln.strip()
        if re.fullmatch(r"\d{3,5}", s):                        # gazette page number
            continue
        lines.append(s)
    t = "\n".join(lines)
    # rejoin words split by stray spaces around single letters is risky; do safe pass:
    t = re.sub(r"([اإآا-ي])\s+([اإآا-ي])\s+([اإآا-ي])\s+([اإآا-ي])", r"\1\2\3\4", t)
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def ocr_page_png(png: Path) -> tuple[str, float]:
    """Tesseract ara OCR. Returns (text, mean_confidence 0..1)."""
    out = subprocess.run(
        ["tesseract", str(png), "stdout", "-l", "ara", "--psm", "1", "tsv"],
        capture_output=True, text=True, timeout=300)
    if out.returncode != 0:
        raise RuntimeError(f"tesseract failed: {out.stderr[:300]}")
    lines, confs, cur = [], [], []
    rows = out.stdout.splitlines()
    # columns: level page block par num word left top width height conf text
    prev_block = None
    for r in rows[1:]:
        p = r.split("\t")
        if len(p) < 12 or p[0] != "5":
            continue
        try:
            c = float(p[10])
        except ValueError:
            continue
        if c >= 0:
            confs.append(c)
        block = (p[2], p[3])
        if prev_block is not None and block != prev_block:
            lines.append(" ".join(cur))
            cur = []
        prev_block = block
        if p[11].strip():
            cur.append(p[11].strip())
    if cur:
        lines.append(" ".join(cur))
    mean = sum(confs) / len(confs) / 100.0 if confs else 0.0
    return "\n".join(lines), round(mean, 3)


def extract_pdf(path: Path, doc_id: str, force_ocr: bool = False) -> dict:
    import pymupdf
    doc = pymupdf.open(str(path))
    pages_out, any_ocr = [], False
    for i, page in enumerate(doc):
        text = page.get_text("text")
        q = quality_metrics(text)
        method, conf, engine = "pdf_text_layer", None, "pymupdf"
        if force_ocr or q["verdict"] == "bad":
            if _tesseract_available():
                import tempfile, os
                with tempfile.TemporaryDirectory() as td:
                    png = Path(td) / "p.png"
                    pix = page.get_pixmap(dpi=300)
                    pix.save(str(png))
                    text2, conf = ocr_page_png(png)
                if quality_metrics(text2)["quality_score"] >= q["quality_score"]:
                    text, q = text2, quality_metrics(text2)
                    method, engine = "ocr", "tesseract-ara"
                    any_ocr = True
            elif force_ocr:
                method = "ocr_unavailable"
            else:  # bad layer, no OCR binary here -> repaired, flagged
                text = repair_text(text)
                q = quality_metrics(text)
                method = "pdf_text_layer_repaired_lowconf"
        elif q["verdict"] == "poor":
            text = repair_text(text)
            q = quality_metrics(text)
            method = "pdf_text_layer_repaired"
        pages_out.append({"page": i + 1, "text": text, "quality": q,
                          "extraction_method": method, "ocr_confidence": conf,
                          "engine": engine})
    doc.close()
    overall = ("ocr" if any_ocr else
               pages_out[0]["extraction_method"] if pages_out else "empty")
    return {"doc_id": doc_id, "source_file": str(path), "extraction_method": overall,
            "pages": pages_out}


def extract_lob_html(html_path: Path, doc_id: str) -> dict:
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html_path.read_text(encoding="utf-8"), "lxml")
    # article body lives in the details section; fall back to whole body text
    main = soup.select_one(".legislation-details") or soup.body or soup
    for br in main.find_all("br"):
        br.replace_with("\n")
    for tag in main.find_all(["p", "div", "h1", "h2", "h3", "h4", "h5", "li", "tr"]):
        tag.insert_before("\n")
        tag.insert_after("\n")
    text = main.get_text()
    text = re.sub(r"[ \t\u00A0]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    # cut everything before the first article heading if present
    m = re.search(r"المادة\s*\d+", text)
    if m and m.start() > 0:
        text = text[m.start():]
    q = quality_metrics(text)
    tm = re.search(r"(دستور[^\n]{5,70}|قانون[^\n]{5,70})", main.get_text())
    return {"doc_id": doc_id, "source_file": str(html_path),
            "detected_title": tm.group(1).strip() if tm else None,
            "extraction_method": "html_dom", "engine": "bs4-lxml",
            "pages": [{"page": 1, "text": text, "quality": q,
                       "extraction_method": "html_dom", "ocr_confidence": None,
                       "engine": "bs4-lxml"}]}


def extract_doc(file_path: Path, doc_id: str) -> dict:
    if file_path.suffix.lower() == ".pdf":
        rec = extract_pdf(file_path, doc_id)
    else:
        rec = extract_lob_html(file_path, doc_id)
    dump_json(TEXT_DIR / f"{doc_id}.json", rec)
    return rec
