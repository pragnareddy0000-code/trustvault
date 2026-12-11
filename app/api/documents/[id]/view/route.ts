import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import { shares } from "@/db/schema";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser, type AuthenticatedUser } from "@/lib/auth/current-user";
import {
  requireDocumentAccess,
  type AuthorizationContext,
} from "@/lib/authz/authorize";
import {
  ForbiddenError,
  NotFoundError,
  UnsupportedMediaTypeError,
} from "@/lib/authz/errors";
import { buildFileStreamHeaders } from "@/lib/http/headers";
import { handleRouteError, jsonError } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { getDocumentObjectStream } from "@/lib/storage/files";
import {
  isClientRenderedOfficeMimeType,
  isViewableMimeType,
} from "@/lib/upload/types";
import { uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

function assertSameOriginPost(req: NextRequest): void {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ForbiddenError("Cross-site request blocked");
  }

  const origin = req.headers.get("origin");
  if (origin) {
    const allowedOrigins = new Set([req.nextUrl.origin]);
    if (process.env.APP_URL) {
      try {
        allowedOrigins.add(new URL(process.env.APP_URL).origin);
      } catch {
        // Ignore invalid APP_URL
      }
    }
    if (!allowedOrigins.has(origin)) {
      throw new ForbiddenError("Cross-origin request blocked");
    }
  }
}

function buildInlineViewResponse(
  access: AuthorizationContext,
  stream: ReadableStream<Uint8Array>,
  contentLength: number | undefined
): Response {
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
}

async function resolveViewRequest(ctx: RouteContext): Promise<{
  currentUser: AuthenticatedUser;
  parsedDocId: string;
}> {
  const currentUser = await requireUser();
  const { id } = await ctx.params;
  const parsedDocId = uuidSchema.parse(id);
  return { currentUser, parsedDocId };
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  let currentUser: AuthenticatedUser | null = null;
  let parsedDocId: string | null = null;

  try {
    ({ currentUser, parsedDocId } = await resolveViewRequest(ctx));
    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "view"
    );

    if (access.level === "view_once") {
      const res = jsonError(
        405,
        "METHOD_NOT_ALLOWED",
        "View-once documents must be opened via POST"
      );
      res.headers.set("Allow", "POST");
      return res;
    }

    if (!isViewableMimeType(access.mimeType)) {
      throw new UnsupportedMediaTypeError(
        "This file type is download-only and cannot be viewed inline"
      );
    }

    const { stream, contentLength } = await getDocumentObjectStream(
      access.objectKey
    );

    await withTransaction(async (tx) => {
      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "view",
        documentId: parsedDocId!,
        shareId: access.shareId ?? null,
        metadata: {
          permission: access.level,
          mimeType: access.mimeType,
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

    return buildInlineViewResponse(access, stream, contentLength);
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

export async function POST(req: NextRequest, ctx: RouteContext) {
  let currentUser: AuthenticatedUser | null = null;
  let parsedDocId: string | null = null;

  try {
    assertSameOriginPost(req);
    ({ currentUser, parsedDocId } = await resolveViewRequest(ctx));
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

    return buildInlineViewResponse(access, stream, contentLength);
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
