"""HF/Dubai ingest for the src/ agent index (data/chunks.jsonl -> index.db).

Thin wrapper over app.ingest.uae (single source of truth for HF parsing):
fetches endomorphosis/ipfs_uae_laws, writes raw texts + manifest rows,
emits chunks, and merges them into data/chunks.jsonl deduped by chunk_id
(Jordan chunks preserved). Also emits Dubai English act chunks from the
local lexifina/uae-dubai-law clone.

Usage: python -m src.hf_ingest [--limit 20] [--skip-dubai]
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from common import CHUNKS, RAW, now_iso, sha256_bytes, upsert_manifest  # noqa: E402
from app.ingest.uae import (  # noqa: E402
    DUBAI_REPO_DIR, _db_articles, _ensure_dubai_repo, _hash, chunks_for_hf_law,
    fetch_hf_articles, fetch_hf_laws, parse_law_meta,
)
from app.normalize import normalize  # noqa: E402


def _dubai_chunks(limit: int | None) -> list[dict]:
    repo = _ensure_dubai_repo(Path(DUBAI_REPO_DIR))
    laws_csv = repo / "data" / "laws.csv"
    chunks: list[dict] = []
    if not laws_csv.exists():
        return chunks
    with open(laws_csv, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    for i, row in enumerate(rows):
        if limit and i >= limit:
            break
        key = (row.get("key") or "").strip()
        title = (row.get("title") or key).strip()
        m = re.match(r"(law|decree)-(\d{4})-(\d+)", key)
        if not m:
            continue
        adir = repo / m.group(1) / m.group(2) / m.group(3)
        raw = []
        for p in sorted(adir.glob("art-*.md")):
            text = p.read_text(encoding="utf-8", errors="replace").strip()
            am = re.match(r"art-(\d+)", p.name)
            if text:
                raw.append({"article_no": int(am.group(1)) if am else None,
                            "article_label": f"Article ({am.group(1)})" if am else "",
                            "text": text})
        law = {"id": key, "title": title, "source_url": row.get("url") or "",
               "date_issued": row.get("enacted"), "jurisdiction": "emirate",
               "emirate": "Dubai", "lang": "en", "country": "AE"}
        for c in chunks_for_hf_law(law, _db_articles(raw)):
            c["source"] = "dubai_github"
            c["extraction_method"] = "github_md"
            chunks.append(c)
    return chunks


def _merge_into_chunks(new_chunks: list[dict]) -> int:
    existing: dict[str, dict] = {}
    if CHUNKS.exists():
        for line in CHUNKS.read_text(encoding="utf-8").splitlines():
            if line.strip():
                c = json.loads(line)
                existing[c["chunk_id"]] = c
    merged = dict(existing)
    for c in new_chunks:
        merged[c["chunk_id"]] = c
    CHUNKS.parent.mkdir(parents=True, exist_ok=True)
    with open(CHUNKS, "w", encoding="utf-8") as f:
        for c in merged.values():
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
    return len(merged)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None, help="limit HF laws")
    ap.add_argument("--skip-dubai", action="store_true")
    args = ap.parse_args()

    out_dir = RAW / "hf"
    out_dir.mkdir(parents=True, exist_ok=True)

    laws = fetch_hf_laws(args.limit)
    print(f"Total HF laws: {len(laws)}")
    by_law = fetch_hf_articles({r.get("id") for r in laws if r.get("id")})

    manifest_rows, all_chunks = [], []
    for law in laws:
        lid = law.get("id") or "hf_unknown"
        title = law.get("title") or ""
        full = (law.get("text") or "").strip()
        if full:
            (out_dir / f"{lid}.txt").write_text(full, encoding="utf-8")
        law_type, num, year = parse_law_meta(title, law)
        manifest_rows.append({
            "source": "hf_uae", "source_url": law.get("source_url") or "",
            "title_ar": title, "law_type": law_type, "law_number": num,
            "year": year, "gazette_issue": None,
            "gazette_date": law.get("date_issued") or law.get("date") or None,
            "file_path": f"data/raw/hf/{lid}.txt",
            "sha256": sha256_bytes((full or title + (law.get("source_url") or "")).encode("utf-8")),
            "fetched_at": now_iso(), "http_status": 200, "doc_id": lid,
        })
        raw_arts = by_law.get(lid) or []
        if raw_arts:
            db_arts = _db_articles(raw_arts)
        else:
            from app.legal_text import split_articles
            db_arts = split_articles(full)
        for c in chunks_for_hf_law(law, db_arts):
            c["chunk_id"] = re.sub(r"#a(\d+)$", r"#a\1", c["chunk_id"])
            all_chunks.append(c)
    upsert_manifest(manifest_rows)
    print(f"Manifest: {len(manifest_rows)} rows; HF chunks: {len(all_chunks)}")

    if not args.skip_dubai:
        dubai = _dubai_chunks(args.limit)
        print(f"Dubai chunks: {len(dubai)}")
        all_chunks.extend(dubai)

    # Per-law file (hf_chunks.jsonl) + merged corpus (chunks.jsonl).
    hf_out = RAW.parent / "hf_chunks.jsonl"
    with open(hf_out, "w", encoding="utf-8") as f:
        for c in all_chunks:
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
    total = _merge_into_chunks(all_chunks)
    print(f"Merged corpus: {total} chunks -> {CHUNKS} (per-source: {hf_out})")


if __name__ == "__main__":
    main()
