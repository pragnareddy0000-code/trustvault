import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { documents } from "@/db/schema";
import { authorize, requireDocumentAccess } from "@/lib/authz/authorize";
import { NotFoundError } from "@/lib/authz/errors";
import { createTestUser } from "./helpers/users";

describe("G1: No unauthorised access", () => {
  it("denies non-grantees with level=none and throws 404 NotFoundError", async () => {
    const alice = await createTestUser("g1-alice");
    const mallory = await createTestUser("g1-mallory");

    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Alice Private Doc",
        originalFilename: "private.pdf",
        mimeType: "application/pdf",
        sizeBytes: 128,
        sha256: "a".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const aliceResult = await authorize(alice.id, doc.id);
    expect(aliceResult.level).toBe("owner");

    const malloryResult = await authorize(mallory.id, doc.id);
    expect(malloryResult.level).toBe("none");
    expect(malloryResult.document).toBeNull();

    await expect(
      requireDocumentAccess(mallory.id, doc.id, "view")
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      requireDocumentAccess(mallory.id, doc.id, "download")
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      requireDocumentAccess(mallory.id, crypto.randomUUID(), "view")
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

