import { describe, expect, it } from "vitest";
import { hasRequiredLevel } from "@/lib/authz/policy";
import { buildFileStreamHeaders } from "@/lib/http/headers";
import { formatFileTypeLabel } from "@/lib/upload/file-type-label";
import {
  createShareSchema,
  patchShareSchema,
  sanitizeFilename,
  uuidSchema,
} from "@/lib/validation/schemas";

describe("Input validation and security headers", () => {
  it("rejects malformed UUIDs", () => {
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(uuidSchema.safeParse("1234").success).toBe(false);
    expect(uuidSchema.safeParse("'; DROP TABLE documents;--").success).toBe(
      false
    );
    expect(
      uuidSchema.safeParse("550e8400-e29b-41d4-a716-446655440000").success
    ).toBe(true);
  });

  it("sanitizes filenames against path traversal and header injection", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("report\r\nSet-Cookie: evil=1.pdf")).not.toContain(
      "\r"
    );
    expect(sanitizeFilename("report\r\nSet-Cookie: evil=1.pdf")).not.toContain(
      "\n"
    );
  });

  it("validates share create and patch payloads", () => {
    expect(
      createShareSchema.safeParse({
        email: "bob@example.com",
        permission: "view",
      }).success
    ).toBe(true);

    expect(
      createShareSchema.safeParse({
        email: "bob@example.com",
        permission: "view_once",
      }).success
    ).toBe(true);

    expect(
      createShareSchema.safeParse({
        email: "bob@example.com",
        permission: "admin",
      }).success
    ).toBe(false);

    expect(
      patchShareSchema.safeParse({ permission: "view_once" }).success
    ).toBe(true);
    expect(
      patchShareSchema.safeParse({ permission: "download" }).success
    ).toBe(true);
  });

  it("enforces strict inline and attachment headers", () => {
    const inline = buildFileStreamHeaders({
      disposition: "inline",
      filename: "secret.pdf",
      mimeType: "application/pdf",
      sizeBytes: 120,
    });
    expect(inline.get("X-Content-Type-Options")).toBe("nosniff");
    expect(inline.get("Cache-Control")).toContain("no-store");
    expect(inline.get("Content-Disposition")).toContain("inline");
    expect(inline.get("Content-Security-Policy")).toContain("script-src 'none'");

    const attachment = buildFileStreamHeaders({
      disposition: "attachment",
      filename: "secret.pdf",
      mimeType: "application/pdf",
    });
    expect(attachment.get("Content-Disposition")).toContain("attachment");
  });

  it("verifies policy matrix levels", () => {
    expect(hasRequiredLevel("none", "view")).toBe(false);
    expect(hasRequiredLevel("view_once", "view")).toBe(true);
    expect(hasRequiredLevel("view_once", "download")).toBe(false);
    expect(hasRequiredLevel("view_once", "share")).toBe(false);
    expect(hasRequiredLevel("view", "view")).toBe(true);
    expect(hasRequiredLevel("view", "download")).toBe(false);
    expect(hasRequiredLevel("download", "download")).toBe(true);
    expect(hasRequiredLevel("download", "share")).toBe(false);
    expect(hasRequiredLevel("owner", "share")).toBe(true);
    expect(hasRequiredLevel("owner", "delete")).toBe(true);
    expect(hasRequiredLevel("admin", "delete")).toBe(true);
  });

  it("formats MIME types as human-readable file types", () => {
    expect(
      formatFileTypeLabel(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "deck.pptx"
      )
    ).toBe("PowerPoint Presentation (.pptx)");
    expect(
      formatFileTypeLabel(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "budget.xlsx"
      )
    ).toBe("Excel Spreadsheet (.xlsx)");
    expect(formatFileTypeLabel("application/pdf", "paper.pdf")).toBe(
      "PDF Document (.pdf)"
    );
  });
});

