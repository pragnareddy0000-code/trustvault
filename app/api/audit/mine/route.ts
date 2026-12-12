import { and, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { auditLog, documents } from "@/db/schema";
import { fetchExpiredSharesForAudit } from "@/lib/audit/share-history";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { auditFilterQuerySchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();

    const filters = auditFilterQuerySchema.parse({
      limit: req.nextUrl.searchParams.get("limit") ?? undefined,
      offset: req.nextUrl.searchParams.get("offset") ?? undefined,
      action: req.nextUrl.searchParams.get("action") ?? undefined,
      documentId: req.nextUrl.searchParams.get("documentId") ?? undefined,
    });

    const ownerOrOwnSession = or(
      eq(documents.ownerId, user.id),
      and(isNull(auditLog.documentId), eq(auditLog.actorId, user.id))
    ) as SQL;

    const conditions: SQL[] = [
      filters.documentId ? eq(documents.ownerId, user.id) : ownerOrOwnSession,
    ];
    if (filters.action) {
      conditions.push(eq(auditLog.action, filters.action));
    }
    if (filters.documentId) {
      conditions.push(eq(auditLog.documentId, filters.documentId));
    }

    const [entries, sessionEvents, expiredShares] = await Promise.all([
      db
        .select({
          seq: auditLog.seq,
          id: auditLog.id,
          actorId: auditLog.actorId,
          actorEmail: auditLog.actorEmail,
          action: auditLog.action,
          documentId: auditLog.documentId,
          documentTitle: documents.title,
          shareId: auditLog.shareId,
          metadata: auditLog.metadata,
          prevHash: auditLog.prevHash,
          entryHash: auditLog.entryHash,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(documents, eq(auditLog.documentId, documents.id))
        .where(and(...conditions))
        .orderBy(desc(auditLog.seq))
        .limit(filters.limit)
        .offset(filters.offset),

      filters.documentId
        ? Promise.resolve([])
        : db
            .select({
              seq: auditLog.seq,
              id: auditLog.id,
              actorId: auditLog.actorId,
              actorEmail: auditLog.actorEmail,
              action: auditLog.action,
              metadata: auditLog.metadata,
              entryHash: auditLog.entryHash,
              createdAt: auditLog.createdAt,
            })
            .from(auditLog)
            .where(
              and(
                eq(auditLog.actorId, user.id),
                inArray(auditLog.action, ["login", "logout"])
              )
            )
            .orderBy(desc(auditLog.seq))
            .limit(20),

      filters.action
        ? Promise.resolve([])
        : fetchExpiredSharesForAudit({
            ownerId: user.id,
            documentId: filters.documentId,
            limit: filters.limit,
          }),
    ]);

    return jsonOk({
      entries,
      expiredShares,
      sessionEvents,
      limit: filters.limit,
      offset: filters.offset,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
