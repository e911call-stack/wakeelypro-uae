"""SQLite storage layer: schema, connections, upserts, search."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BASE_DIR / "data"
DEFAULT_DB = DATA_DIR / "legal.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS countries (
    code     TEXT PRIMARY KEY,           -- ISO-3166 alpha-2 (JO, AE, KW)
    name_ar  TEXT NOT NULL,
    name_en  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sources (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    code         TEXT UNIQUE NOT NULL,   -- e.g. mol_jo, moj_constitution_jo
    country_code TEXT NOT NULL REFERENCES countries(code),
    name         TEXT NOT NULL,
    base_url     TEXT NOT NULL,
    kind         TEXT NOT NULL DEFAULT 'portal',
    enabled      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS laws (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    country_code TEXT NOT NULL REFERENCES countries(code),
    source_id    INTEGER REFERENCES sources(id),
    title        TEXT NOT NULL,
    title_norm   TEXT NOT NULL,
    law_type     TEXT,                   -- دستور / قانون / نظام / لائحة ...
    law_number   INTEGER,
    year         INTEGER,
    status       TEXT NOT NULL DEFAULT 'in_force',
    gazette_ref  TEXT,
    source_url   TEXT,
    pdf_url      TEXT,
    content_hash TEXT,
    fetched_at   TEXT,
    jurisdiction TEXT,                   -- federal / emirate
    emirate      TEXT,                   -- Dubai / Abu Dhabi / Sharjah ... (AE only)
    lang         TEXT,                   -- ar / en
    external_id  TEXT,                   -- source-native id (e.g. HF ae-leg-1000)
    UNIQUE (country_code, title)
);
CREATE INDEX IF NOT EXISTS idx_laws_country ON laws(country_code);
CREATE INDEX IF NOT EXISTS idx_laws_title_norm ON laws(title_norm);

CREATE TABLE IF NOT EXISTS articles (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    law_id       INTEGER NOT NULL REFERENCES laws(id) ON DELETE CASCADE,
    article_no   INTEGER,               -- NULL when only a label exists
    article_label TEXT,                 -- e.g. "المادة 12" / "المادة الأولى"
    chapter      TEXT,                  -- e.g. "الفصل الثاني: ..."
    seq          INTEGER NOT NULL,       -- order within the law
    text         TEXT NOT NULL,          -- original spelling (display)
    text_norm    TEXT NOT NULL,          -- normalized (index)
    UNIQUE (law_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_articles_law ON articles(law_id);

-- FTS5 index kept in sync by triggers below. `article_id` joins back.
CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
    article_id UNINDEXED,
    title_norm,
    text_norm,
    tokenize = "unicode61 remove_diacritics 2"
);

CREATE TRIGGER IF NOT EXISTS articles_ai AFTER INSERT ON articles BEGIN
    INSERT INTO articles_fts(article_id, title_norm, text_norm)
    VALUES (
        new.id,
        (SELECT title_norm FROM laws WHERE id = new.law_id),
        new.text_norm
    );
END;

CREATE TRIGGER IF NOT EXISTS articles_ad AFTER DELETE ON articles BEGIN
    DELETE FROM articles_fts WHERE article_id = old.id;
END;
"""

SEED = """
-- wakeelypro-uae: UAE only.
INSERT OR IGNORE INTO countries(code, name_ar, name_en) VALUES
    ('AE', 'الإمارات العربية المتحدة', 'United Arab Emirates');

INSERT OR IGNORE INTO sources(code, country_code, name, base_url, kind) VALUES
    ('hf_uae', 'AE', 'UAE Federal Legislation (HuggingFace endomorphosis/ipfs_uae_laws, ex uaelegislation.gov.ae)', 'https://uaelegislation.gov.ae', 'portal'),
    ('uae_federal', 'AE', 'UAE Legislation Portal (official, Playwright)', 'https://uaelegislation.gov.ae', 'portal'),
    ('dubai_github', 'AE', 'Dubai Legislation (lexifina/uae-dubai-law, ex dlp.dubai.gov.ae SLC)', 'https://dlp.dubai.gov.ae', 'portal'),
    ('dubai_dlp', 'AE', 'Dubai Legislation Portal (official, Playwright)', 'https://dlp.dubai.gov.ae', 'portal'),
    ('abudhabi_gazette', 'AE', 'Abu Dhabi Official Gazette (Executive Council)', 'https://www.ecouncil.ae', 'gazette');
"""

LAW_EXTRA_COLS = {
    "jurisdiction": "TEXT",
    "emirate": "TEXT",
    "lang": "TEXT",
    "external_id": "TEXT",
}


def _ensure_law_cols(conn: sqlite3.Connection) -> None:
    """Idempotent migration for DBs created before jurisdiction/emirate/lang."""
    cols = {r[1] for r in conn.execute("PRAGMA table_info(laws)").fetchall()}
    for name, typ in LAW_EXTRA_COLS.items():
        if name not in cols:
            conn.execute(f"ALTER TABLE laws ADD COLUMN {name} {typ}")
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_laws_emirate ON laws(emirate)"
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_laws_external ON laws(external_id)"
    )


def connect(db_path: Path | str | None = None) -> sqlite3.Connection:
    path = Path(db_path or os.environ.get("LEGAL_RAG_DB") or DEFAULT_DB)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA busy_timeout = 30000")
    # Migrate pre-existing DB files (no-op once schema is current).
    try:
        conn.execute("SELECT 1 FROM laws LIMIT 0")
        _ensure_law_cols(conn)
        conn.commit()
    except sqlite3.OperationalError:
        pass  # fresh DB: init_db() creates schema
    return conn


def init_db(db_path: Path | str | None = None) -> sqlite3.Connection:
    conn = connect(db_path)
    conn.executescript(SCHEMA)
    conn.executescript(SEED)
    _ensure_law_cols(conn)
    conn.commit()
    return conn


def ensure_source(
    conn: sqlite3.Connection, code: str, country: str, name: str,
    base_url: str, kind: str = "portal",
) -> int:
    conn.execute(
        "INSERT OR IGNORE INTO sources(code, country_code, name, base_url, kind)"
        " VALUES (?,?,?,?,?)",
        (code, country, name, base_url, kind),
    )
    conn.commit()
    return int(source_id(conn, code) or 0)


def source_id(conn: sqlite3.Connection, code: str) -> int | None:
    row = conn.execute("SELECT id FROM sources WHERE code = ?", (code,)).fetchone()
    return row["id"] if row else None


def upsert_law(
    conn: sqlite3.Connection,
    *,
    country: str,
    source_code: str | None,
    title: str,
    title_norm: str,
    law_type: str | None = None,
    law_number: int | None = None,
    year: int | None = None,
    status: str = "in_force",
    source_url: str | None = None,
    pdf_url: str | None = None,
    content_hash: str | None = None,
    fetched_at: str | None = None,
    articles: list[dict] | None = None,
    jurisdiction: str | None = None,
    emirate: str | None = None,
    lang: str | None = None,
    external_id: str | None = None,
) -> int:
    """Insert or replace a law and (re)build its articles.

    Re-ingesting the same title replaces old articles — FTS triggers
    keep the index consistent. Returns the law id.
    """
    sid = source_id(conn, source_code) if source_code else None
    row = conn.execute(
        "SELECT id FROM laws WHERE country_code = ? AND title = ?",
        (country, title),
    ).fetchone()

    if row:
        law_id = row["id"]
        conn.execute("DELETE FROM articles WHERE law_id = ?", (law_id,))
        conn.execute(
            """UPDATE laws SET source_id=?, title_norm=?, law_type=?, law_number=?,
                   year=?, status=?, source_url=?, pdf_url=?, content_hash=?, fetched_at=?,
                   jurisdiction=COALESCE(?, jurisdiction), emirate=COALESCE(?, emirate),
                   lang=COALESCE(?, lang), external_id=COALESCE(?, external_id)
               WHERE id=?""",
            (sid, title_norm, law_type, law_number, year, status,
             source_url, pdf_url, content_hash, fetched_at,
             jurisdiction, emirate, lang, external_id, law_id),
        )
    else:
        cur = conn.execute(
            """INSERT INTO laws(country_code, source_id, title, title_norm, law_type,
                   law_number, year, status, source_url, pdf_url, content_hash, fetched_at,
                   jurisdiction, emirate, lang, external_id)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (country, sid, title, title_norm, law_type, law_number, year, status,
             source_url, pdf_url, content_hash, fetched_at,
             jurisdiction, emirate, lang, external_id),
        )
        law_id = cur.lastrowid

    for seq, art in enumerate(articles or [], start=1):
        conn.execute(
            """INSERT INTO articles(law_id, article_no, article_label, chapter, seq, text, text_norm)
               VALUES (?,?,?,?,?,?,?)""",
            (
                law_id,
                art.get("article_no"),
                art.get("article_label"),
                art.get("chapter"),
                seq,
                art["text"],
                art.get("text_norm") or art["text"],
            ),
        )
    conn.commit()
    return int(law_id)


def stats(conn: sqlite3.Connection) -> dict:
    q = lambda sql: conn.execute(sql).fetchone()[0]
    out = {
        "countries": q("SELECT COUNT(*) FROM countries"),
        "sources": q("SELECT COUNT(*) FROM sources"),
        "laws": q("SELECT COUNT(*) FROM laws"),
        "articles": q("SELECT COUNT(*) FROM articles"),
        "indexed_articles": q("SELECT COUNT(*) FROM articles_fts"),
    }
    try:
        out["laws_by_country"] = {
            r[0]: r[1] for r in conn.execute(
                "SELECT country_code, COUNT(*) FROM laws GROUP BY country_code"
            ).fetchall()
        }
        out["laws_by_emirate"] = {
            (r[0] or "unspecified"): r[1] for r in conn.execute(
                "SELECT emirate, COUNT(*) FROM laws GROUP BY emirate"
            ).fetchall()
        }
    except sqlite3.OperationalError:
        pass
    return out
