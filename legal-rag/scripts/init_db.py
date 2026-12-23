"""Initialize the database: python scripts/init_db.py"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import init_db, stats  # noqa: E402


def main() -> None:
    conn = init_db()
    print("Database initialized.")
    for k, v in stats(conn).items():
        print(f"  {k}: {v}")
    conn.close()


if __name__ == "__main__":
    main()
