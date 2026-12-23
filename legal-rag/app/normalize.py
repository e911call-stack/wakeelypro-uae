"""Arabic text normalization for indexing and search.

Display always keeps the original text; this module produces a folded
form used for the FTS index and for query tokens.
"""
from __future__ import annotations

import re
import unicodedata

# Tashkeel, Quranic marks, superscript alef, tatweel
_DIACRITICS = re.compile(
    r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]"
)
# Anything that is not an Arabic letter/digit or latin alnum becomes a separator
_NON_WORD = re.compile(r"[^\u0621-\u063A\u0641-\u064A\u0660-\u06690-9a-zA-Z]+")

_ARABIC_INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize(text: str) -> str:
    """Fold Arabic orthographic variants so recall does not depend on
    hamza/alef/ya/ta-marbuta spelling differences.

    - strips diacritics and tatweel
    - آ أ إ ٱ -> ا
    - ى -> ي, ة -> ه, ؤ ئ -> ء
    - Arabic-Indic digits -> ASCII digits
    - punctuation/symbols -> spaces
    """
    if not text:
        return ""
    text = unicodedata.normalize("NFKC", text)
    text = _DIACRITICS.sub("", text)
    text = text.translate(_ARABIC_INDIC)
    text = re.sub("[\u0622\u0623\u0625\u0671]", "\u0627", text)  # آأإٱ -> ا
    text = re.sub("\u0649", "\u064A", text)  # ى -> ي
    text = re.sub("\u0629", "\u0647", text)  # ة -> ه
    text = re.sub("[\u0624\u0626]", "\u0621", text)  # ؤئ -> ء
    text = _NON_WORD.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def query_tokens(query: str) -> list[str]:
    """Normalized, deduped tokens preserving order."""
    seen: dict[str, None] = {}
    for tok in normalize(query).split():
        if tok and tok not in seen:
            seen[tok] = None
    return list(seen)


def fts_expr(tokens: list[str], op: str = "AND") -> str:
    """Build a safe FTS5 MATCH expression (tokens are already symbol-free)."""
    quoted = " ".join(f'"{t}"' for t in tokens)
    if op == "AND":
        return quoted.replace(" ", " AND ", 1) if len(tokens) > 1 else quoted
    return " OR ".join(f'"{t}"' for t in tokens)


def make_snippet(text: str, tokens: list[str], width: int = 320) -> str:
    """Return the first segment of `text` containing any query token.

    Works on the *original* text (segments are normalized only for the
    containment test) so the snippet keeps authentic spelling.
    """
    if not tokens:
        return text[:width]
    segments = re.split(r"(?<=[.!؟:])\s+|\n+", text)
    for seg in segments:
        seg = seg.strip()
        if not seg:
            continue
        n = normalize(seg)
        if any(t in n for t in tokens):
            if len(seg) > width:
                return seg[:width].rstrip() + " …"
            return seg
    head = text[:width].rstrip()
    return head + (" …" if len(text) > width else "")
