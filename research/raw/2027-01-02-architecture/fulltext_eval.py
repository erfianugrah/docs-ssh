#!/usr/bin/env python3
"""Score today's search order combined with a full-text index, on all 44 labelled queries.

usage: fulltext_eval.py LABEL_TSV BASELINE_TSV DOCS_DIR INDEX_DB
LABEL_TSV is label.tsv of 2026-10-30-search-eval, BASELINE_TSV what its baseline.py wrote
for the live server on the same day as DOCS_DIR (a copy of /docs), INDEX_DB the porter.db of
fts_build.py. Combined rows use reciprocal rank fusion, k=60 over the first 100 of each list.
"today" has no fallback to the page text, which the live search has when no index row matches
(4 of the 44 queries on 2027-01-02), so combined rows are slightly understated.
"""
import re
import sqlite3
import sys
from collections import Counter

labels, baseline, docs, index_db = sys.argv[1:5]
K, DEPTH, RRF = 15, 100, 60


def table(path):
    with open(path, encoding="utf-8") as f:
        return [line.rstrip("\n").split("\t") for line in f]


queries = [q for q in table(labels)[1:] if q[0] in ("Y", "fixed")]
live = {(row[2], row[3]): int(row[0]) for row in table(baseline)[1:]}
origins = {row[0]: row[1] for row in table(f"{docs}/_origins.tsv")}
index = [("\t".join(row), row[0]) for row in table(f"{docs}/_index.tsv")]
full = sqlite3.connect(index_db)

small = sqlite3.connect(":memory:")
small.execute("CREATE TABLE page (id INTEGER PRIMARY KEY, path TEXT, source TEXT)")
small.execute("CREATE VIRTUAL TABLE fts USING fts5(path, title, summary, content='',"
              " tokenize='porter unicode61 remove_diacritics 2')")
for i, (line, path) in enumerate(index, 1):
    title, summary = (line.split("\t") + ["", ""])[1:3]
    small.execute("INSERT INTO page VALUES (?, ?, ?)", (i, path, path.split("/")[0]))
    small.execute("INSERT INTO fts(rowid, path, title, summary) VALUES (?, ?, ?, ?)",
                  (i, re.sub(r"[/_-]", " ", path), title, summary))


def today(query, source):
    terms = list(dict.fromkeys(t.strip('"').lower() for t in re.findall(r'"[^"]+"|\S+', query)))
    hits = []
    for n, (line, path) in enumerate(index):
        if source and not path.startswith(source + "/"):
            continue
        row = line.lower()
        if any(t in row for t in terms):
            row += "\t" + origins.get(path, "").lower()
            hits.append((-sum(t in row for t in terms), n, path))
    return [path for *_, path in sorted(hits)[:DEPTH]]


def bm25(db, weights, query, source):
    match = " OR ".join(f'"{t}"' for t in dict.fromkeys(re.findall(r"\w+", query.lower())))
    sql = "SELECT page.path FROM fts JOIN page ON page.id = fts.rowid WHERE fts MATCH ?"
    sql += " AND page.source = ?" if source else ""
    args = [match, source] if source else [match]
    return [row[0] for row in db.execute(f"{sql} ORDER BY bm25(fts, {weights}) LIMIT {DEPTH}", args)]


def fuse(*lists):
    score = Counter()
    for ranked in lists:
        for r, path in enumerate(ranked, 1):
            score[path] += 1 / (RRF + r)
    return [path for path, _ in sorted(score.items(), key=lambda x: (-x[1], x[0]))]


def rank(found, expected, url):
    found = found[:K]
    urls = Counter(origins.get(p, "") for p in found)
    return next((i for i, p in enumerate(found, 1) if "/docs/" + p == expected
                 or (url and origins.get(p) == url and urls[url] == 1)), 0)


ranks = {name: [] for name in ("today, live", "full text", "today + full text", "today + index without page text")}
for _, query, source, expected, url in queries:
    a, b, c = today(query, source), bm25(full, "3, 8, 2, 1", query, source), bm25(small, "3, 8, 2", query, source)
    ranks["today, live"].append(live[(query, source)])
    ranks["full text"].append(rank(b, expected, url))
    ranks["today + full text"].append(rank(fuse(a, b), expected, url))
    ranks["today + index without page text"].append(rank(fuse(a, c), expected, url))
base = ranks["today, live"]
for name, rs in ranks.items():
    hits = "  ".join(f"first {k}: {sum(0 < r <= k for r in rs)}" for k in (1, 5, 15))
    print(f"{name:<32} {hits}  of {len(rs)}  MRR {sum(1 / r for r in rs if r) / len(rs):.3f}"
          f"  first place gained {sum(v != 1 and r == 1 for v, r in zip(base, rs))},"
          f" lost {sum(v == 1 and r != 1 for v, r in zip(base, rs))}")
