"""Smoke-test source parsers (no PyMuPDF needed)."""
import sys
from pathlib import Path
from urllib.parse import urljoin

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bs4 import BeautifulSoup

from app.ingest.http import fetch_text

CONSTITUTION_PAGE = "https://pm.gov.jo/ar/Pages/الدستور_الأردني"
MOL_LAWS_PAGE = "https://mol.gov.jo/AR/List/القوانين"


def main() -> None:
    html = fetch_text(CONSTITUTION_PAGE)
    soup = BeautifulSoup(html, "lxml")
    seen: set[str] = set()
    chapters = []
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if not href.lower().endswith(".pdf"):
            continue
        if "الفصل" not in href and "الفصل" not in a.get_text():
            continue
        url = urljoin(CONSTITUTION_PAGE, href)
        if url in seen:
            continue
        seen.add(url)
        chapters.append((" ".join(a.get_text(" ").split()), url))
    print(f"constitution chapters: {len(chapters)}")
    for label, url in chapters:
        print(f"   {label} -> {url[:110]}")

    html2 = fetch_text(MOL_LAWS_PAGE)
    soup2 = BeautifulSoup(html2, "lxml")
    rows = []
    for row in soup2.select("div[id*='lvDocumentLibraryView_RowItem_']"):
        label = row.find("label")
        link = row.find("a", href=lambda h: h and h.lower().endswith(".pdf"))
        if label and link:
            rows.append((" ".join(label.get_text(" ").split()), link["href"]))
    print(f"mol entries: {len(rows)}")
    for title, href in rows:
        print(f"   {title} -> {href[:100]}")


if __name__ == "__main__":
    main()
