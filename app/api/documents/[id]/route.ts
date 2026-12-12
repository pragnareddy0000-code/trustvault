import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, withTransaction } from "@/db/client";
import { documents, folders, profiles, shares } from "@/db/schema";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { deleteDocumentObject } from "@/lib/storage/files";
import { moveDocumentSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "read_metadata"
    );

    const [docRow] = await db
      .select({
        id: documents.id,
        folderId: documents.folderId,
        title: documents.title,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        sha256: documents.sha256,
        ownerId: documents.ownerId,
        ownerEmail: profiles.email,
        ownerName: profiles.name,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .leftJoin(profiles, eq(documents.ownerId, profiles.id))
      .where(and(eq(documents.id, parsedDocId), isNull(documents.deletedAt)))
      .limit(1);

    return jsonOk({
      document: docRow,
      permission: access.level,
      shareExpiresAt: access.expiresAt ? access.expiresAt.toISOString() : null,
      hasStoredObject: !access.objectKey.startsWith("legacy/"),
    });
  } catch (err) {
    if (err instanceof NotFoundError && currentUser && parsedDocId) {
      const [consumedShare] = await db
        .select({ id: shares.id })
        .from(shares)
        .innerJoin(documents, eq(documents.id, shares.documentId))
        .where(
          and(
            eq(shares.documentId, parsedDocId),
            eq(shares.granteeId, currentUser.id),
            eq(shares.permission, "view_once"),
            isNotNull(shares.revokedAt),
            eq(shares.revokedBy, currentUser.id),
            isNull(documents.deletedAt)
          )
        )
        .limit(1);

      if (consumedShare) {
        return jsonError(
          403,
          "VIEW_ONCE_CONSUMED",
          "Access denied. You have already viewed this file and the file is closed."
        );
      }

      await recordDocumentDenialIfApplicable(
        err,
        currentUser,
        parsedDocId,
        "read_metadata"
      );
    }
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "update"
    );

    const rawBody = await req.json();
    const body = moveDocumentSchema.parse(rawBody);

    if (body.folderId !== null) {
      const [targetFolder] = await db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(
            eq(folders.id, body.folderId),
            eq(folders.ownerId, access.ownerId),
            isNull(folders.deletedAt)
          )
        )
        .limit(1);

      if (!targetFolder) {
        throw new NotFoundError("Target folder not found");
      }
    }

    const [updated] = await db
      .update(documents)
      .set({ folderId: body.folderId })
      .where(and(eq(documents.id, parsedDocId), isNull(documents.deletedAt)))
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

    if (!updated) {
      throw new NotFoundError("Not found");
    }

    publishLiveEvent({
      targetUserIds: [access.ownerId],
      type: "document:updated",
      documentId: parsedDocId,
    });

    return jsonOk({ document: updated });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "update"
    );
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "delete"
    );

    const now = new Date();
    const revokedGranteeIds = await withTransaction(async (tx) => {
      await tx
        .update(documents)
        .set({
          deletedAt: now,
          deletedBy: currentUser!.id,
        })
        .where(
          and(eq(documents.id, parsedDocId!), isNull(documents.deletedAt))
        );

      const revokedShares = await tx
        .update(shares)
        .set({
          revokedAt: now,
          revokedBy: currentUser!.id,
          updatedAt: now,
        })
        .where(
          and(eq(shares.documentId, parsedDocId!), isNull(shares.revokedAt))
        )
        .returning({ granteeId: shares.granteeId });

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "delete",
        documentId: parsedDocId!,
        metadata: {
          title: access.title,
          originalFilename: access.originalFilename,
        },
      });

      return revokedShares.map((s) => s.granteeId);
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId, ...revokedGranteeIds],
      includeAdmins: true,
      type: "document:deleted",
      documentId: parsedDocId,
      reason: "document_deleted",
    });
    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
    });

    await deleteDocumentObject(access.objectKey).catch((err) => {
      console.error("[TrustVault] Failed to delete S3 object after DB commit:", err);
    });

    return jsonOk({ deleted: true, id: parsedDocId });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "delete"
    );
    return handleRouteError(err);
  }
}

