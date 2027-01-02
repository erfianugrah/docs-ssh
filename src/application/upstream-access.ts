/**
 * Upstream access registry: every host that has refused, filtered or
 * challenged the fetcher, with the evidence, the date, and the workaround in
 * use. One entry per host, so the next person adding a source from that host
 * reads the verdict instead of re-probing it (st.com was rediscovered as
 * blocked three times between 2026-11-11 and 2026-11-22).
 *
 * Probe from the build runner, not the dev box: jobs run on the router in
 * ghcr.io/catthehacker/ubuntu:act-22.04 on network forgejo_forgejo, behind
 * the same WAN IP as the nightly fetch. Use the fetcher's real UA
 * (src/ingestors/http-client.ts): downloads.mysql.com 403s it but 200d a
 * made-up bot UA on 2026-11-22.
 *
 * Enforced by tests/unit/application/upstream-access.test.ts: no source
 * fetches live from a `blocked`/`challenge` host (pinned Wayback captures or a
 * mirror instead, or a fallbackDiscoveryUrl off that host), `ua-filtered`
 * hosts get a userAgent, `header-filtered` hosts skip markdown negotiation.
 * The nightly check-sources run re-requests every entry with a `probe` URL
 * and warns when one answers 2xx: the block lifted, so update the entry.
 */

import type { DocSource } from "../domain/DocSource.js";

export type AccessStatus =
  /** Every request from our egress fails (IP/ASN block): 403, reset or stall, any UA. */
  | "blocked"
  /** Non-browser User-Agents refused; userAgent: BROWSER_UA passes. */
  | "ua-filtered"
  /** One request header refused (openvpn.net and `Accept: text/markdown`). */
  | "header-filtered"
  /** JS challenge page (AWS WAF 202) instead of content, any UA. */
  | "challenge"
  /** Documents behind a vendor account login. */
  | "login"
  /** Broken IPv6 route that hangs undici (curl -4 works). */
  | "ipv6-broken"
  /** A recorded block that no longer reproduces; kept so nobody re-researches it. */
  | "lifted";

export interface UpstreamAccess {
  readonly status: AccessStatus;
  /** First recorded (the commit that documented it), YYYY-MM-DD, or YYYY-MM when only the month is known. */
  readonly since: string;
  /** Last verified from the build runner, YYYY-MM-DD. */
  readonly checked: string;
  /** What the request saw. */
  readonly evidence: string;
  /** What sources do instead (or "none: <why>"). */
  readonly fallback: string;
  /** URL the nightly probe requests the way the block refused it; omit for no re-probe. */
  readonly probe?: string;
  /**
   * Text in the body of a challenge page served with HTTP 200 (Anubis), so
   * the probe does not read that 200 as the block lifting.
   */
  readonly challengeMarker?: string;
}

export const UPSTREAM_ACCESS: Readonly<Record<string, UpstreamAccess>> = {
  "www.st.com": {
    status: "lifted",
    since: "2026-11-11",
    checked: "2026-12-01",
    evidence:
      "Akamai (e40218.a.akamaiedge.net): TLS completes, then HTTP/2 stream reset INTERNAL_ERROR or a silent stall over HTTP/1.1; any UA, browser headers too; dev box and servarr the same. Still stalling in the 2026-11-29/30 probes; the datasheet probe answered 200 from the runner on 2026-12-01 (run 311 rerun) and 200 with the full PDF from annex",
    fallback:
      "keep the pinned Wayback captures of the resource/en/... PDFs (vendor-docs.ts fetch column, provenance only: ST's terms forbid redistribution); SVDs from modm-io/cmsis-svd-stm32 (stm32-svd)",
  },
  "www.st.com.cn": {
    status: "blocked",
    since: "2026-11-22",
    checked: "2026-11-22",
    evidence: "same Akamai block as www.st.com: no response for the fetcher UA (serves the same resource/en/... paths)",
    fallback: "none needed: ST documents use www.st.com captures",
    probe: "https://www.st.com.cn/resource/en/datasheet/usblc6-2.pdf",
  },
  "docs.redhat.com": {
    status: "blocked",
    since: "2026-11-07",
    checked: "2026-11-22",
    evidence: "Akamai 403 for any UA, PDFs too; access.redhat.com redirects here",
    fallback: "rhel9-* sources list pinned Wayback captures (pageConcurrency 1, minRefetchSeconds 30d)",
    probe: "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9",
  },
  "downloads.mysql.com": {
    status: "blocked",
    since: "2026-08",
    checked: "2026-11-22",
    evidence: "Oracle CDN 403 for the fetcher UA and a browser UA (a made-up bot UA got 200 once on 2026-11-22: not UA-keyed in any stable way)",
    fallback: "mysql: fallbackDiscoveryUrl = pinned Wayback capture of mysql-8.4.info.zip",
    probe: "https://downloads.mysql.com/docs/mysql-8.4.info.zip",
  },
  "docs.nordicsemi.com": {
    status: "lifted",
    since: "2026-11-07",
    checked: "2026-12-18",
    evidence:
      "403 for the fetcher UA and a browser UA (JS doc portal behind a WAF) until at least 2026-11-22; on 2026-12-18 the probe answered 200 (301 to /r/bundle/...) for the fetcher UA, but the page is the Fluid Topics JS shell (3.8 KB, title 'Technical Documentation', no document text), so a plain fetch still gets no content",
    fallback: "nordic-nrf52820/nordic-nrf52840 come from the nrfx SVDs on GitHub; PS PDFs need captures",
  },
  "leginfo.legislature.ca.gov": {
    status: "blocked",
    since: "2026-10-08",
    checked: "2026-11-22",
    evidence: "403 for every UA",
    fallback: "privacy-laws-us pins a Wayback capture of the CCPA page",
    probe: "https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?division=3.&part=4.&lawCode=CIV&title=1.81.5",
  },
  "www.legisquebec.gouv.qc.ca": {
    status: "blocked",
    since: "2026-10-06",
    checked: "2026-11-22",
    evidence: "403 for the fetcher UA, 502 for a browser UA (it 403d only the bot UA before 2026-10)",
    fallback: "privacy-laws-ca pins a Wayback capture of Law 25",
    probe: "https://www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1",
  },
  "www.legifrance.gouv.fr": {
    status: "blocked",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "403 for every UA",
    fallback: "privacy-laws-eu pins a 2021 Wayback capture of Loi 78-17",
    probe: "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000886460/",
  },
  "codes.ohio.gov": {
    status: "blocked",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "connection stalls (no response in 20 s), any UA",
    fallback: "privacy-laws-us pins Wayback captures of ORC ch. 1354",
    probe: "https://codes.ohio.gov/ohio-revised-code/chapter-1354",
  },
  "www.oregonlegislature.gov": {
    status: "blocked",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "connection stalls (no response in 20 s), any UA",
    fallback: "privacy-laws-us takes OCPA from oregon.public.law (unofficial, current)",
    probe: "https://www.oregonlegislature.gov/bills_laws/ors/ors646a.html",
  },
  "eur-lex.europa.eu": {
    status: "challenge",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "AWS WAF JS challenge: HTTP 202 with a challenge page, any UA",
    fallback: "pinned Wayback captures",
    probe: "https://eur-lex.europa.eu/eli/reg/2016/679/oj",
  },
  "www.legislation.gov.uk": {
    status: "challenge",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "AWS WAF JS challenge: HTTP 202 with a challenge page, any UA",
    fallback: "pinned Wayback captures",
    probe: "https://www.legislation.gov.uk/ukpga/2018/12/contents",
  },
  "www.crowdsupply.com": {
    status: "challenge",
    since: "2026-11-24",
    checked: "2026-11-24",
    evidence: "Cloudflare managed challenge: HTTP 403 'Just a moment...' page for the fetcher UA and BROWSER_UA, campaign pages and the /updates feed alike",
    fallback: "none needed: GSG reposts its Cynthion campaign updates on the greatscottgadgets.com tag feed (gsg-cynthion-blog)",
    probe: "https://www.crowdsupply.com/great-scott-gadgets/cynthion/updates",
  },
  "www.planalto.gov.br": {
    status: "ua-filtered",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence:
      "fetcher UA: connection reset/stall; browser UA: 200 with the law text (310 KB, 2026-11-22). Between 2026-11-11 and then the law page 302d to an F5 captcha wall for any client (privacy-laws-brazil comment)",
    fallback: "privacy-laws-brazil pins a 2026-10-27 Wayback capture (later captures are the 'Acesso Negado' page) and keeps userAgent: BROWSER_UA",
    probe: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
  },
  "sso.agc.gov.sg": {
    status: "ua-filtered",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "fetcher UA: 403; browser UA: 200",
    fallback: "userAgent: BROWSER_UA",
    probe: "https://sso.agc.gov.sg/Act/PDPA2012",
  },
  "www.riksdagen.se": {
    status: "ipv6-broken",
    since: "2026-08-20",
    checked: "2026-11-22",
    evidence: "IPv6 connect times out (curl -6 too), IPv4 answers; undici hangs on the AAAA route",
    fallback:
      "privacy-laws-europe fetches data.riksdagen.se/dokument/sfs-2018-218.html; the entrypoints raise the address-family attempt timeout to 3000 ms",
  },
  "rkrattsbaser.gov.se": {
    status: "blocked",
    since: "2026-12-12",
    checked: "2027-01-02",
    evidence:
      "fetch failed in check-sources run 374 and again by 2027-01-01; build 375 shipped 3 files of 8; a probe on 2027-01-02 timed out, also with a longer address attempt; 200 from the dev box on 2026-12-12. data.riksdagen.se answered 200 (29633 chars) with autoSelectFamilyAttemptTimeout 3000 ms, and failed with the default after the IPv6 attempt raced. Cause not established",
    fallback: "privacy-laws-europe uses data.riksdagen.se/dokument/sfs-2018-218.html (same consolidated statute, through SFS 2026:1589)",
  },
  "www.nxp.com": {
    status: "login",
    since: "2026-11-11",
    checked: "2026-12-01",
    evidence:
      "i.MX RT reference manuals, HDUGs, EVK schematics and most app notes need an NXP account (checked by hand 2026-11-11; RT1010/RT1020 RMs redirect to login.nxp.com 2026-12-01). Datasheets and errata download without login with the full fetcher UA (2026-12-01); MCXNx4xDS.pdf is 404 live",
    fallback: "datasheets/errata live (mcu-datasheets), MCX N datasheet via a pinned capture; SVDs from imxrt-ral; reference manuals not mirrored",
  },
  // -- Hosts met adding the component datasheet sources (docs-ssh#63).
  // Probed 2026-12-01 from the router with the fetcher UA; the browser UA
  // saw the same. Rows on them carry pinned Wayback captures in `fetch`.
  "www.analog.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "curl: (92) HTTP/2 stream 1 reset by server (error 0x2 INTERNAL_ERROR) for any UA; --http1.1 stalls with 0 bytes (same signature as www.st.com)",
    fallback: "pinned Wayback captures (vendor-docs.ts: AD7490, AD7606, AD7949, LTC2358-16, MT-101, LTC3245, LTC3256, MAX17048, MAX77757, MAX32690)",
    probe: "https://www.analog.com/media/en/technical-documentation/data-sheets/MAX17048-MAX17049.pdf",
  },
  "assets.nexperia.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "403 text/html Akamai 'Access Denied' page for any UA",
    fallback: "pinned Wayback captures (74HC4051, BAT54-Q, BAV70)",
    probe: "https://assets.nexperia.com/documents/data-sheet/BAT54-Q.pdf",
  },
  "www.silabs.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "403 text/html for any UA on /documents/public/ PDFs",
    fallback: "pinned Wayback captures (AN895, UG103.17)",
    probe: "https://www.silabs.com/documents/public/application-notes/AN895.pdf",
  },
  "product.tdk.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "403 text/html Akamai 'Access Denied' for any UA, browser headers too; product.tdk.cn answers 567 (WAF)",
    fallback: "pinned Wayback capture of the TAS catalog",
    probe: "https://product.tdk.com/system/files/dam/doc/product/sensor/angle/tmr-angle/catalog/sensor_angle-tmr-angle_tas_en.pdf",
  },
  "product.torexsemi.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "403 text/html for any UA (www.torexsemi.com the same)",
    fallback: "pinned Wayback captures (XC6206, XCL220)",
    probe: "https://product.torexsemi.com/system/files/series/xc6206.pdf",
  },
  "www.we-online.com": {
    status: "blocked",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "403 text/html for any UA on /components/media/ PDFs",
    fallback: "pinned Wayback capture (ANP047)",
  },
  "wiki.freshtomato.org": {
    status: "lifted",
    since: "2026-12-03",
    checked: "2026-12-10",
    evidence:
      "Cloudflare managed challenge: HTTP 403 cf-mitigated: challenge for the fetcher UA and a browser UA, from the build runner and the dev box (run 327); HTTP 525 on 2026-12-03 while it was being put in place; answered 200 on 2026-12-02. Lifted: the nightly upstream probe got 200 from 2026-12-05 on, and the runner got the real Sitemap page (44 KB) with the fetcher UA on 2026-12-10",
    fallback:
      "freshtomato is back on live dokuwiki discovery; the 187 pinned captures it used meanwhile are in git history (9a52e87, freshtomato-captures.ts)",
  },
  "openwrt.org": {
    status: "challenge",
    since: "2026-12-07",
    checked: "2026-12-10",
    evidence:
      "Anubis proof-of-work page ('Making sure you're not a bot!', assets under /.within.website/) with HTTP 200 for the fetcher UA from the build runner; dokuwiki discovery finds 0 URLs (check-sources red since run 355, 2026-12-07; idx fetches timed out on 2026-12-06 and 12-09). Browsers got Anubis since at least 2026-03; the fetcher UA passed until about 2026-12-06",
    fallback:
      "none yet: openwrt is in TOLERATED_MISSING and the build keeps the pre-2026-12-06 copy (3950 files); revisit 2026-12-31 (docs-ssh#67)",
    probe: "https://openwrt.org/start?do=index",
    challengeMarker: "/.within.website/",
  },
  "wiki.nftables.org": {
    status: "challenge",
    since: "2026-12-11",
    checked: "2026-12-18",
    evidence:
      "Anubis proof-of-work page ('Making sure you're not a bot!', assets under /.within.website/) with HTTP 200 for every path incl. api.php, for the fetcher UA, a browser UA and curl, from the build runner and the dev box; mediawiki discovery dies on 'Unexpected token <' (check-sources red since run 374, 2026-12-11)",
    fallback:
      "none yet: nftables is in TOLERATED_MISSING; Wayback has captures of the ~94 pages (cdx lists them) if pinned captures are wanted",
    probe: "https://wiki.nftables.org/wiki-nftables/index.php/Main_Page",
    challengeMarker: "/.within.website/",
  },
  "klc.kicad.org": {
    status: "challenge",
    since: "2026-12-04",
    checked: "2026-12-04",
    evidence: "Cloudflare managed challenge: HTTP 403 cf-mitigated: challenge for every path (page, sitemap.xml), from the build runner and the dev box",
    fallback: "klc reads the Hugo AsciiDoc source from gitlab.com/kicad/libraries/klc (txt) and maps [url] to klc.kicad.org pages",
    probe: "https://klc.kicad.org/footprint/f1/f1.1/",
  },
  "www.monolithicpower.com": {
    status: "challenge",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "200 text/html 'Client Challenge' page in place of the PDF, any UA",
    fallback: "www.monolithicpower.cn serves the same paths as PDF (slow): fetch column of AN139, MPM3833C",
  },
  "docs.bekencorp.com": {
    status: "challenge",
    since: "2026-12-01",
    checked: "2026-12-01",
    evidence: "HTTP 468 WAF page for any UA; no Wayback capture of the BK3633/BK7258 datasheets",
    fallback: "none: Beken not mirrored",
  },
  "openvpn.net": {
    status: "lifted",
    since: "2026-08-11",
    checked: "2026-11-22",
    evidence: "WAF 503d any request carrying Accept: text/markdown; on 2026-11-22 it answers 200 with and without it",
    fallback: "openvpn keeps skipMarkdownNegotiation (negotiated output never compared)",
  },
  "wiki.archlinux.org": {
    status: "lifted",
    since: "2026-11-05",
    checked: "2026-11-22",
    evidence: "refused our WAN IP at the TLS handshake after two full scrapes ~26 h apart; 200 again on 2026-11-22",
    fallback: "archwiki ingests the arch-wiki-docs package from an Arch mirror (zero load on the wiki); do not go back to scraping",
  },
  "techdocs.akamai.com": {
    status: "lifted",
    since: "2026-06-30",
    checked: "2026-11-22",
    evidence: "Bot Manager 403s came and went; 200 on 2026-11-22",
    fallback: "none: akamai source removed 2026-10-19 (9.7k pages never fit the deadline)",
  },
};

/** Statuses under which a source must not fetch the host live. */
export const NO_LIVE_FETCH: ReadonlySet<AccessStatus> = new Set(["blocked", "challenge"]);

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

/** URLs a source requests directly (not the page URLs a discovery step finds). */
export function directFetchUrls(source: DocSource): string[] {
  if (source.type === "rsync") return [];
  if (source.type === "git") return [source.url];
  const out = [...source.urls];
  if (source.discovery !== "none" && source.discoveryUrl) out.push(...source.discoveryUrl.split(/\s+/).filter(Boolean));
  if (out.length === 0) out.push(source.url);
  return out;
}

/** One line per source that ignores its host's registry entry. */
export function accessViolations(
  sources: readonly DocSource[],
  registry: Readonly<Record<string, UpstreamAccess>> = UPSTREAM_ACCESS,
): string[] {
  const out: string[] = [];
  for (const s of sources) {
    for (const url of directFetchUrls(s)) {
      const host = hostOf(url);
      const entry = registry[host];
      if (!entry) continue;
      if (NO_LIVE_FETCH.has(entry.status)) {
        const fb = s.fallbackDiscoveryUrl;
        const covered = fb !== undefined && hostOf(fb) !== host && s.discoveryUrl?.includes(url) === true;
        if (!covered) out.push(`${s.name}: fetches ${url} live but ${host} is ${entry.status} (${entry.fallback})`);
      } else if (entry.status === "ua-filtered" && !s.userAgent) {
        out.push(`${s.name}: ${host} is ua-filtered, set userAgent: BROWSER_UA`);
      } else if (entry.status === "header-filtered" && !s.skipMarkdownNegotiation) {
        out.push(`${s.name}: ${host} is header-filtered, set skipMarkdownNegotiation: true`);
      }
    }
  }
  return out;
}
