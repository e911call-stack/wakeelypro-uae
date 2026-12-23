"""Stage 8: agent tools over the pilot corpus (FTS5 index + metadata).

Every answer carries citations {law, number, year, article, source_url}.
Low-confidence retrieval returns a refusal instead of a guess.
Informational only, not legal advice; the Official Gazette prevails.
"""
from __future__ import annotations

import json
import re
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.normalize import normalize  # noqa: E402
from indexing import connect  # noqa: E402

DISCLAIMER = "Informational only, not legal advice; the Official Gazette prevails."
_ART_Q = re.compile(r"(?:المادة|Article)\s*\(?\s*(\d{1,4})\s*\)?", re.I)


class LowConfidence(RuntimeError):
    pass


def _cite(row) -> dict:
    cite = {"law": row["law_title_ar"], "law_number": row["law_number"],
            "year": row["year"], "article": row["article_no"],
            "source_url": row["source_url"]}
    keys = row.keys()
    for c in ("jurisdiction", "emirate", "lang", "country_code"):
        if c in keys:
            cite[c] = row[c]
    return cite


_STOP = {"من", "في", "علي", "الي", "ماذا", "تنص", "ما", "هو", "هي", "رقم",
         "what", "does", "the", "article", "say", "of", "law", "in", "this"}


def _find_law(conn: sqlite3.Connection, law_query: str) -> list[sqlite3.Row]:
    all_rows = conn.execute(
        "SELECT DISTINCT law_id, law_title_ar, law_number, year, law_type, source_url"
        " FROM chunks ORDER BY law_id").fetchall()
    q = law_query.strip().strip("؟?.,")
    exact = [r for r in all_rows if q and q in (r["law_title_ar"] or "")]
    if exact:
        return exact
    qtoks = {t for t in normalize(q).split() if t not in _STOP and len(t) > 2}
    scored = []
    for r in all_rows:
        ttoks = {t for t in normalize(r["law_title_ar"] or "").split() if len(t) > 2}
        score = len(qtoks & ttoks)
        if score:
            scored.append((score, r))
    scored.sort(key=lambda x: -x[0])
    return [r for _, r in scored[:3]]


def get_article(law: str, article_no: int, as_of_date: str | None = None,
                conn: sqlite3.Connection | None = None) -> dict:
    """Exact-match path: resolve a named article directly via metadata."""
    own = conn is None
    conn = conn or connect()
    try:
        laws = _find_law(conn, law)
        if not laws:
            return {"refused": True, "reason": f"no law matching {law!r}",
                    "disclaimer": DISCLAIMER}
        law_id = laws[0]["law_id"]
        sql = "SELECT * FROM chunks WHERE law_id=? AND article_no=?"
        params: list = [law_id, article_no]
        if as_of_date:  # in_force at date (effective_from<=d<effective_to or nulls)
            sql += (" AND (effective_from IS NULL OR effective_from<=?)"
                    " AND (effective_to IS NULL OR effective_to>?)")
            params += [as_of_date, as_of_date]
        rows = conn.execute(sql + " ORDER BY chunk_id", params).fetchall()
        if not rows:
            return {"refused": True,
                    "reason": f"article {article_no} not found in {laws[0]['law_title_ar']}"
                              + (f" as of {as_of_date}" if as_of_date else ""),
                    "disclaimer": DISCLAIMER}
        parts = []
        for r in rows:
            parts.append({"text": r["text_display"], "citation": _cite(r),
                          "status": r["status"],
                          "amended_by": json.loads(r["amended_by"] or "[]"),
                          "repeals": json.loads(r["repeals"] or "[]")})
        return {"law": _cite(rows[0]), "parts": parts, "disclaimer": DISCLAIMER}
    finally:
        if own:
            conn.close()


def search_laws(query: str, filters: dict | None = None,
                conn: sqlite3.Connection | None = None, limit: int = 10) -> dict:
    """BM25 (FTS5) search over text_norm; refuses below confidence threshold."""
    own = conn is None
    conn = conn or connect()
    try:
        tokens = normalize(query).split()
        if not tokens:
            return {"refused": True, "reason": "empty query", "disclaimer": DISCLAIMER}
        fts_q = " AND ".join(f'"{t}"' for t in tokens)
        sql = ("SELECT c.*, bm25(chunks_fts) AS score FROM chunks_fts "
               "JOIN chunks c ON c.rowid = chunks_fts.rowid "
               "WHERE chunks_fts MATCH ?")
        params: list = [fts_q]
        if filters:
            if filters.get("law_type"):
                sql += " AND c.law_type=?"
                params.append(filters["law_type"])
            if filters.get("status"):
                sql += " AND c.status=?"
                params.append(filters["status"])
            if filters.get("year"):
                sql += " AND c.year=?"
                params.append(filters["year"])
            _cols = {r[1] for r in conn.execute("PRAGMA table_info(chunks)")}
            for _k in ("emirate", "jurisdiction", "lang", "country_code"):
                if filters.get(_k) and _k in _cols:
                    sql += f" AND c.{_k}=?"
                    params.append(filters[_k])
        sql += " ORDER BY score LIMIT ?"
        params.append(limit)
        try:
            rows = conn.execute(sql, params).fetchall()
        except sqlite3.OperationalError:
            rows = []
        if not rows:  # AND too strict -> OR fallback
            params[0] = " OR ".join(f'"{t}"' for t in tokens)
            try:
                rows = conn.execute(sql, params).fetchall()
            except sqlite3.OperationalError:
                rows = []
        if not rows:
            return {"refused": True, "reason": "no matching articles",
                    "results": [], "disclaimer": DISCLAIMER}
        best = abs(rows[0]["score"] or 0)
        conf = round(min(1.0, best / 10.0), 3)  # crude proxy; refusal mainly on no-hits
        if conf < 0.02:
            return {"refused": True, "reason": "low retrieval confidence",
                    "confidence": conf, "results": [], "disclaimer": DISCLAIMER}
        return {"confidence": conf,
                "results": [{"chunk_id": r["chunk_id"], "snippet": r["text_display"][:240],
                             "citation": _cite(r), "score": r["score"]} for r in rows],
                "exact_article": _exact(query, conn),
                "disclaimer": DISCLAIMER}
    finally:
        if own:
            conn.close()


def _exact(query: str, conn: sqlite3.Connection):
    """'المادة 25 من قانون العمل' -> direct metadata resolution."""
    m = _ART_Q.search(query)
    if not m:
        return None
    art = int(m.group(1))
    rest = _ART_Q.sub("", query)
    laws = _find_law(conn, rest)
    if not laws:
        return None
    r = conn.execute("SELECT * FROM chunks WHERE law_id=? AND article_no=? ORDER BY chunk_id",
                     (laws[0]["law_id"], art)).fetchall()
    return [{"chunk_id": x["chunk_id"], "citation": _cite(x)} for x in r] or None


def list_law_articles(law_id: str, conn: sqlite3.Connection | None = None) -> dict:
    own = conn is None
    conn = conn or connect()
    try:
        rows = conn.execute(
            "SELECT article_no, article_suffix, COUNT(*) n FROM chunks WHERE law_id=?"
            " GROUP BY article_no, article_suffix ORDER BY article_no", (law_id,)).fetchall()
        if not rows:
            return {"refused": True, "reason": f"unknown law_id {law_id!r}",
                    "disclaimer": DISCLAIMER}
        return {"law_id": law_id,
                "articles": [{"article_no": r["article_no"], "suffix": r["article_suffix"],
                              "chunks": r["n"]} for r in rows],
                "disclaimer": DISCLAIMER}
    finally:
        if own:
            conn.close()


def get_amendments(law_id: str, conn: sqlite3.Connection | None = None) -> dict:
    own = conn is None
    conn = conn or connect()
    try:
        rows = conn.execute(
            "SELECT chunk_id, article_no, amended_by, repeals, source_url FROM chunks"
            " WHERE law_id=? AND (amended_by!='[]' OR repeals!='[]')",
            (law_id,)).fetchall()
        return {"law_id": law_id,
                "amendments": [{"article_no": r["article_no"],
                                "amended_by": json.loads(r["amended_by"] or "[]"),
                                "repeals": json.loads(r["repeals"] or "[]"),
                                "source_url": r["source_url"]} for r in rows],
                "disclaimer": DISCLAIMER}
    finally:
        if own:
            conn.close()


def check_effective_date(law_id: str, article_no: int,
                         conn: sqlite3.Connection | None = None) -> dict:
    own = conn is None
    conn = conn or connect()
    try:
        r = conn.execute(
            "SELECT effective_from, effective_to, status, source_url FROM chunks"
            " WHERE law_id=? AND article_no=? ORDER BY chunk_id LIMIT 1",
            (law_id, article_no)).fetchone()
        if r is None:
            return {"refused": True, "reason": "article not in corpus",
                    "disclaimer": DISCLAIMER}
        return {"law_id": law_id, "article_no": article_no,
                "effective_from": r["effective_from"], "effective_to": r["effective_to"],
                "status": r["status"], "source_url": r["source_url"],
                "disclaimer": DISCLAIMER}
    finally:
        if own:
            conn.close()
