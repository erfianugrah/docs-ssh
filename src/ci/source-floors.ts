/**
 * Per-source minimum file counts, shared by the pre-build docs gate
 * (src/ci/docs-gate.ts) and the post-deploy smoke test. Set to ~50% of the
 * typical count so transient page failures pass, while a wholesale upstream
 * break (AWS's 2026-04 llms.txt switch took it from 10k+ to 4 files;
 * cloudflare-blog's 2026-10-05 429 collapse left 397 of ~3600) trips.
 */
export const SOURCE_FLOORS: Readonly<Record<string, number>> = {
  supabase: 400,
  cloudflare: 4000,
  "cloudflare-blog": 3000,
  vercel: 1000,
  postgres: 700,
  // AWS is sharded per service (see sources.ts): the largest shard plus a
  // couple of mid-sized ones.
  "aws-lambda": 200,
  "aws-s3": 300,
  "aws-iam": 200,
  nextjs: 200,
  // docker/docs "Redesign Docker Docs with product-focused navigation"
  // (#26676, 2026-11-19) deleted content/get-started and most of
  // content/guides: content/**/*.md went 1121 -> 990 upstream, 992 on
  // 2026-11-21, under the old 1000 floor (build.yml runs 255, 258).
  docker: 500,
  kubernetes: 1000,
  mdn: 10000,
  terraform: 4000,
  react: 100,
  python: 300,
  typescript: 100,
  zsh: 10,
  sops: 1,
  openaq: 19,
  "openaq-api": 1,
  flyio: 400,
  bunnycdn: 300,
  "ietf-rfc": 5000,
  // Hardware security / MCU / fault injection (2026-11-01 batch).
  // ~50% of the measured full-fetch counts.
  "nuvoton-nusec": 8,
  "nuvoton-m480-bsp": 300,
  "nuvoton-tech-articles": 30,
  "openmouse-protocol": 30,
  "openmouse-docs": 4,
  "mouse-fw-re": 6,
  pyocd: 17,
  "probe-rs": 9,
  "fault-injection-library": 7,
  faultycat: 6,
  "hextree-faultier": 1,
  chipwhisperer: 60,
  // PCB design / fabrication (2026-11-04). ~50% of the
  // measured full-fetch counts.
  kicad: 4,
  "kicad-dev-docs": 27,
  "kicad-python": 2,
  freerouting: 14,
  jlcpcb: 120,
  libhmk: 2,
  "libhmk-src": 12,
  // Renamed from jellyseerr; no prior floor entry.
  seerr: 26,
  // -- batch w23-cad (2026-11-07; insert this batch's entries below) --
  // ~65% of the measured full-fetch counts (see final report).
  build123d: 45,
  trimesh: 85,
  jlc3dp: 60,
  "ocp-vscode": 2,
  "kicad-druid": 4,
  platformio: 155,
  ezdxf: 110,
  "scikit-rf": 70,    // 114 pages since discovery reads the section indexes (2026-11-21)
  pyvista: 600,
  "kicad-druid-src": 10,
  kikit: 20, // 30 pages on 2026-12-04
  kibot: 9, // 13
  "kicad-jlcpcb-tools": 5, // 8
  easyeda2kicad: 3, // 4
  klc: 80, // 111
  "raspberrypi-mcu": 240, // 338 sections from 5 PDFs on 2026-12-04
  "raspberrypi-documentation": 18, // 25
  "pico-sdk-src": 300, // 402
  "hpm-sdk": 440, // 549 on 2027-01-02, sample READMEs since 1.14.0
  // ~80% of the counts after docs-ssh#78 (2027-01-02).
  servarr: 100, // 127
  graphql: 150, // 187
  gluetun: 66, // 83
  varnish: 90, // 113
  "aws-elb": 15, // 19
  "hpm-hal-src": 100, // 142
  "ncs-radio": 35, // 47
  "nrfxlib-mpsl": 35, // 49
  "zephyr-hw-usb-ble": 90, // 130
  "rust-embedded-book": 35, // 45
  embedonomicon: 10, // 14
  "rust-nomicon": 50, // 64
  "rust-reference": 95, // 121
  "rustc-book": 130, // 169
  "cargo-book": 75, // 99
  "embassy-book": 18, // 25
  "rtic-book": 30, // 39
  "rmk-docs": 50, // 66
  openocd: 20, // 27
  "gdb-manual": 450, // 584
  "gnu-ld": 65, // 87
  "gnu-binutils": 20, // 28
  "llvm-tools-docs": 55, // 81
  "sigrok-wiki": 250, // 349 (wiki pages grow)
  "unicorn-docs": 5, // 7
  "unicorn-py-src": 15, // 21
  "capstone-docs": 3, // 4
  "qemu-system-docs": 40, // 52
  "renode-docs": 40, // 53
  "usb-20-spec": 150, // 205
  "riscv-isa-manual": 160, // 218
  "riscv-debug-spec": 8, // 11
  "riscv-psabi": 6, // 8
  "cmsis-docs": 30, // 43
  "nrfx-src": 190, // 260
  "linux-usb-hid": 65, // 87
  "tinyusb-docs": 25, // 33
  "hid-spec": 2,
  "libusb-api": 4, // 6
  "hidapi-src": 2,
  "usbipd-win-wiki": 7, // 10
  "usbpcap": 4,
  "wireshark-usb-wiki": 3,
  "openocd-nuvoton-src": 5, // 6
  // -- end batch w23-cad --

  // -- batch w24-batch1 (2026-11-07; insert this batch's entries below) --
  "claude-code": 140,
  frigate: 50,
  "jellyfin-api": 28,
  // vector: 214 pages under content/en/docs (component content is vector-reference)
  vector: 140,
  "vector-reference": 230,
  qmk: 120,
  "pid-codes": 600,
  ghidra: 120,
  "discord-api": 110,
  // -- end batch w24-batch1 --

  // -- batch w25-win32 (2026-11-07; insert this batch's entries below) --
  "win32-api": 1500,
  "win32-docs": 350,
  "windows-drivers": 470,
  "windows-ddi": 125,
  // -- end batch w25-win32 --

  // -- batch w26-batch2 (2026-11-07; insert this batch's entries below) --

  // immich: 87 Docusaurus MDX pages (not 253 - most tree entries were images/JSON)
  immich: 50,
  // darktable: 310 Hugo markdown pages → floor ~60%
  darktable: 185,
  // anthropic: 886 pages from llms-full → floor ~60%
  anthropic: 530,
  // openai: 577 pages from llms-full → floor ~60%
  openai: 350,
  // openai-api: 48 markdown files from openapi spec
  "openai-api": 30,
  // open-webui: 431 Mintlify pages (blank line before Source:)
  "open-webui": 280,
  // llama-cpp: 58 markdown files (docs/ + tools/server READMEs)
  "llama-cpp": 35,
  // atuin: 53 MkDocs markdown pages → floor ~60%
  atuin: 30,
  // huma: 43 Docusaurus markdown pages → floor ~60%
  huma: 25,
  // vikunja: Astro MDX docs, ~50 pages → floor ~60%
  vikunja: 30,
  // vikunja-api: Swagger 2.0 spec, 17 tag files
  "vikunja-api": 10,

  // -- end batch w26-batch2 --

  // -- batch w27-svd (2026-11-07; insert this batch's entries below) --
  // athom: Wix sitemap, ~138 product + category + blog-post pages.
  athom: 90,
  "nordic-nrf52840": 40,
  "nordic-nrf52820": 25,
  "stm32-svd": 900,  // 1021 pages from 12 SVDs (2026-11-22)
  "artery-at32f405": 30,
  // -- end batch w27-svd --

  // -- batch w28-pdf (2026-11-07; insert this batch's entries below) --

  // CH32FV2x_V3xRM_en.PDF: ~1,000-page RM split into per-section .md.
  "wch-ch32v30x": 130,
  // HUT 1.5 (~200 pages) + HID 1.11 (~100 pages). ~50 sections each.
  "usb-hid-usage-tables": 60,
  // DS (~84 pages) + AN0185 EN + ZH. ~30 sections across all three.
  "at32f405": 200,    // 307 md from 4 PDFs (2026-11-08)
  // Component datasheets (docs-ssh#63), local fetch 2026-12-01. A PDF that
  // fails is skipped, so the floor (~65%) is what catches a vendor outage.
  "sensor-datasheets": 125,       // 193 md from 19 PDFs
  "analog-ic-datasheets": 800,    // 1254 md from 48 PDFs
  "interface-ic-datasheets": 550, // 841 md from 52 PDFs
  "power-ic-datasheets": 450,     // 691 md from 62 PDFs
  "mcu-datasheets": 850,          // 1331 md from 25 PDFs

  // -- end batch w28-pdf --

  // -- batch w17-rst (2026-11-07; insert this batch's entries below) --
  suricata: 150,          // ~230 RST files (probe: 361 with _static etc.)
  mpv: 11,                 // 20 man-page RST files
  "faultier-python": 2,   // 3 docs/source/*.rst upstream (2026-11-07)
  greatfet: 10,            // 17 .rst files
  // -- end batch w17-rst --
  // cynthion batch (local fetch 2026-11-24 in brackets)
  cynthion: 15,            // (25)
  "cynthion-src": 100,     // (164: gateware, host, firmware, shared)
  "cynthion-moondancer-svd": 20, // (24: index + 23 peripherals)
  luna: 5,                 // (7)
  "luna-src": 80,          // (132)
  "luna-soc": 2,           // (2)
  "luna-soc-src": 35,      // (56)
  facedancer: 5,           // (7)
  "facedancer-src": 30,    // (50)
  packetry: 4,             // (6)
  "packetry-src": 25,      // (40)
  "apollo-src": 60,        // (100)
  "saturn-v-src": 10,      // (15)
  "python-usb-protocol-src": 18, // (30)
  "pyfwup-src": 6,         // (10)
  "cynthion-test-src": 11, // (18)
  "cynthion-uac-src": 7,   // (12)
  amaranth: 18,            // (30)
  "gsg-cynthion-blog": 20, // (31 posts in the tag feed)

  // -- batch rhel9-wayback (2026-11-08) --
  "rhel9-basic-system-settings": 10, // 18 Wayback pages (archive.org flakes; 60%)
  "rhel9-containers": 22, // 38 Wayback pages (archive.org flakes; 60%)
  "rhel9-dnf": 9, // 16 Wayback pages (archive.org flakes; 60%)
  "rhel9-networking": 34, // 57 Wayback pages (archive.org flakes; 60%)
  "rhel9-network-infrastructure-services": 4, // 7 Wayback pages (archive.org flakes; 60%)
  "rhel9-security-hardening": 12, // 20 Wayback pages (archive.org flakes; 60%)
  "rhel9-selinux": 9, // 15 Wayback pages (archive.org flakes; 60%)
  "rhel9-firewalls": 4, // 7 Wayback pages (archive.org flakes; 60%)
  "azure-aks": 520, // 653 learn.microsoft.com pages on 2026-12-04 (80%)
  "freshtomato": 125, // 156 live pages on 2026-12-10 (80%)
  "rhel9-storage": 20, // 34 Wayback pages (archive.org flakes; 60%)
  "rhel9-lvm": 14, // 24 Wayback pages (archive.org flakes; 60%)
  "rhel9-file-systems": 21, // 36 Wayback pages (archive.org flakes; 60%)
  "rhel9-performance": 28, // 47 Wayback pages (archive.org flakes; 60%)
  "rhel9-kernel": 17, // 29 Wayback pages (archive.org flakes; 60%)
  "rhel9-systemd": 3, // 6 Wayback pages (archive.org flakes; 60%)
  // -- end batch rhel9-wayback --

};

/** API-spec sources whose converted tree must contain api/overview.md. */
export const API_OVERVIEW_SOURCES: readonly string[] = [
  "cloudflare-api",
  "docker-api",
  "kubernetes-api",
  "supabase-api",
  "supabase-auth-api",
  "flyio-api",
  "gitea-api",
  "authentik-api",
  "keycloak-api",
  "openaq-api",
  "jellyfin-api",
  "openai-api",
  "vikunja-api",
];

/**
 * llms-full sources whose dump names no page URLs, so every page cites the
 * source URL (checked 2027-01-02). For any other one the daily source check
 * warns when fewer than half the pages have a URL of their own: cloudflare
 * lost all of its URLs in 2026-11 and nothing noticed for six weeks.
 * paradedb has them, but before the text on blog pages and after it on the
 * others, which the splitter does not read.
 */
export const NO_PAGE_URLS: readonly string[] = [
  "neon",
  "openai",
  "paradedb",
  "porkbun",
  "react-native",
  "svelte",
  "timescaledb",
];

/**
 * Sources allowed to be absent from the image while an upstream blocks the
 * fetch. The nightly fetch keeps trying them, so they return on their own
 * once unblocked; remove the entry then. Each entry needs a reason + date.
 */
export const TOLERATED_MISSING: Readonly<Record<string, string>> = {
  // openwrt.org serves an Anubis challenge to the fetcher (upstream-access.ts);
  // the build keeps the pre-block copy. Owner chose tolerate + revisit on
  // 2026-12-10: decide captures or removal on 2026-12-31 if still blocked.
  openwrt: "openwrt.org Anubis challenge since 2026-12-07 (docs-ssh#67)",
  // wiki.nftables.org put Anubis in front of the wiki and its API (upstream-access.ts).
  nftables: "wiki.nftables.org Anubis challenge since 2026-12-11 (docs-ssh#72)",
  // azure-aks was here 2026-11-25..12-04 (GitHub repo 404); it now walks
  // learn.microsoft.com's toc.json (docs-ssh#61).
  // akamai was here until 2026-10-19; its Bot Manager 403s came and
  // went and its 9.7k pages never fit a deadline, so the source was removed.
  // archwiki was here 2026-11-05 (wiki IP block) until it moved to the
  // arch-wiki-docs package the same day.
  // rhel9-* sources were here until 2026-11-08 (docs.redhat.com Akamai 403
  // since 2026-11-07); moved to Wayback Machine raw captures.
};
