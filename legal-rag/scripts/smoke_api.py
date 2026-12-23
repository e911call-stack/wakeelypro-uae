"""End-to-end API smoke test. Run the server first:

    python -m uvicorn app.api:app --port 8000
    python scripts/smoke_api.py
"""
from __future__ import annotations

import sys

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"


def main() -> None:
    with httpx.Client(base_url=BASE, timeout=15.0) as c:
        r = c.get("/health")
        r.raise_for_status()
        print("health:", r.json())

        r = c.get("/countries")
        r.raise_for_status()
        print("countries:", [x["code"] for x in r.json()["results"]],
              [x["laws"] for x in r.json()["results"]])

        r = c.get("/laws", params={"country": "JO"})
        r.raise_for_status()
        laws = r.json()
        print(f"laws: {laws['count']}")
        for l in laws["results"]:
            print(f"   [{l['id']}] {l['title']} ({l['law_type']} {l['law_number'] or '-'} {l['year'] or '-'})")

        if laws["results"]:
            q = sys.argv[2] if len(sys.argv) > 2 else "إجازة الأمومة"
            r = c.get("/search", params={"q": q, "country": "JO"})
            r.raise_for_status()
            data = r.json()
            print(f"search '{q}' mode={data['mode']} count={data['count']}")
            for hit in data["results"][:5]:
                print(f"   [{hit['law_id']}/{hit['article_no']}] {hit['title'][:50]} :: {hit['snippet'][:70]}")

            law_id = laws["results"][0]["id"]
            r = c.get(f"/laws/{law_id}", params={"articles": "true"})
            r.raise_for_status()
            detail = r.json()
            print(f"law {law_id}: {len(detail.get('articles', []))} articles")

    print("SMOKE TEST PASSED")


if __name__ == "__main__":
    main()
