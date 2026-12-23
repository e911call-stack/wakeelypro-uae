"""Shared helpers: polite HTTP (1 req/s/host, backoff, UA), content hashing,
manifest (parquet) read/write. Resumable & idempotent by design."""
from __future__ import annotations

import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
TEXT_DIR = DATA / "text"
MANIFEST = DATA / "manifest.parquet"
CHUNKS = DATA / "chunks.jsonl"
REPORTS = ROOT / "reports"

USER_AGENT = "JordanLegalRAG/0.1 (research corpus; contact: local project)"

MANIFEST_COLS = [
    "source", "source_url", "title_ar", "law_type", "law_number", "year",
    "gazette_issue", "gazette_date", "file_path", "sha256", "fetched_at",
    "http_status", "doc_id",
]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class PoliteSession:
    """requests session enforcing >=1s between requests to the same host,
    exponential backoff on 429/5xx, descriptive UA."""

    def __init__(self, min_interval_s: float = 1.0, max_retries: int = 4):
        self.s = requests.Session()
        self.s.headers["User-Agent"] = USER_AGENT
        self.min_interval = min_interval_s
        self.max_retries = max_retries
        self._last: dict[str, float] = {}

    def _throttle(self, url: str) -> None:
        host = urlparse(url).netloc
        wait = self.min_interval - (time.monotonic() - self._last.get(host, 0.0))
        if wait > 0:
            time.sleep(wait)
        self._last[host] = time.monotonic()

    def request(self, method: str, url: str, **kw) -> requests.Response:
        kw.setdefault("timeout", 60)
        delay = 1.0
        last_exc: Exception | None = None
        for attempt in range(self.max_retries + 1):
            self._throttle(url)
            try:
                r = self.s.request(method, url, **kw)
            except requests.RequestException as e:  # network hiccup -> backoff
                last_exc = e
                time.sleep(delay)
                delay *= 2
                continue
            if r.status_code in (429, 500, 502, 503, 504) and attempt < self.max_retries:
                time.sleep(delay)
                delay *= 2
                continue
            return r
        raise RuntimeError(f"GET {url} failed after retries: {last_exc}")

    def get(self, url: str, **kw) -> requests.Response:
        return self.request("GET", url, **kw)


def save_cached(url: str, dest: Path, session: PoliteSession,
                cache_meta: dict[str, str]) -> tuple[int, str | None]:
    """Download `url` to `dest` unless cache says unchanged (ETag/Last-Modified).
    Returns (http_status, sha256). Idempotent: existing file + matching
    validators -> skipped with status 304-style marker 0."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    headers = {}
    if dest.exists():
        if cache_meta.get(url + "|etag"):
            headers["If-None-Match"] = cache_meta[url + "|etag"]
        if cache_meta.get(url + "|lastmod"):
            headers["If-Modified-Since"] = cache_meta[url + "|lastmod"]
    r = session.get(url, headers=headers or None, stream=True)
    if r.status_code == 304 and dest.exists():
        return 304, sha256_file(dest)
    r.raise_for_status()
    tmp = dest.with_suffix(dest.suffix + ".part")
    with open(tmp, "wb") as f:
        for chunk in r.iter_content(1 << 16):
            f.write(chunk)
    tmp.replace(dest)
    cache_meta[url + "|etag"] = r.headers.get("ETag", cache_meta.get(url + "|etag", ""))
    cache_meta[url + "|lastmod"] = r.headers.get("Last-Modified",
                                                  cache_meta.get(url + "|lastmod", ""))
    return r.status_code, sha256_file(dest)


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def dump_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


def load_manifest() -> list[dict]:
    if not MANIFEST.exists():
        return []
    import pandas as pd
    return pd.read_parquet(MANIFEST).to_dict("records")


def upsert_manifest(rows: list[dict]) -> None:
    """Merge rows into manifest.parquet keyed by (source_url, file_path)."""
    import pandas as pd
    DATA.mkdir(parents=True, exist_ok=True)
    existing = load_manifest()
    by_key = {(str(r.get("source_url")), str(r.get("file_path"))): r for r in existing}
    for r in rows:
        row = {c: r.get(c) for c in MANIFEST_COLS}
        by_key[(str(row.get("source_url")), str(row.get("file_path")))] = row
    df = pd.DataFrame(list(by_key.values()), columns=MANIFEST_COLS)
    df.to_parquet(MANIFEST, index=False)
