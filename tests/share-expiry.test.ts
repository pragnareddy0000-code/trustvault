import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import { verifyAuditChain } from "@/lib/audit/verify";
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
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\nExpiring\n");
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

import { GET as listDocuments } from "@/app/api/documents/route";
import { GET as getDocumentMetadata } from "@/app/api/documents/[id]/route";
import { GET as getDocumentAudit } from "@/app/api/documents/[id]/audit/route";
import { GET as downloadDocument } from "@/app/api/documents/[id]/download/route";
import {
  GET as listShares,
  POST as createShare,
} from "@/app/api/documents/[id]/shares/route";
import {
  DELETE as revokeShare,
  PATCH as patchShare,
} from "@/app/api/documents/[id]/shares/[shareId]/route";
import { GET as viewDocument } from "@/app/api/documents/[id]/view/route";

async function getDbNowMs(): Promise<number> {
  const res = await db.execute<{ now_iso: string }>(
    sql`SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS now_iso`
  );
  return new Date(res.rows[0].now_iso).getTime();
}

function asUser(u: Awaited<ReturnType<typeof createTestUser>>) {
  state.currentUser = {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    sessionId: null,
  };
}

describe("Share expiry enforcement (DB-clock driven)", () => {
  beforeEach(() => {
    state.currentUser = null;
  });

  it("allows access before expiry and returns 404 on view, download, metadata, and audit after 2s expiry", async () => {
    const owner = await createTestUser("exp-owner");
    const grantee = await createTestUser("exp-grantee");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: owner.id,
        title: "Expiring Secret",
        originalFilename: "expiring.pdf",
        mimeType: "application/pdf",
        sizeBytes: 18,
        sha256: "f".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const dbNow = await getDbNowMs();
    const twoSecondsAhead = new Date(dbNow + 2000).toISOString();

    asUser(owner);
    const createRes = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "download",
          expiresAt: twoSecondsAhead,
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();
    const shareId = createdBody.share.id as string;

    // Access succeeds before expiry
    asUser(grantee);
    const preMeta = await getDocumentMetadata(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(preMeta.status).toBe(200);

    const preView = await viewDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(preView.status).toBe(200);

    const preDownload = await downloadDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/download`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(preDownload.status).toBe(200);

    const preSharedList = await listDocuments(
      new NextRequest("http://localhost:3000/api/documents?scope=shared")
    );
    expect(preSharedList.status).toBe(200);
    const preSharedJson = await preSharedList.json();
    expect(
      preSharedJson.documents.some((d: { id: string }) => d.id === doc.id)
    ).toBe(true);

    // Wait past the 2-second expiry in real time
    await new Promise((r) => setTimeout(r, 2400));

    // All document access endpoints must return 404 after expiry (never leaking "expired")
    const postMeta = await getDocumentMetadata(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(postMeta.status).toBe(404);
    const postMetaJson = await postMeta.json();
    expect(postMetaJson.error?.message).toBe("Not found");

    const postView = await viewDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(postView.status).toBe(404);

    const postDownload = await downloadDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/download`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(postDownload.status).toBe(404);

    const postAudit = await getDocumentAudit(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/audit`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(postAudit.status).toBe(404);

    // Shared-with-me list must never include the expired grant
    const postSharedList = await listDocuments(
      new NextRequest("http://localhost:3000/api/documents?scope=shared")
    );
    expect(postSharedList.status).toBe(200);
    const postSharedJson = await postSharedList.json();
    expect(
      postSharedJson.documents.some((d: { id: string }) => d.id === doc.id)
    ).toBe(false);

    // Owner share listing computes status="expired" via SQL now()
    asUser(owner);
    const ownerSharesRes = await listShares(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(ownerSharesRes.status).toBe(200);
    const ownerSharesJson = await ownerSharesRes.json();
    expect(ownerSharesJson.shares[0].id).toBe(shareId);
    expect(ownerSharesJson.shares[0].status).toBe("expired");

    // Only 1 `share` audit entry from creation (none added when expiry passed naturally)
    const shareAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.documentId, doc.id), eq(auditLog.action, "share"))
      );
    expect(shareAudits).toHaveLength(1);

    // Denied post-expiry attempts recorded reason="expired" internally
    const denialAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.documentId, doc.id),
          eq(auditLog.action, "access_denied")
        )
      )
      .orderBy(desc(auditLog.seq));
    expect(denialAudits.length).toBeGreaterThanOrEqual(4);
    expect(denialAudits[0].metadata.reason).toBe("expired");
  });

  it("rejects past and >365-day expiresAt values with 422 and ignores JS clock tampering", async () => {
    const owner = await createTestUser("exp-val-owner");
    const grantee = await createTestUser("exp-val-grantee");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: owner.id,
        title: "Validation Doc",
        originalFilename: "val.pdf",
        mimeType: "application/pdf",
        sizeBytes: 32,
        sha256: "e".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const dbNow = await getDbNowMs();
    asUser(owner);

    const pastRes = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "view",
          expiresAt: new Date(dbNow - 10_000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(pastRes.status).toBe(422);

    const overLimitRes = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "view",
          expiresAt: new Date(dbNow + 366 * 86_400_000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(overLimitRes.status).toBe(422);

    // Create a valid 2-second grant, then simulate client/app clock tampering
    const validRes = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "view",
          expiresAt: new Date(dbNow + 2000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(validRes.status).toBe(201);

    await new Promise((r) => setTimeout(r, 2300));

    // Even if Node's Date.now() is spoofed backward 1 year, DB now() still denies access (404)
    const dateNowSpy = vi
      .spyOn(Date, "now")
      .mockReturnValue(dbNow - 365 * 86_400_000);
    try {
      asUser(grantee);
      const spoofedView = await viewDocument(
        new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
        { params: Promise.resolve({ id: doc.id }) }
      );
      expect(spoofedView.status).toBe(404);
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("supports extending expired grants, shortening, clearing expiry (null), re-sharing expired rows, and blocks non-owners / revoked PATCH (409)", async () => {
    const owner = await createTestUser("exp-ext-owner");
    const grantee = await createTestUser("exp-ext-grantee");
    const outsider = await createTestUser("exp-ext-outsider");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: owner.id,
        title: "Lifecycle Doc",
        originalFilename: "lifecycle.pdf",
        mimeType: "application/pdf",
        sizeBytes: 42,
        sha256: "d".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const dbNow = await getDbNowMs();

    // Grantee and outsider cannot set expiry on owner's doc
    asUser(grantee);
    const granteeAttempt = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: outsider.email,
          permission: "view",
          expiresAt: new Date(dbNow + 60_000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(granteeAttempt.status).toBe(404);

    // Owner creates 2s grant
    asUser(owner);
    const firstCreate = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "view",
          expiresAt: new Date(dbNow + 2000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(firstCreate.status).toBe(201);
    const { share } = await firstCreate.json();

    // Wait for expiry
    await new Promise((r) => setTimeout(r, 2300));

    // Re-sharing to the same user whose previous grant expired reuses/replaces row cleanly (no 409 / no duplicate)
    const afterExpNow = await getDbNowMs();
    const reshareRes = await createShare(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: grantee.email,
          permission: "download",
          expiresAt: new Date(afterExpNow + 2000).toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(reshareRes.status).toBe(201);
    const reshareBody = await reshareRes.json();
    expect(reshareBody.share.id).toBe(share.id);

    const shareRows = await db
      .select()
      .from(shares)
      .where(
        and(eq(shares.documentId, doc.id), eq(shares.granteeId, grantee.id))
      );
    expect(shareRows).toHaveLength(1);

    // Grantee cannot change their own expiry via PATCH
    asUser(grantee);
    const granteePatch = await patchShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresAt: null }),
        }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(granteePatch.status).toBe(403);

    // Wait for reshare to expire again, then owner extends via PATCH -> restores access
    await new Promise((r) => setTimeout(r, 2300));
    asUser(grantee);
    expect(
      (
        await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        )
      ).status
    ).toBe(404);

    asUser(owner);
    const extendNow = await getDbNowMs();
    const extendRes = await patchShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expiresAt: new Date(extendNow + 60_000).toISOString(),
          }),
        }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(extendRes.status).toBe(200);

    asUser(grantee);
    expect(
      (
        await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        )
      ).status
    ).toBe(200);

    // Shortening expiry to 1.5s takes effect immediately after 1.8s
    asUser(owner);
    const shortenNow = await getDbNowMs();
    const shortenRes = await patchShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expiresAt: new Date(shortenNow + 1500).toISOString(),
          }),
        }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(shortenRes.status).toBe(200);
    await new Promise((r) => setTimeout(r, 1800));

    asUser(grantee);
    expect(
      (
        await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        )
      ).status
    ).toBe(404);

    // Setting expiresAt: null removes expiry and restores access
    asUser(owner);
    const clearRes = await patchShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresAt: null }),
        }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(clearRes.status).toBe(200);

    asUser(grantee);
    expect(
      (
        await viewDocument(
          new NextRequest(`http://localhost:3000/api/documents/${doc.id}/view`),
          { params: Promise.resolve({ id: doc.id }) }
        )
      ).status
    ).toBe(200);

    // Revoke share, then PATCH on revoked share must return 409
    asUser(owner);
    const revokeRes = await revokeShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(revokeRes.status).toBe(200);

    const patchRevoked = await patchShare(
      new NextRequest(
        `http://localhost:3000/api/documents/${doc.id}/shares/${share.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresAt: null }),
        }
      ),
      { params: Promise.resolve({ id: doc.id, shareId: share.id }) }
    );
    expect(patchRevoked.status).toBe(409);

    // Audit check: 1 create + 1 reshare + 3 PATCH expiry updates = 5 `share` entries, hash chain valid
    const shareAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.documentId, doc.id), eq(auditLog.action, "share"))
      );
    expect(shareAudits).toHaveLength(5);

    const chainCheck = await verifyAuditChain();
    expect(chainCheck.ok).toBe(true);
  });
});
