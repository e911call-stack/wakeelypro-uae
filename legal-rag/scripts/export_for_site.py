"""Export the UAE corpus (app DB) to wakeelypro site import CSVs.

Targets the site-repo importer (`scripts/import-laws.ts`, columns:
lawName,lawNameEn,lawNumber,lawType,articleNumber,title,content,status,
effectiveFrom,amendedBy,supersededBy,sourceUrl; upsert key
(lawName, articleNumber); max 20M chars/file, content 10..50k chars).

Site `lawType` is a DOMAIN enum (rental|labor|traffic|consumer|family|
civil|constitutional|social|commercial) — mapped heuristically from the
law title. One CSV per group (federal/dubai/abudhabi) to stay under the
20M-char import cap. Jurisdiction is not an import column: group files
are the jurisdiction signal (AE / AE-DU / AE-AZ on the site side).

Usage:
    python scripts/export_for_site.py [--db data/legal.db] [--out data/site-export]
    # then, in the site repo:
    #   npm run corpus:import -- legal-rag/data/site-export/federal.csv --dry-run
"""
from __future__ import annotations

import argparse
import csv
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import connect

COLUMNS = ["lawName", "lawNameEn", "lawNumber", "lawType", "articleNumber",
           "title", "content", "status", "effectiveFrom", "amendedBy",
           "supersededBy", "sourceUrl"]

_RULES = [
    ("constitutional", ("constitution", "دستور")),
    ("labor", ("labor", "labour", "employment", "عمل", "موارد بشرية")),
    ("family", ("personal status", "family", "marriage", "أحوال شخصية", "أسرة", "زواج")),
    ("rental", ("tenancy", "rental", "ejari", "إيجار", "تأجير")),
    ("traffic", ("traffic", "مرور", "سير ومركبات")),
    ("social", ("pension", "social security", "تقاعد", "ضمان اجتماعي", "رعاية اجتماعية")),
    ("commercial", ("compan", "commercial", "trade", "insolvency", "شركات", "تجاري", "إفلاس", "تجارة")),
    ("consumer", ("consumer", "مستهلك")),
    ("civil", ("civil", "evidence", "procedure", "execution", "مدني", "إثبات", "مرافعات", "تنفيذ")),
]


def site_law_type(title: str, fallback_raw: str | None) -> str:
    t = (title or "").lower()
    for tag, keys in _RULES:
        if any(k in t for k in keys):
            return tag
    return "civil"


def _group(emirate: str | None) -> str:
    if emirate == "Dubai":
        return "dubai"
    if emirate == "Abu Dhabi":
        return "abudhabi"
    return "federal"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=None)
    ap.add_argument("--out", default="data/site-export")
    args = ap.parse_args()

    conn = connect(args.db)
    cols = {r[1] for r in conn.execute("PRAGMA table_info(laws)")}
    extra = "l.emirate, l.lang, l.law_type," if {"emirate", "lang", "law_type"} <= cols else "NULL, NULL, NULL,"
    rows = conn.execute(
        f"""SELECT l.title, l.law_number, l.year, l.status, l.source_url,
                   {extra}
                   a.article_no, a.article_label, a.seq, a.text
            FROM laws l JOIN articles a ON a.law_id = l.id
            WHERE l.country_code='AE'
            ORDER BY l.emirate, l.title, a.seq"""
    ).fetchall()
    conn.close()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    handles, writers, counts, skipped = {}, {}, {}, 0
    try:
        for r in rows:
            (title, number, year, status, source_url, emirate, lang,
             raw_type, art_no, art_label, seq, text) = r
            content = " ".join((text or "").split())
            if not (10 <= len(content) <= 49_000):
                skipped += 1
                continue
            group = _group(emirate)
            if group not in writers:
                fh = open(out_dir / f"{group}.csv", "w", newline="", encoding="utf-8")
                handles[group] = fh
                writers[group] = csv.DictWriter(fh, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL)
                writers[group].writeheader()
            law_number = ""
            if number is not None and year is not None:
                law_number = f"{number}/{year}"
            elif number is not None:
                law_number = str(number)
            elif year is not None:
                law_number = str(year)
            is_ar = (lang or "").startswith("ar")
            writers[group].writerow({
                "lawName": title,
                "lawNameEn": "" if is_ar else title,
                "lawNumber": law_number,
                "lawType": site_law_type(title, raw_type),
                "articleNumber": str(art_label or art_no or seq),
                "title": (art_label or "")[:500],
                "content": content,
                "status": status if status in ("in_force", "amended", "repealed", "superseded") else "in_force",
                "effectiveFrom": "",
                "amendedBy": "",
                "supersededBy": "",
                "sourceUrl": (source_url or "")[:2000],
            })
            counts[group] = counts.get(group, 0) + 1
    finally:
        for fh in handles.values():
            fh.close()
    print(f"rows: {counts} skipped(content bounds): {skipped} -> {out_dir}")


if __name__ == "__main__":
    main()
