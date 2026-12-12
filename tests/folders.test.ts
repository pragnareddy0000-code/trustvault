import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { documents, folders } from "@/db/schema";
import type { AuthenticatedUser } from "@/lib/auth/current-user";
import { UnauthorizedError } from "@/lib/authz/errors";
import { createTestUser, deleteTestProfileIfUnused } from "./helpers/users";

const authState: { user: AuthenticatedUser | null } = {
  user: null,
};

vi.mock("@/lib/auth/current-user", () => ({
  requireUser: vi.fn(async () => {
    if (!authState.user) {
      throw new UnauthorizedError();
    }
    return authState.user;
  }),
}));

import { GET as listFolders, POST as createFolder } from "@/app/api/folders/route";
import {
  DELETE as deleteFolder,
  PATCH as renameFolder,
} from "@/app/api/folders/[id]/route";
import { PATCH as moveDocument } from "@/app/api/documents/[id]/route";

describe("Folders CRUD & document organization", () => {
  beforeEach(() => {
    authState.user = null;
  });

  it("rejects unauthenticated requests to folder endpoints", async () => {
    const getRes = await listFolders();
    expect(getRes.status).toBe(401);

    const postRes = await createFolder(
      new NextRequest("http://localhost:3000/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Aadhar cards" }),
      })
    );
    expect(postRes.status).toBe(401);
  });

  it("creates, lists, renames, moves documents into, and deletes folders safely", async () => {
    const alice = await createTestUser("folders-alice");
    const bob = await createTestUser("folders-bob");

    authState.user = {
      id: alice.id,
      email: alice.email,
      name: alice.name,
      role: "user",
      sessionId: null,
    };

    // Create folder
    const createRes = await createFolder(
      new NextRequest("http://localhost:3000/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Aadhar cards" }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      folder: { id: string; name: string; documentCount: number };
    };
    expect(createdBody.folder.name).toBe("Aadhar cards");
    expect(createdBody.folder.documentCount).toBe(0);
    const folderId = createdBody.folder.id;

    // Duplicate case-insensitive folder name rejected with 409
    const dupRes = await createFolder(
      new NextRequest("http://localhost:3000/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "aadhar cards" }),
      })
    );
    expect(dupRes.status).toBe(409);

    // Insert document for Alice and move it into the folder
    const [doc] = await db
      .insert(documents)
      .values({
        ownerId: alice.id,
        title: "Aadhar Front",
        originalFilename: "aadhar.pdf",
        mimeType: "application/pdf",
        sizeBytes: 256,
        sha256: "b".repeat(64),
        objectKey: `docs/${crypto.randomUUID()}`,
      })
      .returning();

    const moveRes = await moveDocument(
      new NextRequest(`http://localhost:3000/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(moveRes.status).toBe(200);
    const moveBody = (await moveRes.json()) as {
      document: { folderId: string | null };
    };
    expect(moveBody.document.folderId).toBe(folderId);

    // List folders reflects documentCount = 1
    const listRes = await listFolders();
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      folders: Array<{ id: string; name: string; documentCount: number }>;
    };
    expect(listBody.folders).toHaveLength(1);
    expect(listBody.folders[0].documentCount).toBe(1);

    // Rename folder
    const renameRes = await renameFolder(
      new NextRequest(`http://localhost:3000/api/folders/${folderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Identity Cards" }),
      }),
      { params: Promise.resolve({ id: folderId }) }
    );
    expect(renameRes.status).toBe(200);
    const renameBody = (await renameRes.json()) as {
      folder: { name: string };
    };
    expect(renameBody.folder.name).toBe("Identity Cards");

    // Another user (Bob) cannot rename or delete Alice's folder
    authState.user = {
      id: bob.id,
      email: bob.email,
      name: bob.name,
      role: "user",
      sessionId: null,
    };
    const bobRename = await renameFolder(
      new NextRequest(`http://localhost:3000/api/folders/${folderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Hijacked" }),
      }),
      { params: Promise.resolve({ id: folderId }) }
    );
    expect(bobRename.status).toBe(404);

    // Alice deletes folder -> document returns to Vault Root (folderId = null)
    authState.user = {
      id: alice.id,
      email: alice.email,
      name: alice.name,
      role: "user",
      sessionId: null,
    };
    const delRes = await deleteFolder(
      new NextRequest(`http://localhost:3000/api/folders/${folderId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: folderId }) }
    );
    expect(delRes.status).toBe(200);

    const [updatedDoc] = await db
      .select({ folderId: documents.folderId })
      .from(documents)
      .where(eq(documents.id, doc.id));
    expect(updatedDoc.folderId).toBeNull();

    // Cleanup test rows
    await db.delete(documents).where(eq(documents.id, doc.id));
    await db.delete(folders).where(eq(folders.id, folderId));
    await deleteTestProfileIfUnused(alice.id);
    await deleteTestProfileIfUnused(bob.id);
  });
});
