import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, withTransaction } from "@/db/client";
import { auditLog, documents, profiles, shares } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import { verifyAuditChain } from "@/lib/audit/verify";
import { createTestUser } from "./helpers/users";

interface MockSessionRecord {
  id: string;
  token: string;
  userId: string;
  email: string;
  name: string;
  userAgent: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  revoked: boolean;
}

const mockAuthState = vi.hoisted(() => ({
  activeSessionToken: null as string | null,
  sessions: [] as MockSessionRecord[],
  passwordsByUserId: new Map<string, string>(),
}));

vi.mock("@/lib/auth/server", () => ({
  auth: {
    getSession: vi.fn(async () => {
      if (!mockAuthState.activeSessionToken) {
        return { data: null, error: null };
      }
      const sess = mockAuthState.sessions.find(
        (s) => s.token === mockAuthState.activeSessionToken && !s.revoked
      );
      if (!sess) {
        return { data: null, error: null };
      }
      return {
        data: {
          user: {
            id: sess.userId,
            email: sess.email,
            name: sess.name,
            emailVerified: true,
          },
          session: {
            id: sess.id,
            token: sess.token,
          },
        },
        error: null,
      };
    }),
    updateUser: vi.fn(async ({ name }: { name?: string }) => {
      const sess = mockAuthState.sessions.find(
        (s) => s.token === mockAuthState.activeSessionToken && !s.revoked
      );
      if (!sess) {
        return { data: null, error: { status: 401, message: "Unauthorized" } };
      }
      for (const s of mockAuthState.sessions) {
        if (s.userId === sess.userId && name) {
          s.name = name;
        }
      }
      return { data: { status: true }, error: null };
    }),
    changePassword: vi.fn(
      async ({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      }: {
        currentPassword: string;
        newPassword: string;
        revokeOtherSessions?: boolean;
      }) => {
        const sess = mockAuthState.sessions.find(
          (s) => s.token === mockAuthState.activeSessionToken && !s.revoked
        );
        if (!sess) {
          return { data: null, error: { status: 401, message: "Unauthorized" } };
        }
        const expected = mockAuthState.passwordsByUserId.get(sess.userId);
        if (expected !== currentPassword) {
          return {
            data: null,
            error: { status: 400, message: "Invalid password" },
          };
        }
        mockAuthState.passwordsByUserId.set(sess.userId, newPassword);
        if (revokeOtherSessions) {
          for (const s of mockAuthState.sessions) {
            if (s.userId === sess.userId && s.id !== sess.id) {
              s.revoked = true;
            }
          }
        }
        return { data: { token: sess.token }, error: null };
      }
    ),
    listSessions: vi.fn(async () => {
      const sess = mockAuthState.sessions.find(
        (s) => s.token === mockAuthState.activeSessionToken && !s.revoked
      );
      if (!sess) {
        return { data: null, error: { status: 401, message: "Unauthorized" } };
      }
      return {
        data: mockAuthState.sessions
          .filter((s) => s.userId === sess.userId && !s.revoked)
          .map((s) => ({
            id: s.id,
            token: s.token,
            userAgent: s.userAgent,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
            expiresAt: s.expiresAt,
          })),
        error: null,
      };
    }),
    revokeSession: vi.fn(async ({ token }: { token: string }) => {
      const target = mockAuthState.sessions.find((s) => s.token === token);
      if (!target) {
        return { data: null, error: { status: 404, message: "Not found" } };
      }
      target.revoked = true;
      return { data: { status: true }, error: null };
    }),
    revokeOtherSessions: vi.fn(async () => {
      const sess = mockAuthState.sessions.find(
        (s) => s.token === mockAuthState.activeSessionToken && !s.revoked
      );
      if (!sess) {
        return { data: null, error: { status: 401, message: "Unauthorized" } };
      }
      for (const s of mockAuthState.sessions) {
        if (s.userId === sess.userId && s.id !== sess.id) {
          s.revoked = true;
        }
      }
      return { data: { status: true }, error: null };
    }),
  },
}));

import { GET as getActivity } from "@/app/api/me/activity/route";
import { POST as postPassword } from "@/app/api/me/password/route";
import {
  GET as getProfile,
  PATCH as patchProfile,
} from "@/app/api/me/profile/route";
import {
  DELETE as deleteOtherSessions,
  GET as getSessions,
} from "@/app/api/me/sessions/route";
import { DELETE as deleteSingleSession } from "@/app/api/me/sessions/[sessionId]/route";
import { GET as getStats } from "@/app/api/me/stats/route";

function addMockSession(
  user: { id: string; email: string; name: string },
  userAgent = "Mozilla/5.0 Chrome/120.0 Windows"
): MockSessionRecord {
  const rec: MockSessionRecord = {
    id: crypto.randomUUID(),
    token: `tok_${crypto.randomUUID()}`,
    userId: user.id,
    email: user.email,
    name: user.name,
    userAgent,
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000),
    revoked: false,
  };
  mockAuthState.sessions.push(rec);
  return rec;
}

describe("Profile & account security features", () => {
  beforeEach(() => {
    mockAuthState.activeSessionToken = null;
    mockAuthState.sessions = [];
    mockAuthState.passwordsByUserId.clear();
  });

  it("ignores client-supplied role/email/userId on profile update and rejects <script> or over-long names", async () => {
    const alice = await createTestUser("prof-alice", "user");
    const sess = addMockSession(alice);
    mockAuthState.activeSessionToken = sess.token;

    const validRes = await patchProfile(
      new NextRequest("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Alice Verified",
          role: "admin",
          email: "attacker@evil.com",
          userId: "other-user-id",
        }),
      })
    );
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get("Cache-Control")).toContain("no-store");
    const body = await validRes.json();
    expect(body.profile.name).toBe("Alice Verified");
    expect(body.profile.role).toBe("user");
    expect(body.profile.email).toBe(alice.email);

    const [dbProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, alice.id));
    expect(dbProfile.role).toBe("user");
    expect(dbProfile.email).toBe(alice.email);
    expect(dbProfile.name).toBe("Alice Verified");

    const xssRes = await patchProfile(
      new NextRequest("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "<script>alert(1)</script>" }),
      })
    );
    expect(xssRes.status).toBe(400);

    const longRes = await patchProfile(
      new NextRequest("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "a".repeat(81) }),
      })
    );
    expect(longRes.status).toBe(400);
  });

  it("enforces password change rules, revokes other sessions, logs one safe password_changed audit, and rate-limits after 5 failures", async () => {
    const alice = await createTestUser("prof-pw-alice");
    const oldPw = "OldSecurePass#123";
    const newPw = "NewSecurePass#456";
    mockAuthState.passwordsByUserId.set(alice.id, oldPw);

    const primarySess = addMockSession(alice, "Chrome Windows");
    const otherSess = addMockSession(alice, "Safari macOS");
    mockAuthState.activeSessionToken = primarySess.token;

    // Too short
    const shortRes = await postPassword(
      new NextRequest("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: oldPw,
          newPassword: "short",
          confirmPassword: "short",
        }),
      })
    );
    expect(shortRes.status).toBe(400);

    // Same as current
    const sameRes = await postPassword(
      new NextRequest("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: oldPw,
          newPassword: oldPw,
          confirmPassword: oldPw,
        }),
      })
    );
    expect(sameRes.status).toBe(400);

    // Wrong current password
    const wrongRes = await postPassword(
      new NextRequest("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: "WrongPassword#1",
          newPassword: newPw,
          confirmPassword: newPw,
        }),
      })
    );
    expect(wrongRes.status).toBe(401);

    // Valid password change
    const okRes = await postPassword(
      new NextRequest("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: oldPw,
          newPassword: newPw,
          confirmPassword: newPw,
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.changed).toBe(true);
    expect(okJson.otherSessionsRevoked).toBe(true);

    // Other session must now get 401 on its very next request; current stays 200
    mockAuthState.activeSessionToken = otherSess.token;
    expect((await getProfile()).status).toBe(401);

    mockAuthState.activeSessionToken = primarySess.token;
    expect((await getProfile()).status).toBe(200);

    // Exactly one password_changed audit row, with zero password substrings
    const pwAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.actorId, alice.id),
          eq(auditLog.action, "password_changed")
        )
      );
    expect(pwAudits).toHaveLength(1);
    const serialized = JSON.stringify(pwAudits[0].metadata);
    expect(serialized).not.toContain(oldPw);
    expect(serialized).not.toContain(newPw);

    // Rate limit: 4 more failures (5 total within 15m -> 6th returns 429 even with correct pw)
    for (let i = 0; i < 4; i++) {
      const failRes = await postPassword(
        new NextRequest("http://localhost:3000/api/me/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword: "StillWrong#99",
            newPassword: "AnotherValid#Password1",
            confirmPassword: "AnotherValid#Password1",
          }),
        })
      );
      expect(failRes.status).toBe(401);
    }

    const sixthEvenCorrect = await postPassword(
      new NextRequest("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: newPw,
          newPassword: "AnotherValid#Password2",
          confirmPassword: "AnotherValid#Password2",
        }),
      })
    );
    expect(sixthEvenCorrect.status).toBe(429);
  });

  it("scopes /api/me/activity strictly to caller, caps at 50, hides deleted/lost docs and secrets, and writes no audit row", async () => {
    const alice = await createTestUser("prof-act-alice");
    const bob = await createTestUser("prof-act-bob");

    const [aliceDoc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Alice Private",
        originalFilename: "a.pdf",
        mimeType: "application/pdf",
        sizeBytes: 120,
        sha256: "a".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [bobDeletedDoc] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Deleted",
        originalFilename: "b.pdf",
        mimeType: "application/pdf",
        sizeBytes: 240,
        sha256: "b".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
        deletedAt: new Date(),
        deletedBy: bob.id,
      })
      .returning();

    const [bobPrivateDoc] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Revoked Later",
        originalFilename: "c.pdf",
        mimeType: "application/pdf",
        sizeBytes: 300,
        sha256: "c".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "upload",
        documentId: aliceDoc.id,
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "view",
        documentId: bobDeletedDoc.id,
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "view",
        documentId: bobPrivateDoc.id,
      });
      await recordAudit(tx, {
        actorId: bob.id,
        actorEmail: bob.email,
        action: "share",
        documentId: bobPrivateDoc.id,
        metadata: { granteeEmail: alice.email, permission: "view" },
      });
    });

    // Unauthenticated rejected
    expect(
      (await getActivity(new NextRequest("http://localhost:3000/api/me/activity")))
        .status
    ).toBe(401);

    const aliceSess = addMockSession(alice);
    mockAuthState.activeSessionToken = aliceSess.token;

    const beforeCount = (
      await db.select().from(auditLog).where(eq(auditLog.actorId, alice.id))
    ).length;

    const res = await getActivity(
      new NextRequest(
        `http://localhost:3000/api/me/activity?limit=999&actor=${bob.id}`
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.limit).toBe(50);
    expect(body.items).toHaveLength(3);
    const titles = body.items.map(
      (i: { documentTitle: string | null }) => i.documentTitle
    );
    expect(titles).toContain("Alice Private");
    expect(titles).toContain("(deleted document)");
    expect(titles).toContain("(not available)");
    expect(JSON.stringify(body.items)).not.toContain(bob.email);

    const afterCount = (
      await db.select().from(auditLog).where(eq(auditLog.actorId, alice.id))
    ).length;
    expect(afterCount).toBe(beforeCount);
  });

  it("computes /api/me/stats accurately excluding deleted docs and expired/revoked shares", async () => {
    const alice = await createTestUser("prof-stat-alice");
    const bob = await createTestUser("prof-stat-bob");

    const [doc1] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Doc 1",
        originalFilename: "1.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1000,
        sha256: "1".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await db.insert(documents).values({
      ownerId: alice.id,
      title: "Deleted Doc",
      originalFilename: "del.pdf",
      mimeType: "application/pdf",
      sizeBytes: 9999,
      sha256: "2".repeat(64),
      objectKey: `docs/${crypto.randomUUID()}`,
      deletedAt: new Date(),
      deletedBy: alice.id,
    });

    const [bobDocActive] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Active",
        originalFilename: "ba.pdf",
        mimeType: "application/pdf",
        sizeBytes: 500,
        sha256: "3".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [bobDocExpired] = await db
      .insert(documents)
      .values({
        ownerId: bob.id,
        title: "Bob Expired",
        originalFilename: "be.pdf",
        mimeType: "application/pdf",
        sizeBytes: 500,
        sha256: "4".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    // Active share given by alice
    await db.insert(shares).values({
      documentId: doc1.id,
      granteeId: bob.id,
      permission: "view",
      grantedBy: alice.id,
    });

    // Active share received by alice
    await db.insert(shares).values({
      documentId: bobDocActive.id,
      granteeId: alice.id,
      permission: "download",
      grantedBy: bob.id,
    });

    // Expired share received by alice (must not be counted)
    const pastCreated = new Date(Date.now() - 120_000);
    const pastExpires = new Date(Date.now() - 60_000);
    await db.insert(shares).values({
      documentId: bobDocExpired.id,
      granteeId: alice.id,
      permission: "view",
      grantedBy: bob.id,
      createdAt: pastCreated,
      expiresAt: pastExpires,
    });

    const sess = addMockSession(alice);
    mockAuthState.activeSessionToken = sess.token;

    const statsRes = await getStats();
    expect(statsRes.status).toBe(200);
    const { stats } = await statsRes.json();
    expect(stats.ownedDocuments).toBe(1);
    expect(stats.totalStorageBytes).toBe(1000);
    expect(stats.activeSharesGiven).toBe(1);
    expect(stats.sharedWithMe).toBe(1);
  });

  it("revokes individual and all other sessions with immediate 401 and writes sessions_revoked audit rows + intact hash chain", async () => {
    const alice = await createTestUser("prof-sess-alice");
    const s1 = addMockSession(alice, "Chrome Windows");
    const s2 = addMockSession(alice, "Firefox Linux");
    const s3 = addMockSession(alice, "Safari iPhone");
    mockAuthState.activeSessionToken = s1.token;

    // List hides tokens
    const listRes = await getSessions();
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.sessions).toHaveLength(3);
    expect(JSON.stringify(listJson)).not.toContain(s1.token);
    expect(JSON.stringify(listJson)).not.toContain(s2.token);

    // Revoke single other session (s2)
    const revOne = await deleteSingleSession(
      new NextRequest(`http://localhost:3000/api/me/sessions/${s2.id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ sessionId: s2.id }) }
    );
    expect(revOne.status).toBe(200);

    // Revoked s2 fails with 401 immediately
    mockAuthState.activeSessionToken = s2.token;
    expect((await getProfile()).status).toBe(401);

    // Back to s1, revoke all other sessions (s3)
    mockAuthState.activeSessionToken = s1.token;
    const revAll = await deleteOtherSessions();
    expect(revAll.status).toBe(200);

    mockAuthState.activeSessionToken = s3.token;
    expect((await getProfile()).status).toBe(401);

    // Two sessions_revoked audit entries recorded
    const revAudits = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.actorId, alice.id),
          eq(auditLog.action, "sessions_revoked")
        )
      );
    expect(revAudits).toHaveLength(2);

    const chainCheck = await verifyAuditChain();
    expect(chainCheck.ok).toBe(true);
  });
});
