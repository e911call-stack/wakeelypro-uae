# Legal RAG — قوانين الإمارات (UAE) · wakeelypro-uae

UAE legal corpus (federal + Dubai + Abu Dhabi) with a public search/fetch REST API and agentic-RAG agent tools. **UAE only.**

## Stack

- **Storage**: SQLite (WAL) + FTS5 BM25 full-text search — zero dependencies
- **Ingestion**: per-country source adapters → PDF text extraction → article splitting (المادة)
- **API**: FastAPI — `search` and `fetch` only (no Q&A endpoint for third parties)
- Swap-in later: Postgres + pgvector (semantic search), RAGFlow DeepDoc (OCR for scanned gazettes), Ollama/Qwen (Q&A in our own UI)

## Setup

```powershell
cd legal-rag
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python scripts/init_db.py
python scripts/ingest.py hf_uae          # UAE federal (237 laws)
python scripts/ingest.py dubai_github    # Dubai EN+AR (419 instruments)
python scripts/ingest.py abudhabi_gazette # Abu Dhabi Gazette (6 new editions/run)
make uae-index                            # chunks -> agent index (index.db)
python scripts/export_for_site.py        # -> data/site-export/{federal,dubai,abudhabi}.csv
# site repo: npm run corpus:import -- legal-rag/data/site-export/federal.csv --dry-run
```

## Run the API

```powershell
python -m uvicorn app.api:app --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000/docs> for interactive docs (Arabic descriptions included).

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | liveness + corpus stats |
| GET | `/countries` | countries with law counts |
| GET | `/search?q=...&country=JO&law_type=قانون&limit=20` | article-level search (BM25, AND→OR fallback) |
| GET | `/laws?country=JO&q=عمل` | list laws |
| GET | `/laws/{id}?articles=true` | law detail (+ full text) |
| GET | `/laws/{id}/articles/{n}` | fetch a single article |

Example:

```powershell
curl "http://127.0.0.1:8000/search?q=إجازة%20الأمومة&country=JO"
```

## Crawling rules

Identifiable UA, 1s minimum delay per host, PDF download cache
(`data/downloads/`, re-runs are free). Scanned PDFs without a text layer are
reported and skipped (OCR via RAGFlow DeepDoc comes in the deployment phase).

## Data model

```
countries  (code, name_ar, name_en)
sources    (code, country, name, base_url)
laws       (country, title, law_type, law_number, year, status, pdf_url, content_hash, ...)
articles   (law_id, article_no, article_label, chapter, seq, text, text_norm)
articles_fts  FTS5 index (title_norm, text_norm) kept in sync by triggers
```

- `text` keeps authentic spelling for display; `text_norm` folds alef/hamza/ya/ta-marbuta,
  strips tashkeel, unifies digits — so queries recall regardless of spelling variants.
- Re-ingesting a source replaces that law's articles atomically; FTS triggers handle the index.

## Sources (Phase 2 — UAE federal / Dubai / Abu Dhabi)

| Adapter | Source | Notes |
|---|---|---|
| `hf_uae` | HF `endomorphosis/ipfs_uae_laws` (snapshot of uaelegislation.gov.ae) | 237 official federal laws, 12,566 articles (EN). Parquet download (datasets-server `/rows` 429s); 159 Common-Crawl fragment rows with junk titles are filtered out. Sync-purges stale rows on full runs |
| `dubai_github` | `lexifina/uae-dubai-law` (ex dlp.dubai.gov.ae / SLC) | 101 English acts (per-article files, `data/laws.csv`) + 318 Arabic instruments (`التشريعات/`); shallow-cloned to `data/raw/uae-dubai-law` |
| `abudhabi_gazette` | abudhabi.gov.ae Official Gazette | 143 monthly editions (2009+ EN via `.ashx` media handlers) discovered on the listing page; polite cached PDF download, resume-safe (skips ingested editions). Default script run ingests 6 new editions; run full via `ingest_abudhabi_gazette(conn, limit=143)` |
| `src/crawl_uae.py` | uaelegislation.gov.ae / dlp.dubai.gov.ae (Playwright) | Official-portal refresh path (Cloudflare WAF ⇒ real Chromium only, never forged) |

```powershell
python scripts/ingest.py hf_uae          # UAE federal -> app DB
python scripts/ingest.py dubai_github    # Dubai EN+AR -> app DB
python scripts/ingest.py abudhabi_gazette # Abu Dhabi (6 new editions/run)
make uae-index                           # HF+Dubai chunks -> chunks.jsonl -> index.db (agent tools)
```

Laws carry `jurisdiction` (federal/emirate), `emirate` (Dubai/Abu Dhabi),
`lang` (ar/en) and `external_id`; filter with
`/search?...&country=AE&emirate=Dubai&lang=en` (same on `/laws`).
**Run one writer at a time** — SQLite allows one writer; parallel ingests
collide (`database is locked`, mitigated by `busy_timeout` but still slow).

## Roadmap

1. ~~Phase 1: previous-market MVP (superseded by the UAE fork)~~
2. ~~Phase 2: UAE (federal HF snapshot + Dubai mirror + Abu Dhabi gazette)~~ ← current
3. Phase 3: Kuwait (gazette + moj.gov.kw)
4. Phase 4: daily cron + change detection (`content_hash`) + amendment tracking
5. Phase 5: API keys, rate limits, Postgres+pgvector semantic search → VPS deploy

## Corpus pipeline (`src/`)

Article-level corpus ready for hybrid retrieval (agent tools in `src/tools.py`).

```powershell
make uae-index  # HF federal + Dubai chunks -> data/chunks.jsonl -> data/index.db
make index      # chunks.jsonl -> data/index.db (SQLite FTS5 BM25)
make test       # unit tests (chunking, quality, tools)
make full       # UAE federal + Dubai end-to-end
```

Official-portal refresh uses real Chromium via Playwright (`src/crawl_uae.py`
for uaelegislation.gov.ae / dlp.dubai.gov.ae) — we never forge WAF/session
payloads. Bulk seed comes from the HF snapshot + Dubai GitHub mirror
(see Phase 2 sources above).

Chunks: `data/chunks.jsonl` (schema in `src/chunking.py`), QA gaps in
`reports/qa_gaps.csv`, amendment links in `reports/amendments.json`.
Agent tools (`src/tools.py`): `get_article`, `search_laws`, `get_amendments`,
`list_law_articles`, `check_effective_date` — all return citations and refuse
on low confidence. Full-stack deployment (Postgres+pgvector/OpenSearch/Qdrant,
bge-m3/e5 embedder benchmark, reranker, 50-question eval, OCR CER) is staged in
`docker-compose.yml` + README notes; pilot indexing is local FTS5 BM25.

Disclaimer: informational only, not legal advice; the Official Gazette prevails.
