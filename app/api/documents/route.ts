import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, withTransaction } from "@/db/client";
import { documents, folders, profiles, shares } from "@/db/schema";
import { recordAudit } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { BadRequestError, NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import {
  deleteDocumentObject,
  generateObjectKey,
  putDocumentObject,
} from "@/lib/storage/files";
import { readStreamWithLimit } from "@/lib/upload/limits";
import { validateMimeAndMagicBytes } from "@/lib/upload/types";
import {
  documentScopeSchema,
  sanitizeFilename,
  uuidSchema,
} from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const scopeParam = req.nextUrl.searchParams.get("scope") ?? "owned";
    const scope = documentScopeSchema.parse(scopeParam);

    if (scope === "owned") {
      const rows = await db
        .select({
          id: documents.id,
          folderId: documents.folderId,
          title: documents.title,
          originalFilename: documents.originalFilename,
          mimeType: documents.mimeType,
          sizeBytes: documents.sizeBytes,
          sha256: documents.sha256,
          createdAt: documents.createdAt,
        })
        .from(documents)
        .where(
          and(eq(documents.ownerId, user.id), isNull(documents.deletedAt))
        )
        .orderBy(desc(documents.createdAt));

      return jsonOk({ scope: "owned", documents: rows });
    }

    const sharedRows = await db
      .select({
        shareId: shares.id,
        id: documents.id,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        permission: shares.permission,
        expiresAt: shares.expiresAt,
        ownerId: documents.ownerId,
        ownerEmail: profiles.email,
        sharedAt: shares.createdAt,
        createdAt: documents.createdAt,
      })
      .from(shares)
      .innerJoin(documents, eq(shares.documentId, documents.id))
      .innerJoin(profiles, eq(documents.ownerId, profiles.id))
      .where(
        and(
          eq(shares.granteeId, user.id),
          isNull(shares.revokedAt),
          or(isNull(shares.expiresAt), gt(shares.expiresAt, sql`now()`)),
          isNull(documents.deletedAt)
        )
      )
      .orderBy(desc(shares.createdAt));

    return jsonOk({ scope: "shared", documents: sharedRows });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new BadRequestError("Expected multipart/form-data upload");
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new BadRequestError("Missing 'file' field in multipart upload");
    }

    const rawTitle = formData.get("title");
    const rawFolderId = formData.get("folderId");
    const safeFilename = sanitizeFilename(fileEntry.name || "document");
    const title =
      typeof rawTitle === "string" && rawTitle.trim().length > 0
        ? rawTitle.trim().slice(0, 180)
        : safeFilename;

    let folderId: string | null = null;
    if (typeof rawFolderId === "string" && rawFolderId.trim().length > 0) {
      folderId = uuidSchema.parse(rawFolderId.trim());
      const [targetFolder] = await db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(
            eq(folders.id, folderId),
            eq(folders.ownerId, user.id),
            isNull(folders.deletedAt)
          )
        )
        .limit(1);

      if (!targetFolder) {
        throw new NotFoundError("Target folder not found");
      }
    }

    const { buffer, sizeBytes, sha256 } = await readStreamWithLimit(fileEntry);
    const mimeType = validateMimeAndMagicBytes(
      fileEntry.type || "application/octet-stream",
      buffer,
      safeFilename
    );

    const objectKey = generateObjectKey();
    await putDocumentObject({
      objectKey,
      body: buffer,
      contentType: mimeType,
    });

    try {
      const inserted = await withTransaction(async (tx) => {
        const [doc] = await tx
          .insert(documents)
          .values({
            ownerId: user.id,
            folderId,
            title,
            originalFilename: safeFilename,
            mimeType,
            sizeBytes,
            sha256,
            objectKey,
          })
          .returning({
            id: documents.id,
            folderId: documents.folderId,
            title: documents.title,
            originalFilename: documents.originalFilename,
            mimeType: documents.mimeType,
            sizeBytes: documents.sizeBytes,
            sha256: documents.sha256,
            createdAt: documents.createdAt,
          });

        await recordAudit(tx, {
          actorId: user.id,
          actorEmail: user.email,
          action: "upload",
          documentId: doc.id,
          metadata: {
            filename: safeFilename,
            mimeType,
            sizeBytes,
            sha256,
          },
        });

        return doc;
      });

      publishLiveEvent({
        targetUserIds: [user.id],
        includeAdmins: true,
        type: "document:created",
        documentId: inserted.id,
      });
      publishLiveEvent({
        targetUserIds: [user.id],
        includeAdmins: true,
        type: "audit:created",
        documentId: inserted.id,
      });

      return jsonOk({ document: inserted }, 201);
    } catch (dbErr) {
      await deleteDocumentObject(objectKey).catch(() => {});
      throw dbErr;
    }
  } catch (err) {
    return handleRouteError(err);
  }
}

