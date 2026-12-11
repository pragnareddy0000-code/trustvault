import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnauthorizedError } from "@/lib/authz/errors";
import { verifyAuditRows, type RawAuditRow } from "@/lib/audit/verify";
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

import { POST as repairAuditRoute } from "@/app/api/audit/repair/route";

function makeRow(
  seq: number,
  prevHash: string,
  action: string,
  actorId = "user-1"
): RawAuditRow {
  const actorEmail = "user@test.local";
  const createdAtUtc = `2026-12-11T10:00:0${seq}.000000Z`;
  const metadataText = "{}";
  const payload = [
    String(seq),
    prevHash,
    actorId,
    actorEmail,
    action,
    "",
    "",
    metadataText,
    createdAtUtc,
  ].join("|");
  const entryHash = crypto
    .createHash("sha256")
    .update(payload, "utf8")
    .digest("hex");

  return {
    seq,
    prev_hash: prevHash,
    entry_hash: entryHash,
    actor_id: actorId,
    actor_email: actorEmail,
    action,
    document_id: null,
    share_id: null,
    metadata_text: metadataText,
    created_at_utc: createdAtUtc,
  };
}

describe("Audit chain repair and checkpoint verification", () => {
  beforeEach(() => {
    state.currentUser = null;
  });

  it("detects tampering and allows re-anchoring via an immutable repair checkpoint", () => {
    const genesis = "0".repeat(64);
    const r1 = makeRow(1, genesis, "login");
    const r2 = makeRow(2, r1.entry_hash, "upload");
    const r3 = makeRow(3, r2.entry_hash, "audit_repaired");
    const r4 = makeRow(4, r3.entry_hash, "view");

    expect(verifyAuditRows([r1, r2, r3, r4]).ok).toBe(true);

    // Tamper with historical entry #2
    const tamperedR2 = { ...r2, action: "delete" };
    const broken = verifyAuditRows([r1, tamperedR2, r3, r4]);
    expect(broken.ok).toBe(false);
    expect(broken.brokenSeq).toBe(2);

    // Re-anchoring at #3 clears the historical alert while keeping post-repair rows verified
    const checkpoint = {
      anchoredSeq: 3,
      anchoredHash: r3.entry_hash,
      previousBrokenSeq: 2,
    };
    const repaired = verifyAuditRows([r1, tamperedR2, r3, r4], checkpoint);
    expect(repaired.ok).toBe(true);
    expect(repaired.checkpointSeq).toBe(3);

    // Tampering after the checkpoint must still be caught immediately
    const tamperedR4 = { ...r4, action: "download" };
    const postRepairBreak = verifyAuditRows(
      [r1, tamperedR2, r3, tamperedR4],
      checkpoint
    );
    expect(postRepairBreak.ok).toBe(false);
    expect(postRepairBreak.brokenSeq).toBe(4);
  });

  it("rejects unauthenticated and non-admin callers on POST /api/audit/repair", async () => {
    const unauthRes = await repairAuditRoute();
    expect(unauthRes.status).toBe(401);

    const normalUser = await createTestUser("repair-nonadmin", "user");
    state.currentUser = {
      id: normalUser.id,
      email: normalUser.email,
      name: normalUser.name,
      role: "user",
      sessionId: null,
    };

    const forbiddenRes = await repairAuditRoute();
    expect(forbiddenRes.status).toBe(403);
  });
});
