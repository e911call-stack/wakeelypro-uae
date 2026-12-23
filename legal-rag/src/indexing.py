"""Stage 6 (pilot): local BM25 index (SQLite FTS5 over text_norm) built from
data/chunks.jsonl -> data/index.db. Full-stack option (Postgres+pgvector /
Qdrant + OpenSearch + bge-m3/e5 embeddings + reranker) is docker-compose.yml;
embedding benchmark needs model downloads (see README 'Full run')."""
from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CHUNKS, DATA  # noqa: E402

INDEX_DB = DATA / "index.db"


def build_index(chunks_path: Path = CHUNKS, db_path: Path = INDEX_DB) -> int:
    if db_path.exists():
        db_path.unlink()
    conn = sqlite3.connect(str(db_path))
    conn.executescript("""
        CREATE TABLE chunks (
            chunk_id TEXT PRIMARY KEY, law_id TEXT, law_title_ar TEXT,
            law_number INTEGER, year INTEGER, law_type TEXT, chapter TEXT,
            article_no INTEGER, article_suffix TEXT, text_display TEXT,
            text_norm TEXT, embedding_text TEXT, source TEXT, source_url TEXT,
            status TEXT, amended_by TEXT, repeals TEXT, effective_from TEXT,
            effective_to TEXT, content_hash TEXT,
            jurisdiction TEXT, emirate TEXT, lang TEXT, country_code TEXT);
        CREATE VIRTUAL TABLE chunks_fts USING fts5(
            text_norm, content='chunks', content_rowid='rowid', tokenize='unicode61');
        CREATE TRIGGER chunks_ai AFTER INSERT ON chunks BEGIN
            INSERT INTO chunks_fts(rowid, text_norm) VALUES (new.rowid, new.text_norm);
        END;
    """)
    n = 0
    with open(chunks_path, encoding="utf-8") as f:
        for line in f:
            c = json.loads(line)
            conn.execute(
                "INSERT OR IGNORE INTO chunks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (c["chunk_id"], c["law_id"], c.get("law_title_ar"), c.get("law_number"),
                 c.get("year"), c.get("law_type"), c.get("chapter"), c.get("article_no"),
                 c.get("article_suffix"), c["text_display"], c["text_norm"],
                 c.get("embedding_text", c["text_norm"]), c.get("source"),
                 c.get("source_url"), c.get("status", "in_force"),
                 json.dumps(c.get("amended_by") or [], ensure_ascii=False),
                 json.dumps(c.get("repeals") or [], ensure_ascii=False),
                 c.get("effective_from"), c.get("effective_to"),
                 c.get("content_hash"), c.get("jurisdiction"), c.get("emirate"),
                 c.get("lang") or ("en" if c.get("source") in ("hf_uae", "dubai_github") else "ar"),
                 c.get("country_code") or ("AE" if c.get("source") in ("hf_uae", "dubai_github") else "JO")))
            n += 1
    conn.commit()
    conn.close()
    return n


def connect(db_path: Path = INDEX_DB) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn


if __name__ == "__main__":
    print("indexed", build_index(), "chunks ->", INDEX_DB)
