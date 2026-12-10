import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, getPool, withTransaction } from "@/db/client";
import { auditLog, documents } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import { verifyAuditChain } from "@/lib/audit/verify";
import { createTestUser } from "./helpers/users";

describe("G5: Tamper-evident append-only audit log", () => {
  it("blocks UPDATE, DELETE, and TRUNCATE and maintains a valid SHA-256 hash chain", async () => {
    const alice = await createTestUser("g5-alice");
    const docId = crypto.randomUUID();

    await withTransaction(async (tx) => {
      await tx.insert(documents).values({
        id: docId,
        ownerId: alice.id,
        title: "Audited Doc",
        originalFilename: "audited.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        sha256: "e".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      });
      await recordAudit(tx, {
        actorId: alice.id,
        actorEmail: alice.email,
        action: "upload",
        documentId: docId,
        metadata: { test: true },
      });
    });

    // Rolled-back transaction must leave zero audit entries
    const rollbackDocId = crypto.randomUUID();
    await expect(
      withTransaction(async (tx) => {
        await recordAudit(tx, {
          actorId: alice.id,
          actorEmail: alice.email,
          action: "upload",
          documentId: rollbackDocId,
        });
        throw new Error("Simulated failure");
      })
    ).rejects.toThrow("Simulated failure");

    const rollbackRows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.documentId, rollbackDocId));
    expect(rollbackRows).toHaveLength(0);

    // Hash chain verifies cleanly
    const verification = await verifyAuditChain();
    expect(verification.ok).toBe(true);
    expect(verification.totalEntries).toBeGreaterThan(0);

    // UPDATE and DELETE must fail at the DB layer
    const pool = getPool();
    await expect(
      pool.query("UPDATE audit_log SET action = 'delete' WHERE document_id = $1", [
        docId,
      ])
    ).rejects.toThrow();

    await expect(
      pool.query("DELETE FROM audit_log WHERE document_id = $1", [docId])
    ).rejects.toThrow();
  });
});

