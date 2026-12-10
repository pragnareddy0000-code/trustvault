import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnsupportedMediaTypeError } from "@/lib/authz/errors";
import { validateMimeAndMagicBytes } from "@/lib/upload/types";
import { createTestUser } from "./helpers/users";

const state: { currentUser: AuthenticatedUser | null } = {
  currentUser: null,
};

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(async () => {
    if (!state.currentUser) {
      throw new Error("No mock user configured");
    }
    return state.currentUser;
  }),
}));

vi.mock("@/lib/storage/files", () => ({
  generateObjectKey: vi.fn(() => `docs/${crypto.randomUUID()}`),
  putDocumentObject: vi.fn(async () => {}),
  deleteDocumentObject: vi.fn(async () => {}),
  getDocumentObjectStream: vi.fn(async () => {
    const pkBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    return {
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(pkBytes);
          controller.close();
        },
      }),
      contentLength: pkBytes.byteLength,
    };
  }),
}));

import { POST as uploadDocument } from "@/app/api/documents/route";
import { GET as downloadDocument } from "@/app/api/documents/[id]/download/route";
import { GET as viewDocument } from "@/app/api/documents/[id]/view/route";

const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("Office upload validation (unit + route)", () => {
  it("rejects renamed non-ZIP files with .pptx or .xlsx extension with 415", async () => {
    const fakePayload = Buffer.from("<html><script>alert(1)</script></html>");

    expect(() =>
      validateMimeAndMagicBytes(PPTX_MIME, fakePayload, "malicious.pptx")
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateMimeAndMagicBytes(XLSX_MIME, fakePayload, "malicious.xlsx")
    ).toThrow(UnsupportedMediaTypeError);

    state.currentUser = {
      id: crypto.randomUUID(),
      email: "tester@example.com",
      name: "Tester",
      role: "user",
      sessionId: null,
    };

    for (const [filename, mime] of [
      ["fake.pptx", PPTX_MIME],
      ["fake.xlsx", XLSX_MIME],
    ] as const) {
      const formData = new FormData();
      formData.append(
        "file",
        new File([fakePayload], filename, { type: mime })
      );

      const req = new NextRequest("http://localhost:3000/api/documents", {
        method: "POST",
        body: formData,
      });

      const res = await uploadDocument(req);
      expect(res.status).toBe(415);
    }
  });
});

describe(
  "PPTX & XLSX /view, /download, immediate revoke, and single audit entry",
  () => {
    beforeEach(() => {
      state.currentUser = null;
    });

    it("gives view-only user 200 on /view (application/octet-stream) and 403 on /download for .pptx and .xlsx, creates exactly one view audit entry, and returns 404 after revoke", async () => {
      const owner = await createTestUser("office-owner");
      const viewer = await createTestUser("office-viewer");

      state.currentUser = {
        id: viewer.id,
        email: viewer.email,
        name: viewer.name,
        role: "user",
        sessionId: null,
      };

      for (const [title, filename, mime] of [
        ["Deck", "deck.pptx", PPTX_MIME],
        ["Workbook", "sheet.xlsx", XLSX_MIME],
      ] as const) {
        const [doc] = await db
          .insert(documents)
          .values({
            ownerId: owner.id,
            title,
            originalFilename: filename,
            mimeType: mime,
            sizeBytes: 6,
            sha256: "f".repeat(64),
            objectKey: `docs/${crypto.randomUUID()}`,
          })
          .returning();

        const [share] = await db
          .insert(shares)
          .values({
            documentId: doc.id,
            granteeId: viewer.id,
            permission: "view",
            grantedBy: owner.id,
          })
          .returning();

        // 1. view-only user gets 200 on /view with octet-stream + security headers
        const viewRes = await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        );
        expect(viewRes.status).toBe(200);
        expect(viewRes.headers.get("Content-Type")).toBe(
          "application/octet-stream"
        );
        expect(viewRes.headers.get("Content-Disposition")).toContain("inline");
        expect(viewRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
        expect(viewRes.headers.get("Cache-Control")).toContain("no-store");

        // 2. view-only user gets 403 on /download
        const downloadRes = await downloadDocument(
          new NextRequest(
            `http://localhost:3000/api/documents/${doc.id}/download`
          ),
          { params: Promise.resolve({ id: doc.id }) }
        );
        expect(downloadRes.status).toBe(403);

        // 3. One preview load creates exactly one `view` audit entry
        const viewAudits = await db
          .select()
          .from(auditLog)
          .where(
            and(
              eq(auditLog.documentId, doc.id),
              eq(auditLog.actorId, viewer.id),
              eq(auditLog.action, "view")
            )
          );
        expect(viewAudits).toHaveLength(1);

        // 4. After revoke, /view returns 404 immediately
        await db
          .update(shares)
          .set({ revokedAt: new Date(), revokedBy: owner.id })
          .where(eq(shares.id, share.id));

        const revokedViewRes = await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        );
        expect(revokedViewRes.status).toBe(404);
      }
    });
  }
);
