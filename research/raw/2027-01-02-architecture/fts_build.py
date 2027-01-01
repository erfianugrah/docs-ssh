#!/usr/bin/env python3
"""Build SQLite FTS5 indexes over a copy of the published docs and time them.

usage: fts_build.py DOCS_DIR OUT_DIR
Writes OUT_DIR/plain.db (unicode61) and OUT_DIR/porter.db (porter stemming over
unicode61). Rows come from _index.tsv (path, title, summary); body is the file.
Each database is contentless, so it holds the index and no second copy of the
text, and a row can still be deleted (contentless_delete).
"""
import os
import sqlite3
import sys
import time
from multiprocessing import Process

docs, out = sys.argv[1], sys.argv[2]


def rows():
    with open(os.path.join(docs, "_index.tsv"), encoding="utf-8") as f:
        for line in f:
            path, title, summary = (line.rstrip("\n").split("\t") + ["", ""])[:3]
            try:
                with open(os.path.join(docs, path), encoding="utf-8", errors="replace") as page:
                    body = page.read()
            except OSError:
                body = ""
            yield path, title, summary, body


def build(name, tokenizer):
    db_path = os.path.join(out, name + ".db")
    if os.path.exists(db_path):
        os.remove(db_path)
    db = sqlite3.connect(db_path)
    db.executescript("PRAGMA journal_mode=off; PRAGMA synchronous=off; PRAGMA cache_size=-200000;")
    db.execute("CREATE TABLE page (id INTEGER PRIMARY KEY, path TEXT UNIQUE, source TEXT, title TEXT)")
    db.execute(
        "CREATE VIRTUAL TABLE fts USING fts5(path, title, summary, body,"
        f" content='', contentless_delete=1, tokenize='{tokenizer}')"
    )
    t = time.perf_counter()
    n = size = 0
    for i, (path, title, summary, body) in enumerate(rows(), 1):
        db.execute("INSERT INTO page VALUES (?, ?, ?, ?)", (i, path, path.split("/")[0], title))
        db.execute("INSERT INTO fts(rowid, path, title, summary, body) VALUES (?, ?, ?, ?, ?)",
                   (i, path.replace("/", " ").replace("-", " ").replace("_", " "), title, summary, body))
        n, size = i, size + len(body)
    db.commit()
    db.execute("CREATE INDEX page_source ON page(source)")
    db.execute("INSERT INTO fts(fts) VALUES ('optimize')")
    db.commit()
    db.close()
    print(f"{name}: {n} pages, {size / 1e6:.0f} M characters, {time.perf_counter() - t:.0f} s,"
          f" index {os.path.getsize(db_path) / 1e6:.0f} MB", flush=True)


if __name__ == "__main__":
    os.makedirs(out, exist_ok=True)
    jobs = [Process(target=build, args=a) for a in
            (("plain", "unicode61 remove_diacritics 2"), ("porter", "porter unicode61 remove_diacritics 2"))]
    for j in jobs:
        j.start()
    for j in jobs:
        j.join()
    sys.exit(max(j.exitcode for j in jobs))
