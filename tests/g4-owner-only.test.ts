import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ForbiddenError, NotFoundError } from "@/lib/authz/errors";
import { createTestUser } from "./helpers/users";

describe("G4: Owners (and admins) only", () => {
  it("blocks grantees and outsiders from sharing, revoking, changing permission, or deleting", async () => {
    const alice = await createTestUser("g4-alice");
    const bob = await createTestUser("g4-bob");
    const mallory = await createTestUser("g4-mallory");
    const admin = await createTestUser("g4-admin", "admin");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Owner Protected",
        originalFilename: "owned.pdf",
        mimeType: "application/pdf",
        sizeBytes: 512,
        sha256: "d".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await db.insert(shares).values({
      documentId: doc.id,
      granteeId: bob.id,
      permission: "download",
      grantedBy: alice.id,
    });

    for (const op of ["share", "revoke", "change_permission", "delete", "read_audit"] as const) {
      await expect(
        requireDocumentAccess(bob.id, doc.id, op)
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        requireDocumentAccess(mallory.id, doc.id, op)
      ).rejects.toBeInstanceOf(NotFoundError);

      const adminCtx = await requireDocumentAccess(admin.id, doc.id, op);
      expect(adminCtx.level).toBe("admin");
    }
  });
});

