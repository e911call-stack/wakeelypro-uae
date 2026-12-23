"""Stage 2 (UAE/Dubai): Playwright crawl of official portals -> raw HTML + manifest.

- Federal: uaelegislation.gov.ae/en/legislations/<id> (Cloudflare WAF —
  real Edge/Chromium only; plain HTTP gets 403, by design we never forge it)
- Dubai: dlp.dubai.gov.ae legislation search
Bulk seed corpus comes from app.ingest.uae (HF snapshot + Dubai GitHub
mirror); this module is the *official-portal refresh* path, same pattern
as crawl_lob.py (real browser runs the site's own JS).

Usage: python -m src.crawl_uae [--federal-only|--dubai-only] [--limit N]
Writes data/raw/uae/{federal,dubai}/<id>.html and upserts manifest.parquet.
"""
from __future__ import annotations

import re
import sys
import time
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from common import RAW, now_iso, sha256_bytes, upsert_manifest  # noqa: E402

FEDERAL_SEARCH = "https://uaelegislation.gov.ae/en/search"
DUBAI_SEARCH = "https://dlp.dubai.gov.ae/en/Pages/LegislationSearch.aspx"

# (title, law_type_key, number, year) — federal UAE priorities (EN titles
# as published on uaelegislation.gov.ae).
FEDERAL_PRIORITY = [
    ("Constitution", "constitution", None, None),
    ("Regulation of Employment Relationships", "law", 33, 2021),
    ("Penal Code", "law", 31, 2021),
    ("Civil Transactions", "law", 5, 1985),
    ("Commercial Companies", "law", 32, 2021),
    ("Personal Status", "law", 41, 2024),
    ("Protection of Personal Data", "law", 45, 2021),
    ("Insolvency", "law", 19, 2019),
    ("Arbitration", "law", 6, 2018),
]
DUBAI_PRIORITY = [
    ("Regulating the Dubai Courts", "law", 6, 2005),
    ("Virtual Assets", "law", 4, 2022),
    ("Government Claims", "law", 17, 2025),
    ("Public Health", "law", 5, 2025),
]


def _launch():
    from playwright.sync_api import sync_playwright
    pw = sync_playwright().start()
    try:
        browser = pw.chromium.launch(channel="msedge", headless=True)
    except Exception:
        try:
            browser = pw.chromium.launch(headless=True)
        except Exception as e:
            pw.stop()
            raise RuntimeError(f"no Chromium available: {e}") from e
    return pw, browser


def _crawl(queries, kind: str, search_url: str, id_re: str,
           doc_prefix: str, max_per_query: int = 1) -> list[dict]:
    out_dir = RAW / "uae" / kind
    out_dir.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    seen: set[str] = set()
    pw, browser = _launch()
    try:
        page = browser.new_page()
        page.set_default_timeout(30000)
        for title, type_key, number, year in queries:
            page.goto(f"{search_url}?keyword={quote(title)}",
                      wait_until="domcontentloaded")
            page.wait_for_timeout(4000)  # let WAF/JS settle; never forge
            # Click first result whose text mentions the title keywords.
            clicked = False
            for sel in ("a[href*='/legislations/']", "a[href*='Legislation']",
                        ".search-result a", "table a"):
                loc = page.locator(sel)
                for i in range(min(loc.count(), 5)):
                    txt = (loc.nth(i).inner_text() or "")
                    if title.split()[0].lower() in txt.lower() or \
                       (number and str(number) in txt):
                        loc.nth(i).click()
                        clicked = True
                        break
                if clicked:
                    break
            if not clicked:
                print(f"[uae:{kind}] no clickable result for {title!r}", file=sys.stderr)
                continue
            page.wait_for_timeout(3000)
            html = page.content()
            body = page.locator("body").inner_text()
            m = re.search(id_re, page.url)
            lid = m.group(1) if m else f"{doc_prefix}_{int(time.time())}"
            if lid in seen or len(body) < 500:
                page.go_back()
                page.wait_for_timeout(1000)
                continue
            seen.add(lid)
            (out_dir / f"{lid}.html").write_text(html, encoding="utf-8")
            doc_id = f"{doc_prefix}_{lid}"
            rows.append({
                "source": f"uae_{kind}", "source_url": page.url,
                "title_ar": title, "law_type": type_key,
                "law_number": number, "year": year,
                "gazette_issue": None, "gazette_date": None,
                "file_path": f"data/raw/uae/{kind}/{lid}.html",
                "sha256": sha256_bytes(html.encode("utf-8")),
                "fetched_at": now_iso(), "http_status": 200, "doc_id": doc_id,
            })
            print(f"[uae:{kind}] {lid} {title} -> data/raw/uae/{kind}/{lid}.html")
            page.go_back()
            page.wait_for_timeout(1500)
            time.sleep(1.0)  # politeness
    finally:
        browser.close()
        pw.stop()
    if rows:
        upsert_manifest(rows)
    return rows


def crawl_federal(queries=FEDERAL_PRIORITY, **kw) -> list[dict]:
    return _crawl(queries, "federal", FEDERAL_SEARCH,
                  r"legislations/(\d+)", "uae", **kw)


def crawl_dubai(queries=DUBAI_PRIORITY, **kw) -> list[dict]:
    return _crawl(queries, "dubai", DUBAI_SEARCH,
                  r"legislation/(\d+)", "dub", **kw)


if __name__ == "__main__":
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    fed = FEDERAL_PRIORITY[:limit] if limit else FEDERAL_PRIORITY
    dub = DUBAI_PRIORITY[:limit] if limit else DUBAI_PRIORITY
    if "--dubai-only" not in sys.argv:
        crawl_federal(fed)
    if "--federal-only" not in sys.argv:
        crawl_dubai(dub)
