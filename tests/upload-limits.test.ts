import { describe, expect, it } from "vitest";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "@/lib/authz/errors";
import { readStreamWithLimit } from "@/lib/upload/limits";
import {
  isInlineSafeMimeType,
  validateMimeAndMagicBytes,
} from "@/lib/upload/types";
import { getFileBadgeText } from "@/lib/utils/format";

describe("Upload size and MIME limits", () => {
  it("accepts payloads within the byte limit and computes SHA-256", async () => {
    const content = Buffer.from("%PDF-1.7\nHello TrustVault\n");
    const blob = new Blob([content], { type: "application/pdf" });
    const res = await readStreamWithLimit(blob, 1024);

    expect(res.sizeBytes).toBe(content.length);
    expect(res.buffer.equals(content)).toBe(true);
    expect(res.sha256).toHaveLength(64);
  });

  it("aborts and throws 413 PayloadTooLargeError when stream exceeds limit", async () => {
    const oversized = new Uint8Array(1025);
    const blob = new Blob([oversized]);

    await expect(readStreamWithLimit(blob, 1024)).rejects.toBeInstanceOf(
      PayloadTooLargeError
    );
  });

  it("rejects empty uploads with 400 BadRequestError", async () => {
    const blob = new Blob([]);
    await expect(readStreamWithLimit(blob, 1024)).rejects.toBeInstanceOf(
      BadRequestError
    );
  });

  it("validates PDF, PNG, JPEG, and plain text magic bytes", () => {
    expect(
      validateMimeAndMagicBytes(
        "application/pdf",
        Buffer.from("%PDF-1.5\n...")
      )
    ).toBe("application/pdf");

    expect(
      validateMimeAndMagicBytes(
        "image/png",
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
      )
    ).toBe("image/png");

    expect(
      validateMimeAndMagicBytes(
        "image/jpeg",
        Buffer.from([0xff, 0xd8, 0xff, 0xe0])
      )
    ).toBe("image/jpeg");

    expect(
      validateMimeAndMagicBytes("text/plain; charset=utf-8", Buffer.from("hi"))
    ).toBe("text/plain");

    // Legacy Office OLE2 (.doc/.xls/.ppt)
    const ole2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(validateMimeAndMagicBytes("application/msword", ole2, "a.doc")).toBe(
      "application/msword"
    );
    expect(
      validateMimeAndMagicBytes("application/vnd.ms-excel", ole2, "a.xls")
    ).toBe("application/vnd.ms-excel");
    expect(
      validateMimeAndMagicBytes("application/vnd.ms-powerpoint", ole2, "a.ppt")
    ).toBe("application/vnd.ms-powerpoint");

    // OOXML (.docx/.xlsx/.pptx) and ZIP (including Windows x-zip-compressed)
    const pk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(
      validateMimeAndMagicBytes(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        pk,
        "deck.pptx"
      )
    ).toBe(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );
    expect(
      validateMimeAndMagicBytes("application/x-zip-compressed", pk, "arch.zip")
    ).toBe("application/zip");

    // Markdown & CSV Windows browser quirks
    expect(
      validateMimeAndMagicBytes(
        "application/octet-stream",
        Buffer.from("# Notes\n"),
        "README.md"
      )
    ).toBe("text/markdown");
    expect(
      validateMimeAndMagicBytes(
        "application/vnd.ms-excel",
        Buffer.from("a,b\n1,2\n"),
        "data.csv"
      )
    ).toBe("text/csv");
    expect(
      validateMimeAndMagicBytes(
        "application/json",
        Buffer.from('{"ok":true}'),
        "data.json"
      )
    ).toBe("application/json");

    // MP4 video (ISO BMFF ftyp box)
    const mp4Header = Buffer.from([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x69, 0x73, 0x6f, 0x6d, // isom
    ]);
    expect(validateMimeAndMagicBytes("video/mp4", mp4Header, "clip.mp4")).toBe(
      "video/mp4"
    );
    expect(
      validateMimeAndMagicBytes("application/mp4", mp4Header, "clip.mp4")
    ).toBe("video/mp4");
    expect(
      validateMimeAndMagicBytes(
        "application/octet-stream",
        mp4Header,
        "clip.mp4"
      )
    ).toBe("video/mp4");
  });

  it("rejects disguised executables/HTML/SVG with 415 UnsupportedMediaTypeError", () => {
    expect(() =>
      validateMimeAndMagicBytes("text/html", Buffer.from("<script>alert(1)</script>"))
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes("image/svg+xml", Buffer.from("<svg/>"))
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes(
        "application/pdf",
        Buffer.from("MZ\x90\x00not-a-pdf")
      )
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes(
        "video/mp4",
        Buffer.from("<html>not-an-mp4</html>"),
        "fake.mp4"
      )
    ).toThrow(UnsupportedMediaTypeError);
  });

  it("only marks safe types for inline viewing", () => {
    expect(isInlineSafeMimeType("application/pdf")).toBe(true);
    expect(isInlineSafeMimeType("image/png")).toBe(true);
    expect(isInlineSafeMimeType("image/jpeg")).toBe(true);
    expect(isInlineSafeMimeType("text/plain")).toBe(true);
    expect(isInlineSafeMimeType("text/markdown")).toBe(true);
    expect(isInlineSafeMimeType("video/mp4")).toBe(true);
    expect(isInlineSafeMimeType("application/zip")).toBe(false);
    expect(isInlineSafeMimeType("text/html")).toBe(false);
  });

  it("produces compact file badge labels without overflowing or truncating category names", () => {
    expect(getFileBadgeText("text/markdown", "plan.md.markdown")).toBe("MD");
    expect(getFileBadgeText("application/octet-stream", "plan.md.markdown")).toBe("MD");
    expect(getFileBadgeText("image/png", "Murali LLR.png")).toBe("PNG");
    expect(getFileBadgeText("image/jpeg", "IMG-20261211-WA0020.jpg")).toBe("JPG");
    expect(getFileBadgeText("video/mp4", "demo.mp4")).toBe("MP4");
    expect(
      getFileBadgeText(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "report.docx"
      )
    ).toBe("DOCX");
  });
});

