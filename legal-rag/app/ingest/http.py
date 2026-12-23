"""Polite HTTP client shared by all country adapters.

Rules:
- identifiable User-Agent with a contact note
- minimum delay between requests to the same host
- downloads cached on disk so re-runs are cheap
"""
from __future__ import annotations

import hashlib
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx

from ..db import DATA_DIR

DOWNLOADS = DATA_DIR / "downloads"

USER_AGENT = (
    "LegalRAG/0.1 (Arabic legal-text research; local build; "
    "contact: set-your-email@example.com)"
)

# last request timestamp per host
_LAST: dict[str, float] = {}
MIN_DELAY_SECONDS = 1.0


def _wait(host: str) -> None:
    elapsed = time.monotonic() - _LAST.get(host, 0.0)
    if elapsed < MIN_DELAY_SECONDS:
        time.sleep(MIN_DELAY_SECONDS - elapsed)
    _LAST[host] = time.monotonic()


def fetch(url: str, *, timeout: float = 30.0, retries: int = 3) -> httpx.Response:
    """GET with polite pacing and retries on transport errors / 5xx."""
    host = urlparse(url).netloc
    last_exc: Exception | None = None
    for attempt in range(retries):
        _wait(host)
        try:
            resp = httpx.get(
                url,
                headers={"User-Agent": USER_AGENT, "Accept-Language": "ar"},
                timeout=timeout,
                follow_redirects=True,
            )
            if resp.status_code >= 500:
                raise httpx.HTTPStatusError(
                    f"server error {resp.status_code}", request=resp.request, response=resp
                )
            resp.raise_for_status()
            return resp
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code < 500:
                raise  # 4xx is final, no point retrying
            last_exc = exc
        except httpx.TransportError as exc:
            last_exc = exc
        if attempt < retries - 1:
            time.sleep(2 ** attempt)  # 1s, 2s backoff
        else:
            raise last_exc from None
    raise last_exc  # pragma: no cover — defensive


def fetch_text(url: str) -> str:
    resp = fetch(url)
    # Some portals serve Arabic pages without a charset header; httpx's
    # guess is usually right, fall back to windows-1256 only on failure.
    if resp.encoding and resp.encoding.lower() in ("utf-8", "iso-8859-1"):
        return resp.text
    try:
        return resp.content.decode("utf-8")
    except UnicodeDecodeError:
        return resp.content.decode("windows-1256", errors="replace")


def download_pdf(url: str, *, force: bool = False) -> Path:
    """Download once and cache by URL hash. Returns local file path."""
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(url.encode("utf-8")).hexdigest()[:20]
    path = DOWNLOADS / f"{key}.pdf"
    if path.exists() and not force and path.stat().st_size > 0:
        return path
    resp = fetch(url, timeout=60.0)
    # some servers emit blank lines (even a BOM) before the magic bytes
    if b"%PDF" not in resp.content[:1024]:
        raise ValueError(f"not a PDF: {url} (got {resp.headers.get('content-type')})")
    path.write_bytes(resp.content)
    return path
