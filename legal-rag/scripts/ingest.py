"""Run UAE ingestion adapters (wakeelypro-uae: UAE only).

Usage:
    python scripts/ingest.py                    # all UAE sources
    python scripts/ingest.py hf_uae             # UAE federal (HF snapshot)
    python scripts/ingest.py dubai_github       # Dubai (EN + AR)
    python scripts/ingest.py abudhabi_gazette   # Abu Dhabi Gazette PDFs (6 new/run)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import init_db, stats  # noqa: E402
from app.ingest.uae import ADAPTERS


def main() -> None:
    names = sys.argv[1:] or list(ADAPTERS)
    unknown = [n for n in names if n not in ADAPTERS]
    if unknown:
        print(f"Unknown source(s): {unknown}. Available: {list(ADAPTERS)}")
        sys.exit(2)

    conn = init_db()
    for name in names:
        print(f"→ {name} ...")
        try:
            result = ADAPTERS[name](conn)
        except Exception as exc:  # noqa: BLE001 — one source failing must not stop others
            result = {"source": name, "status": "error", "error": str(exc)}
        print(json.dumps(result, ensure_ascii=False, indent=2, default=str))

    print("\nDatabase stats:")
    for k, v in stats(conn).items():
        print(f"  {k}: {v}")
    conn.close()


if __name__ == "__main__":
    main()
