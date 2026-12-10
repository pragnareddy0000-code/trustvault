import { and, eq, isNull, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { withTransaction } from "@/db/client";
import { profiles, shares } from "@/db/schema";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { ConflictError, NotFoundError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import {
  assertExpiryWithinDbBounds,
  parseShareExpiryInput,
} from "@/lib/validation/expiry";
import { patchShareSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string; shareId: string }> };

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id, shareId } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);
    const parsedShareId = uuidSchema.parse(shareId);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "change_permission"
    );

    const body = patchShareSchema.parse(await req.json());
    const parsedExpiry = parseShareExpiryInput(body.expiresAt);

    const updated = await withTransaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: shares.id,
          permission: shares.permission,
          expiresAt: shares.expiresAt,
          revokedAt: shares.revokedAt,
          granteeId: shares.granteeId,
          granteeEmail: profiles.email,
        })
        .from(shares)
        .innerJoin(profiles, eq(shares.granteeId, profiles.id))
        .where(
          and(
            eq(shares.id, parsedShareId),
            eq(shares.documentId, parsedDocId!)
          )
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Share not found");
      }

      if (existing.revokedAt !== null) {
        throw new ConflictError("Cannot update a revoked share");
      }

      let nextExpiresAt: Date | null | undefined = undefined;
      if (parsedExpiry === null) {
        nextExpiresAt = null;
      } else if (parsedExpiry instanceof Date) {
        nextExpiresAt = await assertExpiryWithinDbBounds(tx, parsedExpiry);
      }

      const [nextRow] = await tx
        .update(shares)
        .set({
          ...(body.permission !== undefined
            ? { permission: body.permission }
            : {}),
          ...(nextExpiresAt !== undefined ? { expiresAt: nextExpiresAt } : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(shares.id, parsedShareId))
        .returning({
          id: shares.id,
          documentId: shares.documentId,
          granteeId: shares.granteeId,
          permission: shares.permission,
          expiresAt: shares.expiresAt,
          updatedAt: shares.updatedAt,
          revokedAt: shares.revokedAt,
        });

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "share",
        documentId: parsedDocId!,
        shareId: parsedShareId,
        metadata: {
          change: "updated",
          grantee: existing.granteeEmail,
          granteeId: existing.granteeId,
          previousPermission: existing.permission,
          permission: nextRow.permission,
          previousExpiresAt: existing.expiresAt
            ? existing.expiresAt.toISOString()
            : null,
          expiresAt: nextRow.expiresAt
            ? nextRow.expiresAt.toISOString()
            : null,
        },
      });

      return nextRow;
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId, updated.granteeId],
      includeAdmins: true,
      type: "share:updated",
      documentId: parsedDocId,
      shareId: updated.id,
    });
    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
      shareId: updated.id,
    });

    return jsonOk({ share: updated });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "change_permission"
    );
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id, shareId } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);
    const parsedShareId = uuidSchema.parse(shareId);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "revoke"
    );

    const revoked = await withTransaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .update(shares)
        .set({
          revokedAt: now,
          revokedBy: currentUser!.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(shares.id, parsedShareId),
            eq(shares.documentId, parsedDocId!),
            isNull(shares.revokedAt)
          )
        )
        .returning({
          id: shares.id,
          documentId: shares.documentId,
          granteeId: shares.granteeId,
          revokedAt: shares.revokedAt,
        });

      if (!row) {
        throw new NotFoundError("Active share not found");
      }

      const [granteeProfile] = await tx
        .select({ email: profiles.email })
        .from(profiles)
        .where(eq(profiles.id, row.granteeId))
        .limit(1);

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "revoke",
        documentId: parsedDocId!,
        shareId: parsedShareId,
        metadata: {
          grantee: granteeProfile?.email ?? row.granteeId,
          granteeEmail: granteeProfile?.email ?? null,
          granteeId: row.granteeId,
        },
      });

      return row;
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId, revoked.granteeId],
      includeAdmins: true,
      type: "share:revoked",
      documentId: parsedDocId,
      shareId: revoked.id,
      reason: "owner_revoked",
    });
    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
      shareId: revoked.id,
    });

    return jsonOk({ revoked: true, share: revoked });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "revoke"
    );
    return handleRouteError(err);
  }
}
