"""Split legal texts into articles (المادة) with chapter (باب/فصل) context."""
from __future__ import annotations

import re

from .normalize import normalize

# "12" / "١٢" / "الأولى" ... / "الحادية عشرة"
_ORDINALS = {
    "الاولى": 1, "الأولى": 1, "الثانية": 2, "الثالثة": 3, "الرابعة": 4,
    "الخامسة": 5, "السادسة": 6, "السابعة": 7, "الثامنة": 8, "التاسعة": 9,
    "العاشرة": 10, "الحادية": 11, "الثانيةعشرة": 12, "الثالثةعشرة": 13,
    "الرابعةعشرة": 14, "الخامسةعشرة": 15, "السادسةعشرة": 16,
    "السابعةعشرة": 17, "الثامنةعشرة": 18, "التاسعةعشرة": 19, "العشرين": 20,
}

_ARTICLE_NUM = r"(?:\d{1,4}|[٠-٩]{1,4}|الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة|التاسعة|العاشرة|التمهيدية)"

# Primary pattern: heading at the start of a line — "المادة 12:" / "مادة (5) -"
_ARTICLE_HEAD = re.compile(
    rf"^[ \t\u00A0\u200F\u200E]*(?:المادة|مادة|المادّة)[ \t\u00A0\u200F\u200E]*"
    rf"(?:\(\s*)?(?P<num>{_ARTICLE_NUM})(?:\s*\))?[ \t\u00A0\u200F\u200E]*[.:\-–،/)]*",
    re.M,
)
# Fallback: article marker anywhere followed by digits + separator (scanned/awkward PDFs)
_ARTICLE_INLINE = re.compile(
    rf"(?:المادة|مادة)[ \t\u00A0\u200F\u200E]*(?:\(\s*)?(?P<num>\d{{1,4}}|[٠-٩]{{1,4}})(?:\s*\))?"
    rf"[ \t\u00A0\u200F\u200E]*[.:\-–)]"
)

_CHAPTER_HEAD = re.compile(
    r"^[ \t\u00A0\u200F\u200E]*(?P<label>(?:الباب|الفصل|المقطع|القسم)"
    r"[ \t\u00A0\u200F\u200E]+[^\n]{2,70}?)[ \t\u00A0\u200F\u200E]*$",
    re.M,
)

# invisible directional controls and exotic spaces that break heading matches
_BIDI = re.compile(r"[\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]")
_EXOTIC_SPACE = re.compile(r"[\u2000-\u200A\u3000\u205F]")


def _strip_controls(text: str) -> str:
    text = _EXOTIC_SPACE.sub(" ", text)
    return _BIDI.sub("", text)


def _join_chapter_titles(text: str) -> str:
    """Merge a chapter heading line with its title on the next line:
    'الفصل الثاني\\nحقوق...' -> 'الفصل الثاني حقوق...' (unless the next
    line starts a new article)."""
    return re.sub(
        r"(?m)^([ \t\u00A0]*(?:الباب|الفصل|المقطع|القسم)[^\n]{0,70}?)[ \t\u00A0]*"
        r"\n(?!(?:[ \t\u00A0]*)?(?:المادة|مادة))([^\n]{1,70})$",
        r"\1 \2",
        text,
    )


def _parse_num(raw: str) -> int | None:
    raw = raw.strip()
    if raw == "التمهيدية":
        return 0
    try:
        return int(raw)
    except ValueError:
        # Arabic-Indic digits
        try:
            return int(raw.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")))
        except ValueError:
            return _ORDINALS.get(normalize(raw).replace(" ", "")) or _ORDINALS.get(raw)


def _clean(block: str) -> str:
    """Collapse PDF-extraction line wraps into readable prose.

    A blank line in the source starts a new paragraph; otherwise a line
    that does not end a sentence is treated as a wrap of the previous one.
    """
    paragraphs: list[str] = []
    current: list[str] = []
    for raw in block.splitlines():
        ln = raw.strip()
        if not ln:
            if current:
                paragraphs.append(" ".join(current))
                current = []
            continue
        if current and not re.search(r"[.!؟:؛…]$", current[-1]):
            current[-1] = current[-1] + " " + ln
        else:
            current.append(ln)
    if current:
        paragraphs.append(" ".join(current))
    text = "\n".join(paragraphs)
    text = re.sub(r"[ \t\u00A0]+", " ", text)
    return text.strip()


_ARTICLE_HEAD_EN = re.compile(
    r"^[ \t\u00A0]{0,4}Article\s*\(?\s*(?P<num>\d{1,4})\s*\)?\s*[.:\-–)]*\s*$",
    re.M | re.I,
)
_ARTICLE_INLINE_EN = re.compile(
    r"Article\s*\(?\s*(?P<num>\d{1,4})\s*\)?\s*[.:\-–)]",
    re.I,
)
_CHAPTER_HEAD_EN = re.compile(
    r"^[ \t\u00A0]*(?P<label>(?:Chapter|Part|Section)\s+[^\n]{2,70})[ \t\u00A0]*$",
    re.M | re.I,
)


def _split_en(text, matches, default_chapter):
    articles = []

    def chapter_at(pos):
        best = default_chapter
        for cm in _CHAPTER_HEAD_EN.finditer(text, 0, pos):
            best = cm.group("label").strip()
        return best

    preamble = _clean(_CHAPTER_HEAD_EN.sub("", text[: matches[0].start()]))
    if len(normalize(preamble)) > 40:
        articles.append({
            "article_no": None, "article_label": "Preamble",
            "chapter": chapter_at(0), "text": preamble,
            "text_norm": normalize(preamble),
        })
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = _clean(_CHAPTER_HEAD_EN.sub("", text[m.start():end]))
        no = _parse_num(m.group("num"))
        articles.append({
            "article_no": no, "article_label": f"Article ({m.group('num')})",
            "chapter": chapter_at(m.start()), "text": body,
            "text_norm": normalize(body),
        })
    return articles


def split_articles(text: str, default_chapter: str | None = None) -> list[dict]:
    """Split a statute text into a list of article dicts:
    {article_no, article_label, chapter, text, text_norm}.
    Handles Arabic (المادة) and English (Article (n)) headings.
    """
    if not text or not text.strip():
        return []

    text = _strip_controls(text)
    text = _join_chapter_titles(text)

    pattern = _ARTICLE_HEAD
    matches = list(pattern.finditer(text))
    if len(matches) < 2:
        matches = list(_ARTICLE_INLINE.finditer(text))
    if len(matches) < 2:
        en = list(_ARTICLE_HEAD_EN.finditer(text))
        if len(en) < 2:
            en = list(_ARTICLE_INLINE_EN.finditer(text))
        if len(en) >= 2:
            return _split_en(text, en, default_chapter)
        # Not splittable — treat the whole text as one article.
        return [{
            "article_no": None,
            "article_label": None,
            "chapter": default_chapter,
            "text": _clean(text),
            "text_norm": normalize(text),
        }]

    articles: list[dict] = []

    def chapter_at(pos: int) -> str | None:
        best = default_chapter
        for cm in _CHAPTER_HEAD.finditer(text, 0, pos):
            best = cm.group("label").strip()
        return best

    # Preamble before the first article
    preamble = text[: matches[0].start()]
    preamble = _clean(_CHAPTER_HEAD.sub("", preamble))
    if len(normalize(preamble)) > 40:
        articles.append({
            "article_no": None,
            "article_label": "مقدمة",
            "chapter": chapter_at(0),
            "text": preamble,
            "text_norm": normalize(preamble),
        })

    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        raw_num = m.group("num")
        # drop chapter heading lines that fall inside this article's span
        body = _clean(_CHAPTER_HEAD.sub("", text[m.start():end]))
        no = _parse_num(raw_num)
        label = f"المادة {raw_num}"
        articles.append({
            "article_no": no,
            "article_label": label,
            "chapter": chapter_at(m.start()),
            "text": body,
            "text_norm": normalize(body),
        })

    return articles
