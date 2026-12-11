import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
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
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\nOne-time\n");
    return {
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(pdfBytes);
          controller.close();
        },
      }),
      contentLength: pdfBytes.byteLength,
    };
  }),
}));

import { GET as getDocument } from "@/app/api/documents/[id]/route";
import { GET as downloadDocument } from "@/app/api/documents/[id]/download/route";
import {
  GET as getViewDocument,
  POST as viewDocument,
} from "@/app/api/documents/[id]/view/route";

describe("View-once permission enforcement", () => {
  beforeEach(() => {
    state.currentUser = null;
  });

  it("blocks GET prefetch (405), allows one POST /view (200), blocks /download (403), and returns 404 on subsequent /view", async () => {
    const owner = await createTestUser("vo-owner");
    const grantee = await createTestUser("vo-grantee");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: owner.id,
        title: "One-Time PDF",
        originalFilename: "secret.pdf",
        mimeType: "application/pdf",
        sizeBytes: 18,
        sha256: "a".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [share] = await db
      .insert(shares)
      .values({
        documentId: doc.id,
        granteeId: grantee.id,
        permission: "view_once",
        grantedBy: owner.id,
      })
      .returning();

    state.currentUser = {
      id: grantee.id,
      email: grantee.email,
      name: grantee.name,
      role: "user",
      sessionId: null,
    };

    // 1. Download is forbidden (403) before viewing
    const dlRes = await downloadDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/download`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(dlRes.status).toBe(403);

    // 1.5 GET /view must never consume a view-once grant (405 Method Not Allowed)
    const getRes = await getViewDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(getRes.status).toBe(405);

    // 2. First POST /view succeeds (200) and atomically revokes the share
    const firstView = await viewDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(firstView.status).toBe(200);

    // 3. Second POST /view immediately returns 404
    const secondView = await viewDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(secondView.status).toBe(404);

    // 4. Refreshing or reopening metadata returns 403 VIEW_ONCE_CONSUMED for the grantee
    const refreshMetadata = await getDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(refreshMetadata.status).toBe(403);
    const refreshBody = await refreshMetadata.json();
    expect(refreshBody.error?.code).toBe("VIEW_ONCE_CONSUMED");
    expect(refreshBody.error?.message).toContain(
      "You have already viewed this file and the file is closed."
    );

    // 5. Outsider still gets 404 (no existence leak)
    const outsider = await createTestUser("vo-outsider");
    state.currentUser = {
      id: outsider.id,
      email: outsider.email,
      name: outsider.name,
      role: "user",
      sessionId: null,
    };
    const outsiderMetadata = await getDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(outsiderMetadata.status).toBe(404);

    // 6. Share row is marked revoked and exactly one view audit row exists
    const [updatedShare] = await db
      .select()
      .from(shares)
      .where(eq(shares.id, share.id))
      .limit(1);
    expect(updatedShare.revokedAt).not.toBeNull();

    const viewAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.documentId, doc.id),
          eq(auditLog.actorId, grantee.id),
          eq(auditLog.action, "view")
        )
      );
    expect(viewAudits).toHaveLength(1);
  });
});
