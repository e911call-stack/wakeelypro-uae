"""Run the full Abu Dhabi Gazette crawl (resume-safe: skips ingested editions).

Long-running (~143 PDF editions); run alone — one DB writer at a time.
Usage: python scripts/run_abudhabi_full.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import init_db, stats  # noqa: E402
from app.ingest.uae import ingest_abudhabi_gazette  # noqa: E402


def main() -> None:
    conn = init_db()
    try:
        print(ingest_abudhabi_gazette(conn, limit=500), flush=True)
        print(stats(conn), flush=True)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
