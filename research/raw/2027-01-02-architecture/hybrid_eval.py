#!/usr/bin/env python3
"""Score keyword, full-text, embedding and combined ranking on the labelled queries.

usage: hybrid_eval.py LABEL_TSV DOCS_DIR DB_DIR VEC_DIR
Only queries that name a source are scored; their sources are embedded once into
VEC_DIR with the model and text length the nightly embedding uses (first 2000
characters, bge-small-en-v1.5). "today" repeats the live search (terms counted in
path, title, summary and URL; ties in file order) and has to match the live score
before any other row counts. Combined rows use reciprocal rank fusion with k=60
over the first 100 of each list. All variants were fixed before the first run.
"""
import os
import re
import sqlite3
import sys
import time
from collections import Counter

import numpy as np
from fastembed import TextEmbedding

labels, docs, dbs, vec_dir = sys.argv[1:5]
K, DEPTH, RRF = 15, 100, 60
queries = [line.split("\t") for line in open(labels, encoding="utf-8").read().splitlines()[1:]]
queries = [q for q in queries if q[0] in ("Y", "fixed") and q[2]]
sources = {q[2] for q in queries}
origins = {}
for line in open(f"{docs}/_origins.tsv", encoding="utf-8"):
    path, url = line.rstrip("\n").split("\t")[:2]
    if path.split("/")[0] in sources:
        origins[path] = url
index = {}
for line in open(f"{docs}/_index.tsv", encoding="utf-8"):
    path = line.split("\t", 1)[0]
    if path.split("/")[0] in sources:
        index.setdefault(path.split("/")[0], []).append((path, line.rstrip("\n") + "\t" + origins.get(path, "")))
print("pages per source:", {s: len(r) for s, r in sorted(index.items())}, flush=True)

model = TextEmbedding("BAAI/bge-small-en-v1.5", threads=6)


def vectors(source):
    f = f"{vec_dir}/{source}.npy"
    if not os.path.exists(f):
        texts = [open(f"{docs}/{p}", "rb").read().decode("utf-8", "replace")[:2000] for p, _ in index[source]]
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        t, out = time.time(), np.zeros((len(texts), 384), np.float32)
        for i, v in zip(order, model.embed([texts[i] for i in order], batch_size=32)):
            out[i] = v / np.linalg.norm(v)
        np.save(f, out)
        print(f"{source}: {len(texts)} pages in {time.time() - t:.0f} s", flush=True)
    return np.load(f)


def today(q, source):
    terms = [t.strip('"').lower() for t in re.findall(r'"[^"]+"|\S+', q)]
    hits = []
    for path, row in index[source]:
        low = row.lower()
        plain = row.rsplit("\t", 1)[0].lower()
        if any(t in plain for t in terms):
            hits.append((-sum(t in low for t in dict.fromkeys(terms)), len(hits), path))
    return [p for _, _, p in sorted(hits)[:DEPTH]]


db = sqlite3.connect(f"{dbs}/porter.db")


def full_text(q, source):
    terms = dict.fromkeys(re.findall(r"\w+", q.lower()))
    match = " OR ".join(f'"{t}"' for t in terms)
    return [r[0] for r in db.execute(
        "SELECT page.path FROM fts JOIN page ON page.id = fts.rowid WHERE fts MATCH ? AND page.source = ?"
        " ORDER BY bm25(fts, 3, 8, 2, 1) LIMIT ?", (match, source, DEPTH))]


def meaning(q, source):
    v = next(iter(model.query_embed(q)))
    scores = vectors(source) @ (v / np.linalg.norm(v))
    return [index[source][i][0] for i in np.argsort(-scores, kind="stable")[:DEPTH]]


def fuse(*lists):
    score = Counter()
    for ranked in lists:
        for r, p in enumerate(ranked, 1):
            score[p] += 1 / (RRF + r)
    return [p for p, _ in sorted(score.items(), key=lambda x: (-x[1], x[0]))]


def rank(found, expected, url):
    found = found[:K]
    urls = Counter(origins.get(p, "") for p in found)
    return next((i for i, p in enumerate(found, 1) if "/docs/" + p == expected
                 or (url and origins.get(p) == url and urls[url] == 1)), 0)


for s in sorted(sources & index.keys()):
    vectors(s)
ranks = {}
for label, q, source, expected, url in queries:
    if source not in index:
        print("no such source:", source)
        continue
    a, b, c = today(q, source), full_text(q, source), meaning(q, source)
    lists = {"today": a, "full text": b, "meaning": c, "today+full text": fuse(a, b),
             "today+meaning": fuse(a, c), "full text+meaning": fuse(b, c), "all three": fuse(a, b, c)}
    for name, found in lists.items():
        ranks.setdefault(name, []).append((label, rank(found, expected, url), q, source))
for name, rs in ranks.items():
    for group in ("Y", "fixed", "all"):
        g = [r for lab, r, *_ in rs if group in (lab, "all")]
        hits = "  ".join(f"hit@{k} {sum(0 < r <= k for r in g)}/{len(g)}" for k in (1, 5, 15))
        print(f"{name:<18} {group:<6} {hits}  MRR@15 {sum(1 / r for r in g if r) / len(g):.3f}")
print("label\t" + "\t".join(ranks) + "\tquery\tsource")
for i, (label, _, q, source) in enumerate(ranks["today"]):
    print(label + "\t" + "\t".join(str(ranks[n][i][1]) for n in ranks) + f"\t{q}\t{source}")
