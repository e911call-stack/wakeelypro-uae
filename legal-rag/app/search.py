"""Hybrid-ready search over articles (BM25 via FTS5; vectors later)."""
from __future__ import annotations

import sqlite3

from .normalize import fts_expr, make_snippet, normalize, query_tokens


def _law_cols(conn: sqlite3.Connection) -> set[str]:
    try:
        return {r[1] for r in conn.execute("PRAGMA table_info(laws)").fetchall()}
    except sqlite3.Error:
        return set()


def search_articles(
    conn: sqlite3.Connection,
    q: str,
    *,
    country: str | None = None,
    law_type: str | None = None,
    emirate: str | None = None,
    jurisdiction: str | None = None,
    lang: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> dict:
    """Article-level search. AND first, then OR fallback for recall."""
    tokens = query_tokens(q)
    if not tokens:
        return {"query": q, "count": 0, "results": [], "mode": "empty"}

    cols = _law_cols(conn)
    extra = ", ".join(
        f"l.{c}" for c in ("jurisdiction", "emirate", "lang", "external_id", "source_url")
        if c in cols
    )
    extra_sql = (", " + extra) if extra else ""

    filters = ""
    params: list = [fts_expr(tokens, "AND")]
    if country:
        filters += " AND l.country_code = ?"
        params.append(country.upper())
    if law_type:
        filters += " AND l.law_type = ?"
        params.append(law_type)
    if emirate and "emirate" in cols:
        filters += " AND l.emirate = ?"
        params.append(emirate)
    if jurisdiction and "jurisdiction" in cols:
        filters += " AND l.jurisdiction = ?"
        params.append(jurisdiction)
    if lang and "lang" in cols:
        filters += " AND l.lang = ?"
        params.append(lang)

    sql = f"""
        SELECT a.id AS article_id, a.article_no, a.article_label, a.chapter,
               a.text, l.id AS law_id, l.title, l.country_code, l.law_type,
               l.law_number, l.year, l.status{extra_sql},
               bm25(articles_fts) AS score
        FROM articles_fts
        JOIN articles a ON a.id = articles_fts.article_id
        JOIN laws l ON l.id = a.law_id
        WHERE articles_fts MATCH ?{filters}
        ORDER BY score
        LIMIT ? OFFSET ?
    """

    def run(expr: str) -> list[sqlite3.Row]:
        cur = conn.execute(sql, [expr, *params[1:], limit, offset])
        return cur.fetchall()

    rows = run(fts_expr(tokens, "AND"))
    mode = "and"
    if len(rows) < 3 and len(tokens) > 1:
        or_rows = run(fts_expr(tokens, "OR"))
        if len(or_rows) > len(rows):
            rows, mode = or_rows, "or"

    results = []
    for r in rows:
        item = {
            "article_id": r["article_id"],
            "law_id": r["law_id"],
            "title": r["title"],
            "country": r["country_code"],
            "law_type": r["law_type"],
            "law_number": r["law_number"],
            "year": r["year"],
            "status": r["status"],
            "article_no": r["article_no"],
            "article_label": r["article_label"],
            "chapter": r["chapter"],
            "snippet": make_snippet(r["text"], tokens),
            "score": round(-float(r["score"]), 4),
        }
        for c in ("jurisdiction", "emirate", "lang", "external_id", "source_url"):
            if c in r.keys():
                item[c] = r[c]
        results.append(item)
    return {"query": q, "count": len(results), "mode": mode, "results": results}


def get_law(conn: sqlite3.Connection, law_id: int, *, with_articles: bool = False) -> dict | None:
    row = conn.execute("SELECT * FROM laws WHERE id = ?", (law_id,)).fetchone()
    if not row:
        return None
    law = dict(row)
    if with_articles:
        arts = conn.execute(
            "SELECT id, article_no, article_label, chapter, seq, text "
            "FROM articles WHERE law_id = ? ORDER BY seq",
            (law_id,),
        ).fetchall()
        law["articles"] = [dict(a) for a in arts]
    return law


def list_laws(
    conn: sqlite3.Connection,
    *,
    country: str | None = None,
    q: str | None = None,
    emirate: str | None = None,
    jurisdiction: str | None = None,
    lang: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[dict]:
    cols = _law_cols(conn)
    where, params = [], []
    if country:
        where.append("country_code = ?")
        params.append(country.upper())
    if emirate and "emirate" in cols:
        where.append("emirate = ?")
        params.append(emirate)
    if jurisdiction and "jurisdiction" in cols:
        where.append("jurisdiction = ?")
        params.append(jurisdiction)
    if lang and "lang" in cols:
        where.append("lang = ?")
        params.append(lang)
    if q:
        nq = normalize(q)
        for tok in nq.split():
            where.append("title_norm LIKE ?")
            params.append(f"%{tok}%")
    clause = (" WHERE " + " AND ".join(where)) if where else ""
    extra = ", ".join(
        c for c in ("jurisdiction", "emirate", "lang", "external_id", "source_url")
        if c in cols
    )
    extra_sql = (", " + extra) if extra else ""
    rows = conn.execute(
        f"SELECT id, country_code, title, law_type, law_number, year, status{extra_sql} "
        f"FROM laws{clause} ORDER BY country_code, title LIMIT ? OFFSET ?",
        [*params, limit, offset],
    ).fetchall()
    return [dict(r) for r in rows]
