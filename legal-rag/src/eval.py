"""Stage 7 (pilot): retrieval eval over eval/questions.jsonl using the FTS5
BM25 index. Reports recall@5, recall@10, MRR, exact-article hit rate.
OCR CER: pending tesseract-ara binary on this machine (see README)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ROOT  # noqa: E402
from indexing import connect  # noqa: E402
import tools as agent_tools  # noqa: E402

QUESTIONS = ROOT / "eval" / "questions.jsonl"


def evaluate(path: Path = QUESTIONS) -> dict:
    conn = connect()
    qs = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    r5 = r10 = mrr = exact = exact_eligible = 0
    misses = []
    for q in qs:
        res = agent_tools.search_laws(q["question"], conn=conn, limit=10)
        gold = (q["gold_law_id"], q["gold_article"])
        ranks = []
        for i, h in enumerate(res.get("results", [])):
            cid = h["chunk_id"]
            m = __import__("re").match(r"(.+)#a(\d+)", cid)
            if m and (m.group(1), int(m.group(2))) == gold:
                ranks.append(i + 1)
        if ranks:
            r = ranks[0]
            mrr += 1.0 / r
            if r <= 5:
                r5 += 1
            if r <= 10:
                r10 += 1
        else:
            misses.append({"question": q["question"], "gold": list(gold),
                           "top": [h["chunk_id"] for h in res.get("results", [])[:3]]})
        import re as _re
        if _re.search(r"المادة\s*\(?\s*\d+", q["question"]):
            exact_eligible += 1
            ex = res.get("exact_article") or []
            if any(h["citation"]["article"] == gold[1] for h in ex):
                exact += 1
    n = max(len(qs), 1)
    conn.close()
    return {"n": len(qs), "recall@5": round(r5 / n, 3), "recall@10": round(r10 / n, 3),
            "MRR": round(mrr / n, 3),
            "exact_article_hit": round(exact / max(exact_eligible, 1), 3),
            "exact_eligible": exact_eligible, "misses": misses}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    out = evaluate()
    print(json.dumps(out, ensure_ascii=False, indent=2))
