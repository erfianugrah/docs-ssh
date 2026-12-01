# Component datasheet sources (docs-ssh#63, 2026-12-01)

Five `pdf` sources mirror the free vendor datasheets and app notes that the
owner's hardware repos cite, one source per part family:
`sensor-datasheets`, `analog-ic-datasheets`, `interface-ic-datasheets`,
`power-ic-datasheets`, `mcu-datasheets`. Every document is a row in
`src/application/vendor-docs.ts` (vendor URL, revision, pinned capture when
the host blocks us); this note records how the list was built and what was
left out. Per-worker dumps stayed local: they name private repos.

## How the list was built

1. Every PDF URL cited in the hardware repos' docs: 807 unique URLs.
2. Dropped up front: product manuals, test-equipment datasheets, mechanical
   and material specs, papers, standards, and the vendors other cards own
   (ST docs-ssh#53/#54, Nordic #41, Nuvoton #50, Raspberry Pi and HPMicro SDK
   #51) or existing sources cover (at32f405, wch-ch32v30x). 239 semiconductor
   candidates were left, plus the parts the 2026-12-01 MCU and sensing
   surveys shortlisted.
3. One worker per family checked each document: the vendor's own URL in
   place of an aggregator copy where one exists, one row per document
   (current revision), a download with the fetcher UA, `%PDF-` magic,
   `pdfinfo` pages, a text layer, and doc number and revision read from the
   PDF.

Result: 207 rows (17 + 45 + 50 + 62 + 25 new, plus 7 existing rows that
gained a `source`).

## Left out

| Document | Why |
|---|---|
| PixArt PMW3360, PAW3395 | PixArt publishes no datasheet; copies are distributor/NDA documents |
| TDK TAS2141-AAAB specification | every page stamped CONFIDENTIAL, although served from TDK's download tree |
| Beken BK3633, BK7258 | docs.bekencorp.com answers 468 (WAF) to every client, no capture; a reseller copy is marked "Proprietary and Confidential" |
| NXP i.MX RT1010/RT1020 reference manuals, MCX N reference manual | login wall (login.nxp.com) / 404 |
| Sensitec TF921, TF922 | text layer nearly empty (about 48 words over 8 pages) |
| ALLPOWER AP2317QD, Worldsemi WS2812B V6 | image-only scans, no text |
| Microchip SOT-89 package drawing | text layer is garbled |
| ADI package drawings LX48, R-8 | outline drawings, no searchable content |
| HPMicro HPM5300 user manual | 11 MB from a host serving 10-35 KB/s: cannot finish inside the 120 s download timeout |
| AMS1117 (advanced-monolithic.com) | http only, the TLS handshake fails |

## Host findings (fetcher UA, from the build runner's network)

Recorded in `src/application/upstream-access.ts`: www.analog.com (HTTP/2
stream reset, the www.st.com signature), assets.nexperia.com, www.silabs.com,
product.tdk.com, product.torexsemi.com, www.we-online.com (403 to any UA),
www.monolithicpower.com (challenge page; the `.cn` host serves the same
paths), docs.bekencorp.com (468). Rows on blocked hosts fetch pinned Wayback
captures. www.st.com, recorded blocked since 2026-11-11, answered 200 the
same day and is marked lifted.

Other notes:
- LCSC: `datasheet.lcsc.com/lcsc/...`, `wmsc.lcsc.com/...` and
  `www.lcsc.com/datasheet/...` return HTML viewers or redirects; the PDF is
  `datasheet.lcsc.com/datasheet/pdf/<hash>.pdf`. LCSC copies are used only
  where the vendor publishes no PDF (Hallwee, Fortune, GoChip over https).
- Microchip: some `DeviceDoc/` paths 403 while the `aemDocuments/` path of
  the same document works; `AppNotes/00001970A.pdf` serves an unrelated
  LAN8700 datasheet.
- MagnTek serves each MT910x variant as `MT9102.pdf` under a different
  directory: the ingestor now names a clashing PDF's page directory after
  its parent segment too (`pdfDirName`).
- Slow hosts (semiment.com, hpmicro.com, monolithicpower.cn): a PDF that
  fails is skipped, and the source fails only when failures are not
  outnumbered by good PDFs.
- ti.com lit paths serve the fetcher UA; `ti.com/lit/ds/symlink/ref5025.pdf`
  is 404 (the REF50xx row keeps its pinned capture).

## Citation errors found in the repos

- TI SBVU023 is a TPS3847 supervisor EVM guide, cited as the TPS7A4700EVM
  guide.
- MPS AN139 is "MP5416 Optimizing Output Voltage Selection", cited as a buck
  layout note.
- A cited Wurth ANP047 URL and a Honeywell SS49E URL (with a literal `...`)
  do not exist; the rows use the working URLs.
