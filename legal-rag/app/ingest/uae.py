"""UAE source adapters (Phase 2): federal, Dubai, Abu Dhabi.

Sources
-------
1. hf_uae — HuggingFace `endomorphosis/ipfs_uae_laws` (396 federal laws /
   16,600 articles, English, ex-uaelegislation.gov.ae via datasets-server
   REST API). Bulk-seed corpus; official portal is Cloudflare-WAF blocked
   for plain HTTP, so this is the reliable bulk path.
2. dubai_github — `lexifina/uae-dubai-law` (ex dlp.dubai.gov.ae, SLC):
   English per-article files under law|decree/<year>/<no>/art-*.md driven
   by data/laws.csv, plus Arabic وقائع one-file-per-instrument under
   التشريعات/. Shallow-cloned into data/raw/uae-dubai-law on first run.
3. abudhabi_gazette — Abu Dhabi Official Gazette PDFs linked from
   ecouncil.ae / abudhabi.gov.ae (monthly since 1965). Polite cached PDF
   download + text-layer extraction; scanned PDFs reported, not OCR'd here.

All adapters upsert into app.db (country AE) with jurisdiction/emirate/lang
metadata and return citation-grade source_url per law.
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
import sqlite3
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup

from ..db import DATA_DIR, ensure_source, upsert_law
from ..legal_text import split_articles
from ..normalize import normalize
from ..pdf_text import NoTextLayerError, extract_pdf_text
from .http import download_pdf, fetch_text

HF_BASE = "https://datasets-server.huggingface.co/rows"
HF_DATASET = "endomorphosis/ipfs_uae_laws"
DUBAI_REPO_URL = "https://github.com/lexifina/uae-dubai-law.git"
DUBAI_REPO_DIR = DATA_DIR / "raw" / "uae-dubai-law"
ABUDHABI_LISTING_URLS = [
    "https://www.ecouncil.ae/en/Official-Gazette/Pages/default.aspx",
    "https://www.abudhabi.gov.ae/en/policies-and-legislations",
]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _ensure_uae_sources(conn: sqlite3.Connection) -> None:
    ensure_source(conn, "hf_uae", "AE",
                  "UAE Federal Legislation (HF snapshot of uaelegislation.gov.ae)",
                  "https://uaelegislation.gov.ae")
    ensure_source(conn, "dubai_github", "AE",
                  "Dubai Legislation (lexifina/uae-dubai-law ex dlp.dubai.gov.ae)",
                  "https://dlp.dubai.gov.ae")
    ensure_source(conn, "abudhabi_gazette", "AE",
                  "Abu Dhabi Official Gazette",
                  "https://www.ecouncil.ae", kind="gazette")


# ---------------------------------------------------------------------------
# Metadata parsing (English + Arabic titles)
# ---------------------------------------------------------------------------

def parse_law_meta(title: str, row: dict | None = None,
                   text: str | None = None) -> tuple[str, int | None, int | None]:
    """(law_type, number, year) from EN/AR titles + HF row dates + text head.

    HF titles often omit number/year ('Federal Decree by Law Concerning…')
    while the full text opens '… No. (45) of 2021' — hence the text probe.
    """
    row = row or {}
    t = title or ""
    probe = t + "\n" + (text or (row.get("text") or "") if isinstance(row, dict) else "")[:600]
    tl = t.lower()
    if "constitution" in tl or "دستور" in t:
        law_type = "دستور"
    elif "decree-law" in tl or "decree law" in tl or "decree by law" in tl or "law by decree" in tl or "مرسوم بقانون" in t or "مرسوم اتحادي بقانون" in t:
        law_type = "مرسوم بقانون"
    elif "cabinet" in tl:
        law_type = "قرار مجلس الوزراء"
    elif "ministerial" in tl:
        law_type = "قرار وزاري"
    elif "federal law" in tl or "قانون اتحادي" in t or "قانون" in t:
        law_type = "قانون"
    elif "decree" in tl or "مرسوم" in t:
        law_type = "مرسوم"
    else:
        law_type = "قانون"
    num = None
    m = re.search(r"\((\d{1,4})\) of \d{4}|No\.?\s*\(?(\d{1,4})\)?\s+of\s+\d{4}|رقم\s*\(?\s*(\d{1,4})\s*\)?", probe)
    if m:
        num = int(next(g for g in m.groups() if g))
    year = None
    m = re.search(r"\bof\s+(\d{4})\b|لسنة\s+(\d{4})", probe)
    if m:
        year = int(m.group(1) or m.group(2))
    if year is None:
        d = str(row.get("date_issued") or row.get("date") or "")
        m = re.search(r"(\d{4})", d)
        if m and 1900 <= int(m.group(1)) <= 2035:
            year = int(m.group(1))
    return law_type, num, year


def _db_articles(raw_articles: list[dict]) -> list[dict]:
    out = []
    for a in raw_articles:
        text = (a.get("text") or "").strip()
        if len(text) < 5:
            continue
        label = a.get("article_label") or a.get("article_number") or a.get("title") or ""
        m = re.search(r"(\d{1,4})", str(label))
        out.append({
            "article_no": int(m.group(1)) if m else a.get("article_no"),
            "article_label": str(label) or None,
            "chapter": a.get("chapter"),
            "text": text,
            "text_norm": normalize(text),
        })
    return out


# ---------------------------------------------------------------------------
# 1. HF federal UAE corpus
# ---------------------------------------------------------------------------

def _hf_parquet(config: str) -> list[dict]:
    """Download the config's parquet shard(s) once (cached) and read rows.

    datasets-server /rows rate-limits (429) after ~24 pages; the parquet
    endpoint serves the whole config in ONE file (~4 MB) — use that.
    """
    import pandas as pd  # local import: API process needn't load pandas

    cache_dir = DATA_DIR / "raw" / "hf"
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache = cache_dir / f"{config}.parquet"
    if not (cache.exists() and cache.stat().st_size > 0):
        api = f"https://huggingface.co/api/datasets/{HF_DATASET}/parquet"
        with httpx.Client(timeout=120, follow_redirects=True) as c:
            listing = c.get(api, headers={"User-Agent": "LegalRAG/0.1"}).json()
        urls = listing.get(config, {}).get("train", [])
        if not urls:
            raise RuntimeError(f"HF parquet listing has no {config}/train: {listing}")
        print(f"  [hf] downloading {config} parquet ({len(urls)} shard(s))")
        frames = []
        for i, url in enumerate(urls):
            with httpx.Client(timeout=120, follow_redirects=True) as c:
                with c.stream("GET", url, headers={"User-Agent": "LegalRAG/0.1"}) as r:
                    r.raise_for_status()
                    shard = cache_dir / f"{config}-{i}.parquet"
                    with open(shard, "wb") as f:
                        for chunk in r.iter_bytes(1 << 16):
                            f.write(chunk)
            frames.append(pd.read_parquet(shard))
        df = frames[0] if len(frames) == 1 else pd.concat(frames, ignore_index=True)
        df.to_parquet(cache, index=False)
    df = pd.read_parquet(cache)
    return df.where(pd.notna(df), None).to_dict("records")


def fetch_hf_laws(limit: int | None = None) -> list[dict]:
    """Official-portal rows only (source_type='uaelegislation', 237 laws).

    The other 159 rows are ae_official_common_crawl fragments whose
    extracted titles are junk ('Official Gazette No', dates) — their text
    duplicates the official set with unusable citations, so they are
    skipped here (single filter point for both app DB and src/ index).
    """
    laws = _hf_parquet("laws")
    kept = [r for r in laws
            if r.get("source_type") in (None, "", "uaelegislation")]
    skipped = len(laws) - len(kept)
    if skipped:
        print(f"  [hf] skipped {skipped} common-crawl fragment rows (bad titles)")
    print(f"  [hf] official laws {len(kept)}")
    return kept[:limit] if limit else kept


def fetch_hf_articles(wanted_law_ids: set[str] | None = None) -> dict[str, list[dict]]:
    """Read the articles parquet once; group by law_id."""
    by_law: dict[str, list[dict]] = {}
    for r in _hf_parquet("articles"):
        lid = r.get("law_id") or ""
        if wanted_law_ids is not None and lid not in wanted_law_ids:
            continue
        by_law.setdefault(lid, []).append(r)
    print(f"  [hf] article groups: {len(by_law)} laws")
    return by_law


def chunks_for_hf_law(law: dict, db_articles: list[dict]) -> list[dict]:
    """Map to src/chunking.py chunk schema (for data/chunks.jsonl + index.db)."""
    title = law.get("title") or ""
    lid = law.get("id") or "hf_unknown"
    law_type, num, year = parse_law_meta(title, law)
    chunks = []
    for a in db_articles:
        text = a["text"]
        chunks.append({
            "chunk_id": f"{lid}#a{a.get('article_no')}" if a.get("article_no") else f"{lid}#whole",
            "law_id": lid, "law_title_ar": title,
            "law_number": num, "year": year, "law_type": law_type,
            "chapter": a.get("chapter"), "article_no": a.get("article_no"),
            "article_suffix": None, "paragraph_ids": ["p1"],
            "text_display": text, "text_norm": a.get("text_norm") or normalize(text),
            "embedding_text": a.get("text_norm") or normalize(text),
            "source": "hf_uae", "source_url": law.get("source_url") or "",
            "page_range": [1, 1], "extraction_method": "hf_articles",
            "ocr_confidence": None,
            "effective_from": law.get("date_issued") or law.get("date") or None,
            "effective_to": None, "status": "in_force",
            "amended_by": [], "repeals": [],
            "content_hash": _hash(a.get("text_norm") or text)[:16],
            "ingested_at": _now(),
            # HF rows carry jurisdiction='AE' / country='United Arab Emirates'
            # (names, not codes) — normalize to federal/AE unless the caller
            # (Dubai wrapper) explicitly set emirate-level values.
            "jurisdiction": law.get("jurisdiction") if law.get("jurisdiction") in ("federal", "emirate") else "federal",
            "emirate": law.get("emirate"),
            "lang": law.get("language") or law.get("lang") or "en",
            "country_code": (law.get("country_code")
                             or (law.get("country") if len(str(law.get("country") or "")) == 2 else "AE")),
        })
    return chunks


def ingest_hf_uae(conn: sqlite3.Connection, limit: int | None = None) -> dict:
    _ensure_uae_sources(conn)
    laws = fetch_hf_laws(limit)
    wanted = {r.get("id") for r in laws if r.get("id")}
    # Sync semantics: drop previously-ingested hf_uae laws that are no
    # longer in the kept set (e.g. CC fragments removed by the filter).
    # Only on full runs — a limited run must not purge the rest.
    purged = 0
    if limit is None:
        from ..db import source_id as _sid
        sid = _sid(conn, "hf_uae")
        if sid:
            stale = [r[0] for r in conn.execute(
                "SELECT id FROM laws WHERE source_id=?", (sid,)).fetchall()]
            ext = {r[0]: r[1] for r in conn.execute(
                "SELECT id, external_id FROM laws WHERE source_id=?", (sid,)).fetchall()}
            for law_db_id in stale:
                if ext.get(law_db_id) not in wanted:
                    conn.execute("DELETE FROM articles WHERE law_id=?", (law_db_id,))
                    conn.execute("DELETE FROM laws WHERE id=?", (law_db_id,))
                    purged += 1
            conn.commit()
    by_law = fetch_hf_articles(wanted)
    print(f"  [hf] {len(laws)} laws, article rows for {len(by_law)} laws")
    result = {"source": "hf_uae", "found": len(laws), "ingested": 0,
              "articles": 0, "purged_stale": purged, "skipped": []}
    for r in laws:
        title = (r.get("title") or "").strip()
        lid = r.get("id") or ""
        if not title:
            result["skipped"].append({"id": lid, "reason": "empty title"})
            continue
        law_type, num, year = parse_law_meta(title, r)
        raw_arts = by_law.get(lid) or []
        if raw_arts:
            articles = _db_articles(raw_arts)
        else:
            articles = split_articles(r.get("text") or "")
        if not articles:
            result["skipped"].append({"id": lid, "title": title, "reason": "no articles"})
            continue
        upsert_law(
            conn, country="AE", source_code="hf_uae", title=title,
            title_norm=normalize(title), law_type=law_type, law_number=num,
            year=year, status="in_force", source_url=r.get("source_url") or None,
            content_hash=_hash((r.get("text") or title)), fetched_at=_now(),
            articles=articles, jurisdiction="federal", emirate=None,
            lang=(r.get("language") or "en"), external_id=lid or None,
        )
        result["ingested"] += 1
        result["articles"] += len(articles)
        if result["ingested"] % 50 == 0:
            print(f"  [hf] ingested {result['ingested']}/{len(laws)}")
    return result


# ---------------------------------------------------------------------------
# 2. Dubai (GitHub mirror of dlp.dubai.gov.ae)
# ---------------------------------------------------------------------------

def _ensure_dubai_repo(repo_dir: Path) -> Path:
    if (repo_dir / "data" / "laws.csv").exists():
        return repo_dir
    repo_dir.parent.mkdir(parents=True, exist_ok=True)
    print(f"  [dubai] cloning {DUBAI_REPO_URL} -> {repo_dir}")
    subprocess.run(["git", "clone", "--depth", "1", DUBAI_REPO_URL, str(repo_dir)],
                   check=True, timeout=900)
    return repo_dir


_AR_TYPE_BY_FOLDER = {
    "القوانين": "قانون", "المراسيم": "مرسوم",
    "قرارات-المجلس-التنفيذي": "قرار المجلس التنفيذي",
    "اللوائح": "لائحة", "التعاميم": "تعميم", "القرارات": "قرار",
    "الأوامر": "أمر", "الإعلانات": "إعلان",
}


def ingest_dubai_github(conn: sqlite3.Connection, repo_dir: Path | None = None,
                        limit: int | None = None) -> dict:
    _ensure_uae_sources(conn)
    repo = _ensure_dubai_repo(Path(repo_dir) if repo_dir else DUBAI_REPO_DIR)
    result = {"source": "dubai_github", "ingested": 0, "articles": 0,
              "english_acts": 0, "arabic_instruments": 0, "skipped": []}
    count = 0

    def _done() -> bool:
        return limit is not None and count >= limit

    # --- English acts (data/laws.csv + law|decree/<year>/<no>/art-*.md) ---
    laws_csv = repo / "data" / "laws.csv"
    if laws_csv.exists():
        with open(laws_csv, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if _done():
                    break
                key = (row.get("key") or "").strip()
                kind = (row.get("kind") or "").strip().lower()
                title = (row.get("title") or row.get("label") or key).strip()
                m = re.match(r"(law|decree)-(\d{4})-(\d+)", key)
                if not m or not title:
                    result["skipped"].append({"key": key, "reason": "bad csv row"})
                    continue
                folder_kind = "law" if kind == "law" else "decree"
                adir = repo / folder_kind / m.group(2) / m.group(3)
                arts = []
                for p in sorted(adir.glob("art-*.md")):
                    text = p.read_text(encoding="utf-8", errors="replace").strip()
                    am = re.match(r"art-(\d+)", p.name)
                    if text:
                        arts.append({
                            "article_no": int(am.group(1)) if am else None,
                            "article_label": f"Article ({am.group(1)})" if am else None,
                            "chapter": None, "text": text,
                            "text_norm": normalize(text),
                        })
                if not arts:
                    result["skipped"].append({"key": key, "reason": "no article files"})
                    continue
                _, num, _ = parse_law_meta(title, row)
                upsert_law(
                    conn, country="AE", source_code="dubai_github", title=title,
                    title_norm=normalize(title),
                    law_type="قانون" if folder_kind == "law" else "مرسوم",
                    law_number=num or int(m.group(3)), year=int(m.group(2)),
                    status="in_force", source_url=(row.get("url") or None),
                    content_hash=_hash(title + key), fetched_at=_now(),
                    articles=arts, jurisdiction="emirate", emirate="Dubai",
                    lang="en", external_id=key,
                )
                result["ingested"] += 1
                result["english_acts"] += 1
                result["articles"] += len(arts)
                count += 1

    # --- Arabic instruments (التشريعات/<type>/<year>/<no>.md, 1 file each) ---
    ar_root = repo / "التشريعات"
    if ar_root.is_dir() and not _done():
        for p in sorted(ar_root.rglob("*.md")):
            if _done():
                break
            try:
                text = p.read_text(encoding="utf-8", errors="replace").strip()
            except OSError as exc:
                result["skipped"].append({"path": str(p), "reason": str(exc)})
                continue
            if len(text) < 80:
                continue
            rel = p.relative_to(ar_root)
            parts = rel.parts
            law_type = _AR_TYPE_BY_FOLDER.get(parts[0], "قرار") if parts else "قرار"
            year = next((int(x) for x in parts if re.fullmatch(r"\d{4}", x)), None)
            num_m = re.search(r"(\d+)", p.stem)
            head = next((ln.strip("# ").strip() for ln in text.splitlines()[:8]
                         if ln.strip()), p.stem)
            title = head if len(head) >= 8 else f"{law_type} {p.stem}"
            # Distinguish from the English twin of the same instrument.
            title = f"{title} ({law_type} دبي {year or ''})".strip()
            articles = split_articles(text)
            if not articles:
                continue
            upsert_law(
                conn, country="AE", source_code="dubai_github", title=title,
                title_norm=normalize(title), law_type=law_type,
                law_number=int(num_m.group(1)) if num_m else None, year=year,
                status="in_force", source_url="https://dlp.dubai.gov.ae",
                content_hash=_hash(text), fetched_at=_now(), articles=articles,
                jurisdiction="emirate", emirate="Dubai", lang="ar",
                external_id=f"dubai-ar:{rel.as_posix()}",
            )
            result["ingested"] += 1
            result["arabic_instruments"] += 1
            result["articles"] += len(articles)
            count += 1
    return result


# ---------------------------------------------------------------------------
# 3. Abu Dhabi Official Gazette (PDFs)
# ---------------------------------------------------------------------------

def _gazette_pdf_links(listing_url: str) -> list[str]:
    try:
        html = fetch_text(listing_url)
    except Exception as exc:  # noqa: BLE001 — listing down must not kill ingest
        print(f"  [abudhabi] listing failed {listing_url}: {exc}", file=sys.stderr)
        return []
    soup = BeautifulSoup(html, "lxml")
    urls: list[str] = []
    for a in soup.select("a[href]"):
        href = a.get("href", "")
        path = href.lower().split("?")[0]
        # abudhabi.gov.ae serves gazette PDFs via .ashx media handlers:
        # /-/media/sites/adgov/gazettes/<year>/en/<edition>.ashx
        if path.endswith(".pdf") or ("/gazettes/" in path and path.endswith(".ashx")):
            urls.append(urljoin(listing_url, href))
    return urls


def ingest_abudhabi_gazette(conn: sqlite3.Connection, limit: int = 6) -> dict:
    _ensure_uae_sources(conn)
    urls: list[str] = []
    seen: set[str] = set()
    for u in ABUDHABI_LISTING_URLS:
        for link in _gazette_pdf_links(u):
            if link not in seen:
                seen.add(link)
                urls.append(link)
    # Resume support: skip editions already ingested (full runs are long;
    # re-runs after a crash/lock must not redo finished PDFs).
    existing = set()
    try:
        existing = {r[0] for r in conn.execute(
            "SELECT external_id FROM laws WHERE emirate='Abu Dhabi'"
            " AND external_id IS NOT NULL").fetchall()}
    except sqlite3.Error:
        pass
    result = {"source": "abudhabi_gazette", "found": len(urls),
              "ingested": 0, "already_present": 0, "articles": 0, "skipped": []}
    todo = 0
    for url in urls:
        if todo >= limit:
            break
        stem = Path(url.split("?")[0]).stem
        if f"abudhabi-gazette:{stem}" in existing:
            result["already_present"] += 1
            continue
        todo += 1
        try:
            path = download_pdf(url)
            text = extract_pdf_text(path)
        except NoTextLayerError as exc:
            result["skipped"].append({"url": url, "reason": str(exc)})
            continue
        except Exception as exc:  # noqa: BLE001 — report & continue politely
            result["skipped"].append({"url": url, "reason": str(exc)})
            continue
        articles = split_articles(text)
        if not articles:
            result["skipped"].append({"url": url, "reason": "no articles split"})
            continue
        ar = sum(1 for ch in text if "\u0600" <= ch <= "\u06FF")
        lang = "ar" if ar > len(text) * 0.1 else "en"
        title = f"Abu Dhabi Official Gazette — {stem}"
        upsert_law(
            conn, country="AE", source_code="abudhabi_gazette", title=title,
            title_norm=normalize(title), law_type="الجريدة الرسمية",
            law_number=None, year=None, status="in_force", source_url=url,
            pdf_url=url, content_hash=_hash(text), fetched_at=_now(),
            articles=articles, jurisdiction="emirate", emirate="Abu Dhabi",
            lang=lang, external_id=f"abudhabi-gazette:{stem}",
        )
        result["ingested"] += 1
        result["articles"] += len(articles)
        print(f"  [abudhabi] {result['ingested']}/{limit} {stem} -> {len(articles)} articles")
    return result


ADAPTERS = {
    "hf_uae": ingest_hf_uae,
    "dubai_github": ingest_dubai_github,
    "abudhabi_gazette": lambda conn: ingest_abudhabi_gazette(conn, limit=6),
}
