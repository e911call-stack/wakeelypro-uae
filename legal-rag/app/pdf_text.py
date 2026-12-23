"""PDF text extraction (digital text layer). Scanned PDFs are rejected
so they can be routed to an OCR engine (RAGFlow DeepDoc) in a later phase.
"""
from __future__ import annotations

from pathlib import Path

import pymupdf as fitz  # PyMuPDF


class NoTextLayerError(ValueError):
    """PDF has (almost) no extractable text — likely a scan needing OCR."""


def extract_pdf_text(path: Path | str, *, min_chars: int = 80) -> str:
    doc = fitz.open(str(path))
    try:
        pages: list[str] = []
        for page in doc:
            pages.append(page.get_text("text"))
        text = "\n\n".join(pages)
    finally:
        doc.close()

    stripped = text.strip()
    if len(stripped) < min_chars:
        raise NoTextLayerError(
            f"{path}: only {len(stripped)} chars of text — likely a scanned PDF, needs OCR"
        )
    return stripped


def pdf_page_count(path: Path | str) -> int:
    doc = fitz.open(str(path))
    try:
        return doc.page_count
    finally:
        doc.close()
