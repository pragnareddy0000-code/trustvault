import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, withTransaction } from "@/db/client";
import { profiles, shares } from "@/db/schema";
import {
  recordAudit,
  recordDocumentDenialIfApplicable,
} from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import {
  BadRequestError,
  ConflictError,
  UnprocessableEntityError,
} from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import {
  assertExpiryWithinDbBounds,
  parseShareExpiryInput,
} from "@/lib/validation/expiry";
import { createShareSchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    await requireDocumentAccess(currentUser.id, parsedDocId, "share");

    const excludeRevoked =
      req.nextUrl.searchParams.get("includeRevoked") === "false";

    const rows = await db
      .select({
        id: shares.id,
        documentId: shares.documentId,
        granteeId: shares.granteeId,
        granteeEmail: profiles.email,
        granteeName: profiles.name,
        permission: shares.permission,
        createdAt: shares.createdAt,
        updatedAt: shares.updatedAt,
        expiresAt: shares.expiresAt,
        revokedAt: shares.revokedAt,
        status: sql<"active" | "expired" | "revoked">`
          CASE
            WHEN ${shares.revokedAt} IS NOT NULL THEN 'revoked'
            WHEN ${shares.expiresAt} IS NOT NULL AND ${shares.expiresAt} <= now() THEN 'expired'
            ELSE 'active'
          END
        `,
      })
      .from(shares)
      .innerJoin(profiles, eq(shares.granteeId, profiles.id))
      .where(
        excludeRevoked
          ? and(eq(shares.documentId, parsedDocId), isNull(shares.revokedAt))
          : eq(shares.documentId, parsedDocId)
      )
      .orderBy(desc(shares.createdAt));

    return jsonOk({ shares: rows });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "list_shares"
    );
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    const access = await requireDocumentAccess(
      currentUser.id,
      parsedDocId,
      "share"
    );

    const rawBody = await req.json();
    const body = createShareSchema.parse(rawBody);
    const parsedExpiry = parseShareExpiryInput(body.expiresAt);
    const targetEmail = body.email.toLowerCase();

    const [grantee] = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        name: profiles.name,
      })
      .from(profiles)
      .where(eq(profiles.email, targetEmail))
      .limit(1);

    if (!grantee) {
      throw new UnprocessableEntityError(
        "No registered user found with that email address"
      );
    }

    if (grantee.id === access.ownerId) {
      throw new BadRequestError("Cannot share a document with its owner");
    }

    const created = await withTransaction(async (tx) => {
      const validatedExpiry =
        parsedExpiry instanceof Date
          ? await assertExpiryWithinDbBounds(tx, parsedExpiry)
          : null;

      const existingRows = await tx
        .select({
          id: shares.id,
          isExpired: sql<boolean>`(${shares.expiresAt} IS NOT NULL AND ${shares.expiresAt} <= now())`,
        })
        .from(shares)
        .where(
          and(
            eq(shares.documentId, parsedDocId!),
            eq(shares.granteeId, grantee.id),
            isNull(shares.revokedAt)
          )
        )
        .limit(1);

      const existing = existingRows[0];
      if (existing && !existing.isExpired) {
        throw new ConflictError(
          "An active share already exists for this user"
        );
      }

      let shareRow: {
        id: string;
        documentId: string;
        granteeId: string;
        permission: string;
        expiresAt: Date | null;
        createdAt: Date;
        revokedAt: Date | null;
      };

      if (existing && existing.isExpired) {
        // Re-sharing to a user whose previous grant expired updates that row
        // atomically in place instead of violating shares_active_unique_idx.
        const [updatedRow] = await tx
          .update(shares)
          .set({
            permission: body.permission,
            expiresAt: validatedExpiry,
            grantedBy: currentUser!.id,
            updatedAt: sql`now()`,
          })
          .where(eq(shares.id, existing.id))
          .returning({
            id: shares.id,
            documentId: shares.documentId,
            granteeId: shares.granteeId,
            permission: shares.permission,
            expiresAt: shares.expiresAt,
            createdAt: shares.createdAt,
            revokedAt: shares.revokedAt,
          });
        shareRow = updatedRow;
      } else {
        const [insertedRow] = await tx
          .insert(shares)
          .values({
            documentId: parsedDocId!,
            granteeId: grantee.id,
            permission: body.permission,
            expiresAt: validatedExpiry,
            grantedBy: currentUser!.id,
          })
          .returning({
            id: shares.id,
            documentId: shares.documentId,
            granteeId: shares.granteeId,
            permission: shares.permission,
            expiresAt: shares.expiresAt,
            createdAt: shares.createdAt,
            revokedAt: shares.revokedAt,
          });
        shareRow = insertedRow;
      }

      await recordAudit(tx, {
        actorId: currentUser!.id,
        actorEmail: currentUser!.email,
        action: "share",
        documentId: parsedDocId!,
        shareId: shareRow.id,
        metadata: {
          grantee: grantee.email,
          granteeId: grantee.id,
          granteeEmail: grantee.email,
          permission: body.permission,
          expiresAt: shareRow.expiresAt
            ? shareRow.expiresAt.toISOString()
            : null,
          change: "created",
        },
      });

      return {
        ...shareRow,
        granteeEmail: grantee.email,
        granteeName: grantee.name,
        status: "active" as const,
      };
    });

    publishLiveEvent({
      targetUserIds: [access.ownerId, grantee.id],
      includeAdmins: true,
      type: "share:created",
      documentId: parsedDocId,
      shareId: created.id,
    });
    publishLiveEvent({
      targetUserIds: [access.ownerId],
      includeAdmins: true,
      type: "audit:created",
      documentId: parsedDocId,
      shareId: created.id,
    });

    return jsonOk({ share: created }, 201);
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "share"
    );
    return handleRouteError(err);
  }
}
