import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { auditLog, documents } from "@/db/schema";
import { recordDocumentDenialIfApplicable } from "@/lib/audit/record";
import { fetchExpiredSharesForAudit } from "@/lib/audit/share-history";
import { requireUser } from "@/lib/auth/current-user";
import { requireDocumentAccess } from "@/lib/authz/authorize";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { paginationQuerySchema, uuidSchema } from "@/lib/validation/schemas";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: RouteContext) {
  let currentUser: Awaited<ReturnType<typeof requireUser>> | null = null;
  let parsedDocId: string | null = null;

  try {
    currentUser = await requireUser();
    const { id } = await ctx.params;
    parsedDocId = uuidSchema.parse(id);

    await requireDocumentAccess(currentUser.id, parsedDocId, "read_audit");

    const { limit, offset } = paginationQuerySchema.parse({
      limit: req.nextUrl.searchParams.get("limit") ?? undefined,
      offset: req.nextUrl.searchParams.get("offset") ?? undefined,
    });

    const entries = await db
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
      .where(eq(auditLog.documentId, parsedDocId))
      .orderBy(desc(auditLog.seq))
      .limit(limit)
      .offset(offset);

    const expiredShares = await fetchExpiredSharesForAudit({
      documentId: parsedDocId,
      limit,
    });

    return jsonOk({ entries, expiredShares, limit, offset });
  } catch (err) {
    await recordDocumentDenialIfApplicable(
      err,
      currentUser,
      parsedDocId,
      "read_audit"
    );
    return handleRouteError(err);
  }
}

