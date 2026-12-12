import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { auditLog, documents } from "@/db/schema";
import { fetchExpiredSharesForAudit } from "@/lib/audit/share-history";
import { requireUser } from "@/lib/auth/current-user";
import { ForbiddenError } from "@/lib/authz/errors";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { auditFilterQuerySchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    if (user.role !== "admin") {
      throw new ForbiddenError("Admin role required");
    }

    const filters = auditFilterQuerySchema.parse({
      limit: req.nextUrl.searchParams.get("limit") ?? undefined,
      offset: req.nextUrl.searchParams.get("offset") ?? undefined,
      action: req.nextUrl.searchParams.get("action") ?? undefined,
      documentId: req.nextUrl.searchParams.get("documentId") ?? undefined,
    });

    const conditions: SQL[] = [];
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
        .where(conditions.length > 0 ? and(...conditions) : undefined)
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
            .where(inArray(auditLog.action, ["login", "logout"]))
            .orderBy(desc(auditLog.seq))
            .limit(50),

      filters.action
        ? Promise.resolve([])
        : fetchExpiredSharesForAudit({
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

