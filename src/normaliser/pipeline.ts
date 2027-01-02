/**
 * The normalising pipeline. It decides output, so it lives apart from the
 * orchestration: this module's imports are part of every source's code hash
 * (application/input-hash.ts).
 */
import { DocFile } from "../domain/DocFile.js";
import { DocSet } from "../domain/DocSet.js";
import type { DocNormaliser } from "../domain/DocNormaliser.js";
import type { DocFormat } from "../domain/DocSource.js";
import { resolvePartials } from "./resolvePartials.js";
import { resolveDocusaurusImports } from "./resolveDocusaurusImports.js";
import { MdxNormaliser } from "./MdxNormaliser.js";
import { HtmlNormaliser } from "./HtmlNormaliser.js";
import { GoNormaliser } from "./GoNormaliser.js";
import { TxtNormaliser } from "./TxtNormaliser.js";
import { MarkdownCleaner } from "./MarkdownCleaner.js";
import { ContentSanitiser } from "./ContentSanitiser.js";

/** Array order decides priority. */
export function defaultNormalisers(): DocNormaliser[] {
  return [new MdxNormaliser(), new HtmlNormaliser(), new GoNormaliser(), new TxtNormaliser(), new MarkdownCleaner(), new ContentSanitiser()];
}

const FORMAT_VALUES: readonly DocFormat[] = ["html", "mdx", "markdown", "godoc", "txt"];

/** Returns true if the normaliser is a format converter (HTML→MD, MDX→MD) */
function isFormatConverter(n: DocNormaliser): boolean {
  return FORMAT_VALUES.some((f) => n.supportsFormat(f));
}

export async function normaliseDocSet(set: DocSet, normalisers: readonly DocNormaliser[]): Promise<DocSet> {
  const normalised = new Map<string, DocFile>();
  // Pages dropped by a format converter (currently: HtmlNormaliser's
  // empty-conversion guard for RSC/SPA app shells). Tracked so the
  // fetch log surfaces silent content loss per source.
  const dropped: string[] = [];

  // Cross-file pre-pass: resolve Docusaurus `import` partials (inlines
  // content into host pages and drops `_*.mdx` files). Must run BEFORE
  // per-file normalisation so the inlined raw MDX is cleaned together
  // with its host page.
  let sourceFiles = set.source.resolveDocusaurusImports
    ? resolveDocusaurusImports(set.files)
    : set.files;

  // Cross-file pre-pass: inline `<$Partial>` transclusions and drop the
  // `_partials/**` fragments. Must run BEFORE per-file normalisation so the
  // inlined raw MDX is cleaned together with its host page.
  sourceFiles = set.source.resolvePartials
    ? resolvePartials(sourceFiles)
    : sourceFiles;

  for (const [, file] of sourceFiles) {
    let current: DocFile | null = file;

    // Pass 1: format-based normalisation (HTML→md, MDX→md).
    // Skipped when the ingestor already received content in the target
    // format (e.g. an upstream that honoured Accept: text/markdown — see
    // HttpIngestor.fetchPage). Pass 3 cleanup normalisers still run.
    const formatNormaliser = normalisers.find((n) =>
      n.supportsFormat(set.source.format),
    );
    if (formatNormaliser && !current.preNormalised) {
      current = await formatNormaliser.normalise(current, set.source);
    }

    // Pass 2: extension-based fallback for format converters only.
    // Picks an MdxNormaliser/HtmlNormaliser by file extension when
    // the source's declared format didn't match any (e.g. an `.mdx`
    // file inside a `format: "markdown"` source).
    //
    // Must be restricted to format converters — otherwise on
    // markdown/openapi-format sources (no Pass 1 converter), Pass 2
    // would happily pick MarkdownCleaner via supports() and Pass 3
    // would then run it again, double-cleaning every file.
    if (current && !formatNormaliser) {
      const extNormaliser = normalisers.find(
        (n) => isFormatConverter(n) && n.supports(current as DocFile),
      );
      if (extNormaliser) {
        current = await extNormaliser.normalise(current, set.source);
      }
    }

    // Pass 3: cleanup normalisers (MarkdownCleaner etc.) — runs on all .md files
    // Skip format converters (they already ran in pass 1/2) — identified by
    // supportsFormat returning true for any format.
    for (const cleaner of normalisers) {
      if (!current) break;
      if (isFormatConverter(cleaner)) continue;
      if (cleaner.supports(current)) {
        current = await cleaner.normalise(current);
      }
    }

    if (!current) {
      dropped.push(file.path);
      continue;
    }
    normalised.set(current.path, current);
  }

  if (dropped.length > 0) {
    const shown = dropped.slice(0, 5).join(", ");
    const more = dropped.length > 5 ? ` (+${dropped.length - 5} more)` : "";
    console.warn(
      `  [${set.source.name}] dropped ${dropped.length} empty-conversion page(s): ${shown}${more}`,
    );
  }

  // Pass `negotiation` through — captured by the ingestor before
  // normalisation, must survive the new DocSet construction so the
  // stamp can persist it and drift detection has a baseline.
  return new DocSet(set.source, normalised, set.fetchedAt, set.version, set.negotiation);
}
