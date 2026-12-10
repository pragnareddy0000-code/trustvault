import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, withTransaction } from "@/db/client";
import { auditLog, documents, shares } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnauthorizedError } from "@/lib/authz/errors";
import { createTestUser } from "./helpers/users";

const state: { currentUser: AuthenticatedUser | null } = {
  currentUser: null,
};

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(async () => {
    if (!state.currentUser) {
      throw new UnauthorizedError("Authentication required");
    }
    return state.currentUser;
  }),
}));

import { GET as getAuditSummaryRoute } from "@/app/api/audit/summary/route";

function asUser(u: Awaited<ReturnType<typeof createTestUser>>) {
  state.currentUser = {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    sessionId: null,
  };
}

describe("GET /api/audit/summary", () => {
  beforeEach(() => {
    state.currentUser = null;
  });

  it("returns 401 without a session and rejects invalid range params with 400", async () => {
    const unauthRes = await getAuditSummaryRoute(
      new NextRequest("http://localhost:3000/api/audit/summary?range=30d")
    );
    expect(unauthRes.status).toBe(401);

    const owner = await createTestUser("sum-val-owner");
    asUser(owner);

    const badRangeRes = await getAuditSummaryRoute(
      new NextRequest("http://localhost:3000/api/audit/summary?range=365d")
    );
    expect(badRangeRes.status).toBe(400);

    const badTabRes = await getAuditSummaryRoute(
      new NextRequest("http://localhost:3000/api/audit/summary?tab=bogus")
    );
    expect(badTabRes.status).toBe(400);
  });

  it("scopes numbers strictly by role (admin global vs owner-only) and writes zero audit rows", async () => {
    const admin = await createTestUser("sum-admin", "admin");
    const alice = await createTestUser("sum-alice", "user");
    const bob = await createTestUser("sum-bob", "user");
    const outsider = await createTestUser("sum-outsider", "user");

    const [aliceDoc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Alice Summary Doc",
        originalFilename: "alice.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        sha256: "a".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [bobDoc] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Summary Doc",
        originalFilename: "bob.pdf",
        mimeType: "application/pdf",
        sizeBytes: 200,
        sha256: "b".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await db.insert(shares).values({
      documentId: aliceDoc.id,
      granteeId: bob.id,
      permission: "view",
      grantedBy: alice.id,
    });

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "upload",
        documentId: aliceDoc.id,
      });
      await recordAudit(tx, {
        actorId: bob.id,
        actorEmail: bob.email,
        action: "view",
        documentId: aliceDoc.id,
      });
      await recordAudit(tx, {
        actorId: outsider.id,
        actorEmail: outsider.email,
        action: "access_denied",
        documentId: aliceDoc.id,
      });
      await recordAudit(tx, {
        actorId: bob.id,
        actorEmail: bob.email,
        action: "upload",
        documentId: bobDoc.id,
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "access_denied",
        documentId: bobDoc.id,
      });
    });

    const auditCountBefore = (await db.select().from(auditLog)).length;

    // Alice sees only events on Alice's document (2 allowed: upload + view; 1 denied)
    asUser(alice);
    const aliceRes = await getAuditSummaryRoute(
      new NextRequest("http://localhost:3000/api/audit/summary?range=30d")
    );
    expect(aliceRes.status).toBe(200);
    expect(aliceRes.headers.get("Cache-Control")).toContain("no-store");
    const aliceBody = await aliceRes.json();
    expect(aliceBody.scope).toBe("owner");
    expect(aliceBody.totals.allowed).toBe(2);
    expect(aliceBody.totals.denied).toBe(1);
    expect(aliceBody.totals.protectedDocuments).toBe(1);
    expect(aliceBody.totals.activeShares).toBe(1);
    expect(aliceBody.dailySeries).toHaveLength(30);
    expect(aliceBody.byType.upload).toBe(1);
    expect(aliceBody.byType.view).toBe(1);
    expect(aliceBody.byType.denied).toBe(1);

    // Outsider with no owned docs gets zeros and cannot see Alice/Bob docs
    asUser(outsider);
    const outsiderRes = await getAuditSummaryRoute(
      new NextRequest(
        `http://localhost:3000/api/audit/summary?range=7d&documentId=${aliceDoc.id}`
      )
    );
    expect(outsiderRes.status).toBe(200);
    const outsiderBody = await outsiderRes.json();
    expect(outsiderBody.scope).toBe("owner");
    expect(outsiderBody.totals.allowed).toBe(0);
    expect(outsiderBody.totals.denied).toBe(0);
    expect(outsiderBody.totals.protectedDocuments).toBe(0);
    expect(outsiderBody.dailySeries).toHaveLength(7);

    // Admin sees global totals (at least Alice's + Bob's events)
    asUser(admin);
    const adminRes = await getAuditSummaryRoute(
      new NextRequest("http://localhost:3000/api/audit/summary?range=90d")
    );
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.json();
    expect(adminBody.scope).toBe("global");
    expect(adminBody.totals.allowed).toBeGreaterThanOrEqual(3);
    expect(adminBody.totals.denied).toBeGreaterThanOrEqual(2);
    expect(adminBody.dailySeries).toHaveLength(90);

    // Zero audit rows written by /api/audit/summary
    const auditCountAfter = (await db.select().from(auditLog)).length;
    expect(auditCountAfter).toBe(auditCountBefore);

    // Confirm Bob's audit count didn't leak into Alice's
    const bobOnlyCount = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.documentId, bobDoc.id));
    expect(bobOnlyCount.length).toBe(2);
  });
});
