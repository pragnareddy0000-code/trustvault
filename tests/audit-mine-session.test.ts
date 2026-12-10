import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, withTransaction } from "@/db/client";
import { documents } from "@/db/schema";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { recordAudit } from "@/lib/audit/record";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnauthorizedError } from "@/lib/authz/errors";
import { auditFilterQuerySchema } from "@/lib/validation/schemas";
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

import { GET as getMyAuditRoute } from "@/app/api/audit/mine/route";

function asUser(u: Awaited<ReturnType<typeof createTestUser>>) {
  state.currentUser = {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    sessionId: null,
  };
}

describe("User audit trail login and logout history", () => {
  beforeEach(() => {
    state.currentUser = null;
  });

  it("includes logout in AUDIT_ACTIONS and auditFilterQuerySchema and rejects unauthenticated requests", async () => {
    expect(AUDIT_ACTIONS).toContain("logout");
    expect(auditFilterQuerySchema.parse({ action: "logout" }).action).toBe(
      "logout"
    );

    const res = await getMyAuditRoute(
      new NextRequest("http://localhost:3000/api/audit/mine?limit=50&offset=0")
    );
    expect(res.status).toBe(401);
  });

  it("returns current and previous login/logout events for the caller only and isolates other users", async () => {
    const alice = await createTestUser("mine-alice", "user");
    const bob = await createTestUser("mine-bob", "user");

    const [aliceDoc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Alice Session Doc",
        originalFilename: "alice-session.pdf",
        mimeType: "application/pdf",
        sizeBytes: 120,
        sha256: "c".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [bobDoc] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Session Doc",
        originalFilename: "bob-session.pdf",
        mimeType: "application/pdf",
        sizeBytes: 120,
        sha256: "d".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "login",
        metadata: { sessionId: "sess-1", source: "auth_api_signin" },
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "logout",
        metadata: { sessionId: "sess-1", source: "dashboard_signout" },
      });
      await recordAudit(tx, {
        actorId: bob.id,
        actorEmail: bob.email,
        action: "login",
        metadata: { sessionId: "bob-1", source: "auth_api_signin" },
      });
      await recordAudit(tx, {
        actorId: bob.id,
        actorEmail: bob.email,
        action: "logout",
        metadata: { sessionId: "bob-1", source: "auth_api_signout" },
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
        action: "login",
        metadata: { sessionId: "sess-2", source: "auth_api_signin" },
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "upload",
        documentId: aliceDoc.id,
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "logout",
        metadata: { sessionId: "sess-2", source: "dashboard_signout" },
      });
    });

    asUser(alice);
    const res = await getMyAuditRoute(
      new NextRequest("http://localhost:3000/api/audit/mine?limit=50&offset=0")
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    const sessionEvents = body.sessionEvents as Array<{
      action: string;
      actorId: string;
      seq: number;
      metadata: { sessionId?: string };
    }>;
    expect(sessionEvents.every((e) => e.actorId === alice.id)).toBe(true);

    const logins = sessionEvents.filter((e) => e.action === "login");
    const logouts = sessionEvents.filter((e) => e.action === "logout");
    expect(logins).toHaveLength(2);
    expect(logouts).toHaveLength(2);
    // Ordered newest-first: index 0 = latest, index 1 = previous
    expect(logins[0].metadata.sessionId).toBe("sess-2");
    expect(logins[1].metadata.sessionId).toBe("sess-1");
    expect(logouts[0].metadata.sessionId).toBe("sess-2");
    expect(logouts[1].metadata.sessionId).toBe("sess-1");

    const entries = body.entries as Array<{
      action: string;
      actorId: string | null;
      documentId: string | null;
    }>;
    expect(entries.some((e) => e.actorId === bob.id)).toBe(false);
    expect(entries.some((e) => e.documentId === bobDoc.id)).toBe(false);
    expect(entries.some((e) => e.action === "logout" && e.actorId === alice.id)).toBe(true);
    expect(entries.some((e) => e.documentId === aliceDoc.id)).toBe(true);

    // Filtering by another user's documentId must still return empty
    const scopedBobRes = await getMyAuditRoute(
      new NextRequest(
        `http://localhost:3000/api/audit/mine?documentId=${bobDoc.id}`
      )
    );
    expect(scopedBobRes.status).toBe(200);
    const scopedBobBody = await scopedBobRes.json();
    expect(scopedBobBody.entries).toHaveLength(0);
    expect(scopedBobBody.sessionEvents).toHaveLength(0);
  });
});
