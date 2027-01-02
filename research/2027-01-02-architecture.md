# Architecture review: how the docs are fetched, built and served

Date: 2027-01-02 (docs-ssh#75). Status: decided on 2 January 2027, the owner
chose option A. Scripts: `research/raw/2027-01-02-architecture/`. The steps are
cards: 1 docs-ssh#87, 2 docs-ssh#81, 3 docs-ssh#82, 4 docs-ssh#83, 5 docs-ssh#84,
6 docs-ssh#85, 7 docs-ssh#86.

The docs server mirrors 502 documentation sources (196,902 pages, 2.5 GB of
text) and lets agents search and read them over SSH (Secure Shell, a remote
command line) and over MCP (Model Context Protocol, the way chat clients call
tools). One nightly job fetches everything, builds one container image with all
pages inside, and replaces the running server with it.

## Recommendation

Option A, repair in place, step 1 first. It reaches the first goal with two
small changes, takes a light night from 79 to about 45 minutes, and every step can
be taken back alone. Option B (docs on a volume instead of in the image) saves
about 5 minutes more and most of the nightly traffic, but adds a second thing
that holds state. Five of A's seven steps are needed for B as well, so starting
with A closes no door.

## Where we stand on the four goals

The owner named four goals without ranking them.

### 1. One fault stops one source

76 builds ran in the 60 days to 2 January: 48 worked, 25 failed, 3 were
cancelled. The live copy was older than a day for about 15 of those days.
Not counted: the scheduled build of 2 January (run 27674), which went live by
itself although 25 sources failed. Those 25 kept their previous copy.

| Cause | Builds | State today |
|---|---|---|
| Free disk below our own limit (10) or disk full (1) | 11 | limit lowered from 60 to 50 GB on 1 January; the last three builds used 33 to 40 GB |
| Quality gate: one or two sources missing or too small | 10 | 5 would pass since the guard of 1 January, 5 would still stop everything |
| Build host: name lookup, package signature, container engine | 3 | open |
| Replaced deploy key | 1 | new key since 1 January |

Each of the 10 gate failures came from one or two sources out of more than 430.
The gate already judges source by source; only its verdict is global. The five
that would still stop a build are new sources whose first fetch fails (2) and
minimum counts set above what the cache holds (3).

Two smaller traps. The fetch ends with an error when the only sources due that
night fail, even if all others are cached (last line of `src/index.ts`); then
nothing is saved or published. And the published copy does not say how old each
source is, so one that has failed for weeks looks like any other.

### 2. Shorter, lighter builds

A light night (run 27268, 1 January: 37 sources updated, 666 pages new) took
79 minutes. A full refetch (run 27674, 2 January: 476 sources updated, 3,714
pages new) took 119, after 11 minutes of waiting for the build host:

| Part | Light night, minutes | Full refetch, minutes | Needed for 37 sources? |
|---|---|---|---|
| Copy the cache out of its volume and back | 21.7 | 18.3 | no |
| Fetch | 18.2 | 65.7 | yes; three slow groups take half of it |
| Link table over all pages | 13.3 | 1.2 | partly |
| Image build and push | 11.6 | 9.2 | partly; the tree is copied four times on the way |
| Embeddings, then neighbours over all pages | 10.5 | 18.5 | partly |
| The rest | 3.5 | 5.7 | yes |

- The cache is copied because the job may not mount the volume itself. The
  embedding step already gets round that: it runs in its own container with the
  volume attached and works in place (`embed/ci-run.sh`).
- The link table reads one page at a time and waits for each. Finding the links
  takes 11 seconds over all pages; the full pass took 139 to 197 s on a
  development machine, and 70 to 100 s when it read 64 pages at once, with a
  byte-identical table. On the build host it depends on the night: 799 s on the
  light night, 74 to 164 s on the last three full refetches (22 December to
  2 January), where the same job had just written nearly every page. So the time
  most likely goes into reading pages from disk one after the other. One light
  night is all we have a log of, so this is not proven.
- Any commit under `src/application` makes the next build fetch all 502 sources
  again, also when it adds one line to the source list. That takes about two
  hours and runs into the rate limits of archive.org and, on 1 January,
  learn.microsoft.com (27 failed sources that day; 25 on 2 January, 17 of them
  archive.org). Every source already records a hash of its own settings; the
  planner does not compare it.

What a deploy moves (`image_diff.py`, consecutive published versions):

| | 15 to 16 December | 16 to 17 December |
|---|---|---|
| Sources touched | 150 of 502 | 102 of 502 |
| Pages new or changed | 6,815 | 3,205 |
| Changed text | 232 MB, 9% | 135 MB, 5% |
| All text of the touched sources | 69% | 33% |
| Image data that is new | 641 of 650 MB | 644 of 652 MB |

The image is cut into 32 content layers so that unchanged ones can be skipped.
That works, but nearly every layer gets a changed page every night. More layers
would not help much either: whole sources are still 33 to 69% of the text. Only
sending changed pages brings a deploy near the real 5 to 9%.

### 3. Better search

The log of 32 days has 1,145 searches. 89% name a source, 62% are lists of
keywords, 23% exact identifiers, 6% sentences. 22% are followed within two
minutes by a reworded search. Speed is no problem: 0.7 to 0.8 s for a new query,
0.01 to 0.09 s for a repeated one.

Search looks at path, title and summary, never at the page text. It counts how
many of the words occur and breaks ties alphabetically.

Scores on the 44 labelled queries of `2026-10-30-search-eval.md` (right page in
first place, in the first 5, in the first 15; MRR is the mean of 1/rank):

| Ranking | First | First 5 | First 15 | MRR |
|---|---|---|---|---|
| Today, live | 13 | 26 | 32 | 0.414 |
| Full-text index alone (SQLite FTS5, page text included) | 19 | 27 | 30 | 0.507 |
| Today's order combined with the full-text index | 21 | 27 | 34 | 0.545 |
| The same without the page text | 16 | 26 | 30 | 0.459 |

And on the 40 of them that name a source, where embeddings were tested with the
model the nightly job already uses:

| Ranking | First | First 5 | First 15 | MRR |
|---|---|---|---|---|
| Today, live | 12 | 24 | 30 | 0.426 |
| Today's order combined with the full-text index | 20 | 25 | 31 | 0.566 |
| Embeddings alone | 16 | 26 | 29 | 0.509 |
| All three combined | 19 | 26 | 32 | 0.556 |

- The combination with full text put 8 more queries in first place and took none
  out of it. Over all ranks 14 of 40 got better and 5 worse (sign test p = 0.06),
  so it is a likely gain, not a proven one.
- Embeddings at query time added nothing on top of that. They would need a model
  on the server, so docs-ssh#19 can wait.
- The index builds in 60 s and takes 820 MB, 514 MB compressed. A version
  without word positions is 260 MB but ranked far worse (2 of 44 first).
- The ranking runs in the client, in four hand-kept copies (MCP service, two
  tool templates, the owner's client library). A better ranking reaches nobody
  until search itself runs on the server.

### 4. Less upkeep

- 59 of 186 commits since October (32%) repair a source or the build.
- The daily source check was red on 49 of 60 mornings, so red says nothing.
  45 sources caused it; 34 of them were not read once in December, and they
  account for 121 of 149 warnings.
- The opposite also happens: from mid-November the largest vendor file carried
  no page addresses any more. 6,468 pages cited the vendor's front page for six
  weeks and 1,125 unchanged pages were renamed in one night, with every check
  green (fixed on 2 January, docs-ssh#79).
- Adding a source touches the source list, the tag list, often the minimum
  counts, and hand-written totals in two documents. 495 of the 502 entries are
  plain data.

## What is used

In 31.7 days, 124 of 502 sources were read or named in a search. One source
takes half of all use, ten take 80%, forty take 94%. 769 different pages were
opened. The other 378 sources hold 56% of the pages.

That does not make them dead: eight of them were read in the October sample. Use
follows the project of the week, and a month is too short to drop anything.

## What must stay, whatever is chosen

- SSH on its current address and port, without a password, with the same host
  key (clients pin it).
- Any read-only shell command over the real files: `rg`, `find`, `cat`, `awk`.
  Clients also read the four merged lists directly: `/docs/_index.tsv`,
  `_links.tsv`, `_origins.tsv`, `_related.tsv`.
- `POST /mcp` with its eight tools, `/healthz`, `/_sources.json`.
- Page paths, and the `[source]` and `[url]` lines above a page.
- The 60 second limit per command and the 51,200 character cap on answers.
- `docker run` of the published image gives a working server (README).

## Options

Times are estimates from run 27268, a light night.

### A. Repair in place

One image and one nightly job, as now. Seven steps; each ships alone, is proven
by the next nightly build, and can be reverted alone.

| Step | Change | Goal | Effect |
|---|---|---|---|
| 1 | The gate drops or keeps the last good copy of a bad source and publishes the rest; it stops the build only above 10 bad sources. Each source's last good fetch is published in `_sources.json` | 1 | the 10 gate failures of the last 60 days would all have published |
| 2 | Fetch, link table and index run in a container on the cache volume, as the embedding step does. A source is written beside the old copy and swapped in | 2, 1 | about 22 minutes and most of the 33 to 40 GB of extra disk |
| 3 | A changed entry refetches that source only; changed fetch code refetches the sources that use it | 1, 2 | no more full refetch for one new line |
| 4 | The link table reads pages in parallel | 2 | about half of 13 minutes on a light night, next to nothing on a full refetch; to be measured on the build host |
| 5 | The image build copies the tree once, and the program layers are built the same every time | 2 | about 5 minutes, 60 to 85 MB per deploy |
| 6 | One `search` command on the server for SSH and MCP, with the combined ranking; clients call it. The full-text index is built on a volume when the server starts; until it is ready, search works as today | 3, 4 | 21 instead of 13 first places; one copy of the logic instead of four |
| 7 | One entry per source (name, tags, minimum count together), totals generated; the daily check reports only what changed since yesterday | 4 | one place to edit, a red morning means something |

After steps 2, 4 and 5 a light night takes about 45 minutes instead of 79.

Costs and risks:
- Step 2 loses a safety: today a failed fetch leaves the old cache untouched.
  The swap per source replaces it and needs its own test.
- Step 1 can hide trouble. The published age per source and an alert for a
  source older than 14 days are part of the step, not an extra.
- Step 6 changes the clients; the old way keeps working because the files stay.
- A deploy still moves about 600 MB for 5 to 9% of changed text, and still
  restarts the server (at most 8 seconds without service).

### B. Docs as data

The image holds only the program. The docs live on a volume beside the server;
the nightly job sends changed pages to it, builds a complete new tree from hard
links to the unchanged ones, and switches the whole tree at once. The previous
trees stay for going back.

It needs steps 1, 3, 4, 6 and 7 of option A as they are. Steps 2 and 5 are
replaced by the publisher, the switch and a cleanup of old trees.

What it gains over A:
- About 5 minutes per night, since no image is built for new docs.
- A deploy moves the changed pages, in the order of 60 MB compressed instead of
  600, and the full-text index is updated page by page instead of rebuilt.
- New docs without a restart.

What it costs:
- A second thing with state. Today one tag names the program, the docs and the
  index together, and going back is one tag. With B the program and the docs have
  separate versions that must fit each other.
- The switch is awkward for plain shell commands. `find /docs` and `rg` skip a
  symbolic link inside the tree without a word (measured), and a mounted folder
  does not follow a rename. It needs `/docs` itself to be the link plus a small
  wrapper for `find`, or a restart as today.
- Three caches assume the docs never change while the server runs.
- A fresh server starts empty and has to be filled first; the `docker run` of the
  README would need a separate image with docs inside.

Migration: A's shared steps; then the publisher writes to a volume that nobody
reads and is compared with the image for a week; then the server reads the
volume, with the docs in the image as the way back; then they leave the image.

### C. Serve less

Change nothing in the build, but refresh the sources nobody has read in 90 days
once a week instead of daily, and leave them out of the daily check.

It removes most false alarms (121 of 149 warnings came from unread sources) and
a part of the 18 fetch minutes. It does not touch the 60 minutes after the
fetch, one bad source still stops everything, and search stays as it is. It is
worth doing as an addition to A or B, as part of step 7, not in place of them.

### Considered and dropped

- One bundle per source, as documentation browsers do: on an ordinary day a
  third to two thirds of the text would still move, and shell access needs the
  files unpacked anyway.
- Object storage or a database as the home of the pages: shell commands need
  real files, and every search would have to fetch 197,000 objects.
- A search server: Typesense and Zoekt ask for more memory than the whole text
  (2.5 GB, by their own documentation), and the server is capped at 768 MB.
- One image layer per source: the limit is 128 layers.
- A build host set up by hand: tried and given up in August 2026.

## When to take B after all

When, with A in place, one of these still hurts: the nightly 600 MB, the restart,
or an update that has to go live during the day. None of them was behind any of
the 25 failed builds.

## What speaks against this review

- One user's agents over one month, and 44 queries labelled by one person. The
  search gain rests on 8 queries.
- The time table is one light night and one full refetch. The next ordinary
  night gives a second light one.
- Parallel reading of the link table was timed on a development machine only. On
  the build host its gain on a light night is an estimate.
- The guard of 1 January (a fetch below its minimum count keeps the old copy) was
  not needed on 2 January; older checks caught all 25 failures. It has unit tests
  but has not yet saved a real build.
- The estimate for B's deploy size assumes text compresses to about a quarter.
