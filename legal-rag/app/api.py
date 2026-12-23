"""FastAPI app: public search/fetch REST API (Arabic legal corpus)."""
from __future__ import annotations

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .db import connect, stats
from .search import get_law, list_laws, search_articles

app = FastAPI(
    title="Legal RAG API",
    description="واجهة برمجية لبحث النصوص التشريعية (الأردن — الإمارات — الكويت)",
    version=__version__,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Phase 5 will replace this with API-key scoping
    allow_methods=["GET"],
    allow_headers=["*"],
)


def db():
    return connect()


@app.get("/health")
def health():
    conn = db()
    try:
        return {"status": "ok", "version": __version__, **stats(conn)}
    finally:
        conn.close()


@app.get("/countries")
def countries():
    conn = db()
    try:
        rows = conn.execute(
            """SELECT c.code, c.name_ar, c.name_en,
                      COUNT(l.id) AS laws
               FROM countries c
               LEFT JOIN laws l ON l.country_code = c.code
               GROUP BY c.code ORDER BY c.code"""
        ).fetchall()
        return {"results": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.get("/search")
def search(
    q: str = Query(..., min_length=2, description="عبارة البحث (عربي/English)"),
    country: str | None = Query(None, min_length=2, max_length=2),
    law_type: str | None = Query(None, description="قانون / نظام / لائحة / دستور"),
    emirate: str | None = Query(None, description="Dubai / Abu Dhabi (AE only)"),
    jurisdiction: str | None = Query(None, description="federal / emirate"),
    lang: str | None = Query(None, description="ar / en"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    conn = db()
    try:
        return search_articles(
            conn, q, country=country, law_type=law_type, emirate=emirate,
            jurisdiction=jurisdiction, lang=lang, limit=limit, offset=offset,
        )
    finally:
        conn.close()


@app.get("/laws")
def laws(
    country: str | None = Query(None, min_length=2, max_length=2),
    q: str | None = Query(None, min_length=2),
    emirate: str | None = Query(None),
    jurisdiction: str | None = Query(None),
    lang: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    conn = db()
    try:
        results = list_laws(
            conn, country=country, q=q, emirate=emirate,
            jurisdiction=jurisdiction, lang=lang, limit=limit, offset=offset,
        )
        return {"count": len(results), "results": results}
    finally:
        conn.close()


@app.get("/laws/{law_id}")
def law_detail(law_id: int, articles: bool = Query(False, description="إرجاع نص المواد")):
    conn = db()
    try:
        law = get_law(conn, law_id, with_articles=articles)
        if not law:
            raise HTTPException(status_code=404, detail="القانون غير موجود")
        return law
    finally:
        conn.close()


@app.get("/laws/{law_id}/articles/{article_no}")
def article_detail(law_id: int, article_no: int):
    conn = db()
    try:
        row = conn.execute(
            "SELECT id, article_no, article_label, chapter, text "
            "FROM articles WHERE law_id = ? AND article_no = ?",
            (law_id, article_no),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="المادة غير موجودة")
        return dict(row)
    finally:
        conn.close()
