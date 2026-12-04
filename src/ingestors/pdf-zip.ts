import { unzipSync } from "fflate";

/**
 * A `pdf` source entry can name one PDF inside a zip: `<zip url>#<member>`.
 * The fragment never reaches the server; the ingestor downloads the zip once
 * and unpacks only the matching member (usb.org ships USB 2.0 and its ECNs as
 * one zip, no direct PDF links).
 */
export interface ZipMember {
  readonly zipUrl: string;
  readonly member: string;
}

export function splitZipMember(url: string): ZipMember | null {
  const i = url.indexOf("#");
  if (i < 0) return null;
  const zipUrl = url.slice(0, i);
  let member: string;
  try {
    member = decodeURIComponent(url.slice(i + 1));
  } catch {
    return null;
  }
  if (!member || !/\.zip$/i.test(zipUrl.split("?")[0])) return null;
  return { zipUrl, member };
}

/** The member whose file name (last path segment) equals `member`; throws if absent. */
export function extractZipMember(zip: Uint8Array, member: string): Buffer {
  const found = unzipSync(zip, { filter: (f) => f.name.split("/").at(-1) === member });
  const name = Object.keys(found)[0];
  if (name === undefined) throw new Error(`zip has no member ${member}`);
  return Buffer.from(found[name]);
}

/** A member name as a directory-safe slug (spaces, brackets and the like become `-`). */
export function safeMemberName(member: string): string {
  return member.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
}
