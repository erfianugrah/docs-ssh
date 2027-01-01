#!/usr/bin/env python3
"""What changes between published versions of the docs image, read from the registry.

usage: image_diff.py TAG TAG [TAG...]      e.g. image_diff.py 20261215 20261216 20261217

For each neighbouring pair of tags: how much of the image is new (layers), and how many
pages, sources and bytes of text really changed. Layers are streamed, nothing is stored.
About 30 s per tag. Standard library only.
"""
import hashlib
import json
import sys
import tarfile
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

REPO = "erfianugrah/docs-ssh"
TYPES = "application/vnd.oci.image.index.v1+json,application/vnd.oci.image.manifest.v1+json"


def get(path, **headers):
    request = urllib.request.Request(f"https://ghcr.io/{path}", headers=headers)
    return urllib.request.urlopen(request, timeout=120)


AUTH = {"Authorization": "Bearer " + json.load(get(f"token?scope=repository:{REPO}:pull&service=ghcr.io"))["token"]}


def layers(tag):
    manifest = json.load(get(f"v2/{REPO}/manifests/{tag}", Accept=TYPES, **AUTH))
    if "manifests" in manifest:
        digest = next(m["digest"] for m in manifest["manifests"] if m["platform"]["architecture"] == "amd64")
        manifest = json.load(get(f"v2/{REPO}/manifests/{digest}", Accept=TYPES, **AUTH))
    return [(layer["digest"], layer["size"]) for layer in manifest["layers"]]


def pages(digest):
    """{path: (sha1, bytes)} for the pages (docs/<source>/...) in one layer."""
    out = {}
    with get(f"v2/{REPO}/blobs/{digest}", **AUTH) as blob, tarfile.open(fileobj=blob, mode="r|gz") as tar:
        for member in tar:
            if member.isfile() and member.name.startswith("docs/") and member.name.count("/") > 1:
                text = tar.extractfile(member).read()
                out[member.name] = (hashlib.sha1(text).hexdigest(), member.size)
    return out


tags = sys.argv[1:]
if len(tags) < 2:
    sys.exit(__doc__)
images = {tag: layers(tag) for tag in tags}
digests = {digest for image in images.values() for digest, _ in image}
with ThreadPoolExecutor(6) as pool:
    content = dict(zip(digests, pool.map(pages, digests)))
trees = {tag: {p: v for digest, _ in image for p, v in content[digest].items()} for tag, image in images.items()}

for a, b in zip(tags, tags[1:]):
    had = {digest for digest, _ in images[a]}
    fresh = sum(size for digest, size in images[b] if digest not in had)
    total = sum(size for _, size in images[b])
    old, new = trees[a], trees[b]
    written = [p for p, v in new.items() if old.get(p, ("",))[0] != v[0]]
    gone = old.keys() - new.keys()
    by_source = Counter(p.split("/")[1] for p in [*written, *gone])
    moved = {v[0] for p, v in old.items() if p in gone}
    text = sum(new[p][1] for p in written)
    touched = sum(v[1] for p, v in new.items() if p.split("/")[1] in by_source)
    everything = sum(v[1] for v in new.values())
    print(f"{a} -> {b}")
    print(f"  image: {fresh / 1e6:.0f} of {total / 1e6:.0f} MB compressed is new")
    print(f"  pages: {len(written)} new or changed, {len(gone)} gone, of {len(new)}; in {len(by_source)} of "
          f"{len({p.split('/')[1] for p in new})} sources")
    print(f"  text: {text / 1e6:.0f} of {everything / 1e6:.0f} MB changed ({100 * text / everything:.0f}%); "
          f"whole sources touched: {touched / 1e6:.0f} MB ({100 * touched / everything:.0f}%)")
    print(f"  renamed with unchanged text: {sum(p not in old and new[p][0] in moved for p in written)}")
    print("  most:", ", ".join(f"{s} {n}" for s, n in by_source.most_common(8)))
