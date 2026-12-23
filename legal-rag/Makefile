PY ?= python

.PHONY: extract parse index eval test full uae dubai abudhabi uae-index

extract:
	$(PY) -c "import sys; sys.path.insert(0,'src'); print('extraction runs inside build_corpus; see src/extract.py')"

parse:
	$(PY) -m src.indexing

index:
	$(PY) -m src.indexing

eval:
	$(PY) -m src.eval

test:
	$(PY) -m pytest tests/ -q

full:
	$(PY) scripts/ingest.py hf_uae dubai_github
	$(PY) -m src.hf_ingest
	$(PY) -m src.indexing

# Phase 2: UAE federal (HF snapshot) -> app DB + agent chunks/index
uae:
	$(PY) scripts/ingest.py hf_uae
	$(PY) -m src.hf_ingest
	$(PY) -m src.indexing

dubai:
	$(PY) scripts/ingest.py dubai_github

abudhabi:
	$(PY) scripts/ingest.py abudhabi_gazette

uae-index:
	$(PY) -m src.hf_ingest
	$(PY) -m src.indexing
