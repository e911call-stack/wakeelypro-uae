"""Tests for Stages 2-4 (quality/repair, chunking, QA) and Stage 8 tools.
Chunking tests run on synthetic Arabic legal text (no network)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))

from extract import quality_metrics, repair_text  # noqa: E402
from chunking import chunk_document, qa_sequential  # noqa: E402

SAMPLE = """الباب الأول
المادة 1
يسمى هذا القانون (قانون الاختبار لسنة 2025) ويعمل به بعد مرور شهر على نشره.

المادة 2
يكون للكلمات التالية المعاني المخصصة لها:
الوزير: وزير العدل.
العامل: كل شخص يؤدي عملا لقاء أجر.

المادة (3)
يحظر على صاحب العمل تشغيل الحدث قبل بلوغه السادسة عشرة.

المادة 4
أ- يعاقب بالحبس مدة لا تزيد على سنة كل مخالف لأحكام هذا القانون.
ب- ويعاقب بالغرامة كل من عاد إلى المخالفة.

المادة الخامسة
تصدر التعليمات التنفيذية اللازمة لتنفيذ أحكام هذا القانون."""


def _rec(text):
    return {"doc_id": "test_doc", "extraction_method": "html_dom",
            "pages": [{"page": 1, "text": text, "ocr_confidence": None}]}


META = {"title_ar": "قانون الاختبار", "law_number": 7, "year": 2025,
        "law_type": "law", "gazette_date": "2025-01-01", "fetched_at": "2026-01-01"}


def test_quality_good_text():
    q = quality_metrics(SAMPLE)
    assert q["verdict"] == "good" or q["quality_score"] >= 0.5


def test_quality_bad_tatweel():
    bad = "القـانـون المــادة واحــد اثنــان ثــلاثــة"
    assert quality_metrics(bad)["verdict"] in ("bad", "poor")


def test_repair_strips_tatweel_and_pageno():
    out = repair_text("القـانـون\n3064\nالمادة الأولى")
    assert "ـ" not in out and "3064" not in out


def test_chunk_articles_and_suffix():
    chunks = chunk_document(_rec(SAMPLE), META, source="test", source_url="http://x")
    nos = [c["article_no"] for c in chunks]
    assert nos == [1, 2, 3, 4, 5], nos
    a4 = [c for c in chunks if c["article_no"] == 4][0]
    assert len(a4["paragraph_ids"]) == 2
    from app.normalize import normalize
    assert normalize("المادة 4") in a4["embedding_text"]  # normalized ة→ه


def test_mukarrara_suffix():
    txt = SAMPLE + "\n\nالمادة 5 مكررة\nيستبدل نص المادة الخامسة مكررة بالنص التالي."
    chunks = chunk_document(_rec(txt), META, source="test", source_url="http://x")
    m = [c for c in chunks if c["article_no"] == 5 and c["article_suffix"]]
    assert m and m[0]["article_suffix"] == "مكررة"


def test_qa_gap_detection(tmp_path):
    chunks = chunk_document(_rec(SAMPLE.replace("المادة (3)\nيحظر", "المادة (6)\nيحظر")),
                            META, source="test", source_url="http://x")
    issues = qa_sequential(chunks, tmp_path / "qa.csv")
    assert any(i["issue"] == "gap" for i in issues)


def test_tools_refusal_and_lookup():
    """Stage 8 tools against the synthetic index built in-memory."""
    import sqlite3, json
    from indexing import build_index
    import tempfile, os
    chunks = chunk_document(_rec(SAMPLE), META, source="test", source_url="http://x/1")
    with tempfile.TemporaryDirectory() as td:
        cp = Path(td) / "c.jsonl"; db = Path(td) / "i.db"
        cp.write_text("\n".join(json.dumps(c, ensure_ascii=False) for c in chunks),
                      encoding="utf-8")
        build_index(cp, db)
        import tools
        conn = sqlite3.connect(str(db)); conn.row_factory = sqlite3.Row
        hit = tools.get_article("قانون الاختبار", 3, conn=conn)
        assert not hit.get("refused") and "يحظر" in hit["parts"][0]["text"]
        assert hit["law"]["source_url"] == "http://x/1"
        miss = tools.get_article("قانون الاختبار", 99, conn=conn)
        assert miss["refused"] is True
        res = tools.search_laws("يحظر تشغيل الحدث", conn=conn)
        assert res["results"] and res["results"][0]["citation"]["article"] == 3
        arts = tools.list_law_articles("test_doc", conn=conn)
        assert [a["article_no"] for a in arts["articles"]] == [1, 2, 3, 4, 5]
        eff = tools.check_effective_date("test_doc", 1, conn=conn)
        assert eff["effective_from"] == "2025-01-01"
        conn.close()


def test_split_articles_english():
    from app.legal_text import split_articles
    txt = ("Article (1)\nThe UAE is a sovereign state.\n\n"
           "Article (2)\nTerritory includes islands.\n\n"
           "Article (3)\nThe capital is Abu Dhabi.")
    arts = split_articles(txt)
    assert [a["article_no"] for a in arts] == [1, 2, 3]
    assert "sovereign" in arts[0]["text"]


def test_chunk_english_articles():
    txt = ("Article (1)\nFirst sovereign provision.\n\n"
           "Article (2)\nSecond provision here.\n\n"
           "Article (3)\nThird provision here.")
    chunks = chunk_document(_rec(txt), META, source="test", source_url="http://x")
    assert [c["article_no"] for c in chunks] == [1, 2, 3]


def test_parse_law_meta_en_ar():
    from app.ingest.uae import parse_law_meta
    lt, num, year = parse_law_meta(
        "Federal Decree by Law Concerning the Protection of Personal Data",
        {"text": "Federal Decree by Law No. (45) of 2021 Concerning..."})
    assert (lt, num, year) == ("مرسوم بقانون", 45, 2021)
    lt, num, year = parse_law_meta("Law No. (4) of 2022 Regulating Virtual Assets")
    assert (num, year) == (4, 2022)


def test_tools_english_article_query(tmp_path):
    import sqlite3, json
    from indexing import build_index
    txt = ("Article (1)\nSovereign provision one.\n\n"
           "Article (2)\nTerritory provision two.\n\n"
           "Article (3)\nCapital provision three.")
    meta = dict(META, title_ar="UAE Test Law", law_number=2, year=2024)
    chunks = chunk_document(_rec(txt), meta, source="hf_uae", source_url="http://x/9")
    for c in chunks:
        c.update({"jurisdiction": "federal", "emirate": None,
                  "lang": "en", "country_code": "AE"})
    cp = tmp_path / "c.jsonl"; db = tmp_path / "i.db"
    cp.write_text("\n".join(json.dumps(c, ensure_ascii=False) for c in chunks),
                  encoding="utf-8")
    build_index(cp, db)
    import tools
    conn = sqlite3.connect(str(db)); conn.row_factory = sqlite3.Row
    hit = tools.get_article("UAE Test Law", 2, conn=conn)
    assert not hit.get("refused") and "Territory" in hit["parts"][0]["text"]
    assert hit["law"]["lang"] == "en" and hit["law"]["country_code"] == "AE"
    res = tools.search_laws("territory provision", filters={"country_code": "AE"}, conn=conn)
    assert res["results"]
    conn.close()


def test_export_jurisdiction_and_unique_article():
    """Site exporter: jurisdiction per group + gazette dup disambiguation."""
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "export_for_site", Path(__file__).resolve().parents[1] / "scripts" / "export_for_site.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    assert mod.jurisdiction_code(None) == "AE"
    assert mod.jurisdiction_code("Dubai") == "AE-DU"
    assert mod.jurisdiction_code("Abu Dhabi") == "AE-AZ"
    seen = {}
    k1 = ("abudhabi", "Gazette 2019-e1", "Article (1)")
    k2 = ("abudhabi", "Gazette 2019-e2", "Article (1)")
    assert mod.unique_article_number(k1, "Article (1)", seen) == "Article (1)"
    assert mod.unique_article_number(k1, "Article (1)", seen) == "Article (1) #2"
    # Same label in a different law is NOT suffixed.
    assert mod.unique_article_number(k2, "Article (1)", seen) == "Article (1)"
    assert "jurisdictionCode" in mod.COLUMNS and "verified" in mod.COLUMNS
