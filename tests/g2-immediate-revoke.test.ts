import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { authorize, requireDocumentAccess } from "@/lib/authz/authorize";
import { NotFoundError } from "@/lib/authz/errors";
import { createTestUser } from "./helpers/users";

describe("G2: Revoke is immediate", () => {
  it("immediately returns none / 404 on every operation once revoked_at is set", async () => {
    const alice = await createTestUser("g2-alice");
    const bob = await createTestUser("g2-bob");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Shared Secret",
        originalFilename: "secret.txt",
        mimeType: "text/plain",
        sizeBytes: 64,
        sha256: "b".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const [share] = await db
      .insert(shares)
      .values({
        documentId: doc.id,
        granteeId: bob.id,
        permission: "download",
        grantedBy: alice.id,
      })
      .returning();

    expect((await authorize(bob.id, doc.id)).level).toBe("download");

    await db
      .update(shares)
      .set({ revokedAt: new Date(), revokedBy: alice.id })
      .where(eq(shares.id, share.id));

    expect((await authorize(bob.id, doc.id)).level).toBe("none");
    await expect(
      requireDocumentAccess(bob.id, doc.id, "view")
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      requireDocumentAccess(bob.id, doc.id, "download")
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

