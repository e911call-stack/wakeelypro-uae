"""Stages 3-4: normalization (display + norm) and article chunking.

Reuses app.normalize.normalize (alef folding, ى→ي, ة→ه, tashkeel/tatweel
strip, digit unification, NFKC) for text_norm; text_display keeps original
spelling with whitespace cleanup only.

Article heads handled: المادة 5 / المادة (5) / مادة 5- / المادة الخامسة /
المادة 5 مكررة, plus OCR-doubled alef variants (الماادة) from MoJ PDFs.
One chunk per article; >~800 words split at paragraph boundaries.
"""
from __future__ import annotations

import hashlib
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.normalize import normalize  # noqa: E402

_ORDINALS = {
    "الاولى": 1, "الأولى": 1, "الثانية": 2, "الثالثة": 3, "الرابعة": 4,
    "الخامسة": 5, "السادسة": 6, "السابعة": 7, "الثامنة": 8, "التاسعة": 9,
    "العاشرة": 10, "الحادية": 11, "الثانيةعشرة": 12, "الثالثةعشرة": 13,
    "الرابعةعشرة": 14, "الخامسةعشرة": 15, "السادسةعشرة": 16,
    "السابعةعشرة": 17, "الثامنةعشرة": 18, "التاسعةعشرة": 19, "العشرين": 20,
    "الحادي": 11, "الثاني": 2, "الثالث": 3,
}
_ORD = "|".join(_ORDINALS.keys())
_HEAD = re.compile(
    rf"(?m)^[ \t\u00A0]{{0,4}}"
    rf"(?:المادة|الما+دة|الماد+ة|مادة)[ \t]{{0,3}}(?:\(\s*)?"
    rf"(?P<num>\d{{1,4}}|[٠-٩]{{1,4}}|{_ORD})"
    rf"(?:\s*\))?[ \t]{{0,3}}"
    rf"(?P<suffix>مكررة|مكرر)?[ \t]{{0,3}}[.:\-–،/)]*")
_HEAD_INLINE = re.compile(
    rf"(?:المادة|الما+دة|الماد+ة|مادة)[ \t]{{0,3}}(?:\(\s*)?"
    rf"(?P<num>\d{{1,4}}|[٠-٩]{{1,4}}|{_ORD})"
    rf"(?:\s*\))?[ \t]{{0,3}}"
    rf"(?P<suffix>مكررة|مكرر)?[ \t]{{0,3}}[.:\-–،/)]")
_HEAD_EN = re.compile(
    r"(?m)^[ \t\u00A0]{0,4}Article\s*\(?\s*(?P<num>\d{1,4})\s*\)?\s*"
    r"(?P<suffix>bis|ter)?[ \t]{0,3}[.:\-–)]*\s*$")
_CHAPTER = re.compile(
    r"(?m)^[ \t]*(الباب|الفصل|المقطع|القسم)[ \t]+([^\n]{2,70})$")
_PARA = re.compile(
    r"(?m)^[ \t]*(?:(?P<let>[أ-ي])\s*[-.:]|[0-9٠-٩]+[.\-)]|[\(（][0-9٠-٩]+[\)）])\s*")
_BIDI = re.compile(r"[\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]")

MAX_WORDS_PER_CHUNK = 800


def _to_int(raw: str) -> int | None:
    raw = raw.strip()
    t = raw.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
    if t.isdigit():
        return int(t)
    return _ORDINALS.get(raw) or _ORDINALS.get(normalize(raw).replace(" ", ""))


def display_clean(text: str) -> str:
    """text_display: original spelling, whitespace cleanup only."""
    t = _BIDI.sub("", text)
    t = re.sub(r"[ \t\u00A0]+", " ", t)
    t = re.sub(r"\n[ \t]+", "\n", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def split_paragraphs(body: str) -> list[str]:
    """Split article body at paragraph markers (أ ب ج / 1 2) at line starts;
    falls back to blank-line paragraphs. Never splits mid-paragraph."""
    ms = list(_PARA.finditer(body))
    if len(ms) >= 2:
        parts, prev = [], 0
        for m in ms:
            if m.start() > prev:
                parts.append(body[prev:m.start()].strip())
            prev = m.start()
        parts.append(body[prev:].strip())
        return [p for p in parts if p]
    return [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]


def _page_lookup(pages: list[dict]):
    """Return fn(offset_in_joined) -> page number, and joined text."""
    parts, ranges, off = [], [], 0
    for p in pages:
        t = p["text"]
        parts.append(t)
        ranges.append((off, off + len(t), p["page"]))
        off += len(t) + 2
    joined = "\n\n".join(parts)

    def at(pos: int) -> int:
        for a, b, pg in ranges:
            if a <= pos <= b:
                return pg
        return ranges[-1][2] if ranges else 1
    return joined, at


def chunk_document(rec: dict, meta: dict, *, source: str, source_url: str) -> list[dict]:
    """rec: extraction record; meta: manifest row (title/number/year/gazette)."""
    text, page_at = _page_lookup(rec["pages"])
    text = _BIDI.sub("", text)
    heads = list(_HEAD.finditer(text))
    if len(heads) < 3:  # awkward PDFs: article markers not at line starts
        heads = list(_HEAD_INLINE.finditer(text))
    if len(heads) < 3:  # English texts (UAE federal / Dubai EN)
        en = list(_HEAD_EN.finditer(text))
        if len(en) >= 3:
            heads = en
    chunks: list[dict] = []
    if not heads:
        return chunks

    def chapter_at(pos: int) -> str | None:
        best = None
        for cm in _CHAPTER.finditer(text, 0, pos):
            best = f"{cm.group(1)} {cm.group(2).strip()}"
        return best

    law_title = meta.get("title_ar") or rec.get("detected_title") or ""
    if not law_title or len(law_title) < 5:
        m = re.search(r"(دستور[^\n]{0,60}|قانون[^\n]{0,60})", text[:2000])
        law_title = m.group(1).strip() if m else rec.get("doc_id", "")
    _occ: dict[tuple, int] = {}
    for i, m in enumerate(heads):
        start = m.start()
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        # drop trailing chapter heading lines inside this span
        body_raw = text[m.end():end]
        body_raw = _CHAPTER.sub("", body_raw)
        no = _to_int(m.group("num"))
        suffix = m.group("suffix") or ""
        paras = split_paragraphs(body_raw)
        if not paras:
            paras = [body_raw.strip()]
        # group paragraphs into <=MAX_WORDS chunks
        groups, cur, cur_w = [], [], 0
        for p in paras:
            w = len(p.split())
            if cur and cur_w + w > MAX_WORDS_PER_CHUNK:
                groups.append(cur)
                cur, cur_w = [], 0
            cur.append(p)
            cur_w += w
        if cur:
            groups.append(cur)
        key = (no, suffix)
        occ = _occ.get(key, 0)
        _occ[key] = occ + 1
        for gi, g in enumerate(groups):
            body = "\n".join(display_clean(p) for p in g).strip()
            header = f"{law_title} رقم {meta.get('law_number')} لسنة {meta.get('year')} - " \
                     f"{chapter_at(start) or ''} - المادة {no}" + (f" {suffix}" if suffix else "")
            norm = normalize(header + " " + body)
            chunks.append({
                "chunk_id": (f"{rec['doc_id']}#a{no}{suffix or ''}"
                             + (f".{occ}" if occ else "") + (f"#{gi}" if gi else "")),
                "law_id": rec["doc_id"], "law_title_ar": law_title,
                "law_number": meta.get("law_number"), "year": meta.get("year"),
                "law_type": meta.get("law_type"), "chapter": chapter_at(start),
                "article_no": no, "article_suffix": suffix or None,
                "paragraph_ids": [f"p{k+1}" for k in range(len(g))],
                "text_display": body, "text_norm": norm,
                "embedding_text": normalize(header) + " " + norm,
                "source": source, "source_url": source_url,
                "page_range": [page_at(start), page_at(max(start, end - 1))],
                "extraction_method": rec.get("extraction_method"),
                "ocr_confidence": rec["pages"][0].get("ocr_confidence") if rec["pages"] else None,
                "effective_from": meta.get("gazette_date"), "effective_to": None,
                "status": "in_force", "amended_by": [], "repeals": [],
                "content_hash": hashlib.sha256(norm.encode("utf-8")).hexdigest()[:16],
                "ingested_at": meta.get("fetched_at"),
            })
    return chunks


def qa_sequential(chunks: list[dict], path: Path) -> list[dict]:
    """Article numbers sequential & gap-free per law; log gaps/dups."""
    issues = []
    by_doc: dict[str, list[int]] = {}
    for c in chunks:
        if c["article_no"] is not None:
            by_doc.setdefault(c["law_id"], []).append(c["article_no"])
    # sequential order check on (article_no, suffix) keys: consecutive repeats
    # are legitimate >800-word splits; a key reappearing later is a duplicate.
    key_docs: dict[str, list[tuple]] = {}
    doc_keys: dict[str, list[tuple]] = {}
    for c in chunks:
        if c["article_no"] is not None:
            doc_keys.setdefault(c["law_id"], []).append((c["article_no"], c["article_suffix"]))
    for doc, keys in doc_keys.items():
        uniq = sorted({k[0] for k in keys})
        for a, b in zip(uniq, uniq[1:]):
            if b - a > 1:
                issues.append({"law_id": doc, "issue": "gap",
                               "detail": f"missing articles {a+1}..{b-1}"})
        seen_keys: set[tuple] = set()
        prev = None
        reported: set[tuple] = set()
        for k in keys:
            if k != prev and k in seen_keys and k not in reported:
                issues.append({"law_id": doc, "issue": "duplicate",
                               "detail": f"article {k[0]}{k[1] or ''} reappears out of order"})
                reported.add(k)
            seen_keys.add(k)
            prev = k
    path.parent.mkdir(parents=True, exist_ok=True)
    import csv
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["law_id", "issue", "detail"])
        w.writeheader()
        w.writerows(issues)
    return issues
