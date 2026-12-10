import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import { shares } from "@/db/schema";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import {
  NotFoundError,
  UnsupportedMediaTypeError,
} from "@/lib/authz/errors";
import { buildFileStreamHeaders } from "@/lib/http/headers";
import { handleRouteError } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { getDocumentObjectStream } from "@/lib/storage/files";
import {
  isClientRenderedOfficeMimeType,
  isViewableMimeType,
} from "@/lib/upload/types";
import { uuidSchema } from "@/lib/validation/schemas";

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
      "view"
    );

    if (!isViewableMimeType(access.mimeType)) {
      throw new UnsupportedMediaTypeError(
        "This file type is download-only and cannot be viewed inline"
      );
    }

    const { stream, contentLength } = await getDocumentObjectStream(
      access.objectKey
    );

    await withTransaction(async (tx) => {
      if (access.level === "view_once") {
        if (!access.shareId) {
          throw new NotFoundError("Not found");
        }
        const now = new Date();
        const consumed = await tx
          .update(shares)
          .set({
            revokedAt: now,
            revokedBy: currentUser!.id,
            updatedAt: now,
          })
          .where(and(eq(shares.id, access.shareId), isNull(shares.revokedAt)))
          .returning({ id: shares.id });

        if (consumed.length === 0) {
          throw new NotFoundError("Not found");
        }
      }

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "view",
        documentId: parsedDocId!,
        shareId: access.shareId ?? null,
        metadata: {
          permission: access.level,
          mimeType: access.mimeType,
          ...(access.level === "view_once" ? { viewOnceConsumed: true } : {}),
        },
      });
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
      shareId: access.shareId,
    });

    if (access.level === "view_once") {
      publishLiveEvent({
        targetUserIds: [access.ownerId, currentUser.id],
        includeAdmins: true,
        type: "share:revoked",
        documentId: parsedDocId,
        shareId: access.shareId,
        reason: "view_once_consumed",
      });
    }

    const inlineContentType = isClientRenderedOfficeMimeType(access.mimeType)
      ? "application/octet-stream"
      : access.mimeType === "text/markdown" ||
          access.mimeType === "text/csv" ||
          access.mimeType === "application/json"
        ? "text/plain; charset=utf-8"
        : access.mimeType;

    const headers = buildFileStreamHeaders({
      disposition: "inline",
      filename: access.originalFilename,
      mimeType: inlineContentType,
      sizeBytes: contentLength ?? access.sizeBytes,
    });

    return new Response(stream, { status: 200, headers });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "view"
    );
    return handleRouteError(err);
  }
}
