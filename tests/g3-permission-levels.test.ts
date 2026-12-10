import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ForbiddenError } from "@/lib/authz/errors";
import { createTestUser } from "./helpers/users";

describe("G3: Permission levels (view vs download)", () => {
  it("allows view-only grantee to view, and rejects download with 403 ForbiddenError", async () => {
    const alice = await createTestUser("g3-alice");
    const bob = await createTestUser("g3-bob");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "View Only Doc",
        originalFilename: "viewonly.pdf",
        mimeType: "application/pdf",
        sizeBytes: 256,
        sha256: "c".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    await db.insert(shares).values({
      documentId: doc.id,
      granteeId: bob.id,
      permission: "view",
      grantedBy: alice.id,
    });

    const viewAccess = await requireDocumentAccess(bob.id, doc.id, "view");
    expect(viewAccess.level).toBe("view");

    await expect(
      requireDocumentAccess(bob.id, doc.id, "download")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

