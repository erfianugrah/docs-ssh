import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { extractZipMember, safeMemberName, splitZipMember } from "../../../src/ingestors/pdf-zip.js";

describe("splitZipMember", () => {
  it("splits a zip URL and a member name carried in the fragment", () => {
    expect(splitZipMember("https://www.usb.org/sites/default/files/usb_20_20250603.zip#usb_20.pdf")).toEqual({
      zipUrl: "https://www.usb.org/sites/default/files/usb_20_20250603.zip",
      member: "usb_20.pdf",
    });
  });

  it("decodes a percent-encoded member name", () => {
    expect(splitZipMember("https://x.test/a.zip#USB%202.0%20DCR%20ECN.pdf")?.member).toBe("USB 2.0 DCR ECN.pdf");
  });

  it("returns null for a plain PDF URL, a fragment on a non-zip, or an empty member", () => {
    expect(splitZipMember("https://x.test/a.pdf")).toBeNull();
    expect(splitZipMember("https://x.test/a.pdf#page=3")).toBeNull();
    expect(splitZipMember("https://x.test/a.zip#")).toBeNull();
  });
});

describe("safeMemberName", () => {
  it("turns spaces and brackets into single dashes", () => {
    expect(safeMemberName("USB2_LinkPowerMangement_ECN[final].pdf")).toBe("USB2_LinkPowerMangement_ECN-final-.pdf");
    expect(safeMemberName("USB 2.0 DCR ECN.pdf")).toBe("USB-2.0-DCR-ECN.pdf");
  });
});

describe("extractZipMember", () => {
  const zip = Buffer.from(
    zipSync({
      "top/inner/usb_20.pdf": strToU8("%PDF-spec"),
      "top/inner/sub/other.pdf": strToU8("%PDF-other"),
    }),
  );

  it("returns the member matched by basename, wherever it sits in the archive", () => {
    expect(extractZipMember(zip, "usb_20.pdf").toString()).toBe("%PDF-spec");
    expect(extractZipMember(zip, "other.pdf").toString()).toBe("%PDF-other");
  });

  it("throws when the member is not in the archive", () => {
    expect(() => extractZipMember(zip, "missing.pdf")).toThrow(/missing\.pdf/);
  });
});
